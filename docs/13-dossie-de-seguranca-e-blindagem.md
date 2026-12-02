# 13 — Dossiê Completo de Segurança e Blindagem (AppSec, Auth & Infra)

> **Objetivo deste documento:** consolidar todas as práticas, decisões criptográficas, controles de borda, blindagens de banco/cache/mensageria/WebGL, governança operacional/LGPD, requisitos normativos de segurança para IA/modelos e o plano de endurecimento em ondas para tornar o **PokéVerse OS** resistente às classes críticas de ataque (**OWASP Top 10**, **OWASP API Security Top 10**, **OWASP Top 10 for LLM Applications** e **ASVS L2+**).
>
> **Regra de ouro:** todo controle abaixo está mapeado diretamente para o estado real do monorepo (implementado vs. lacuna aberta vs. requisito normativo condicional antes de habilitar módulos com IA/modelos) — nada genérico ou em contradição com o código.

---

## 1. Modelo de Ameaças (STRIDE) do PokéVerse OS

```mermaid
flowchart TB
  Browser["Browser (Angular + Babylon.js 9 + Web Audio)"] -->|"HTTPS / Cookies / CORS"| Edge["Borda HTTP (Proxy / CDN / Helmet)"]
  Browser -->|"WSS / Socket.IO"| WS["Gateways WebSocket (/ws/world e /ws/battle)"]
  Edge -->|"JSON / Zod"| API["API NestJS (apps/api)"]
  WS -->|"Handshake + Payload Zod"| API

  API -->|"Argon2id + Tokens/Sessão"| PG[("PostgreSQL 16 + Prisma 6")]
  API -->|"Cache + Rate Limit + Sessão"| RD[("Redis 7")]
  API -->|"Outbox SKIP LOCKED"| Kafka[["Redpanda / Kafka"]]
  API -->|"Fetch Server-Side"| PokeAPI["PokéAPI Externa (https://pokeapi.co)"]
```

| Vetor / Ativo | Ameaça Principal (STRIDE) | Superfície no Projeto | Impacto se Explorado |
| :--- | :--- | :--- | :--- |
| **Sessão / Identidade** | Roubo de token via XSS, reuso de cookie, *session fixation*, força bruta e *timing enumeration* | `AuthModule`, `SessionAuthGuard`, `RbacGuard`, `AuthStore`, `authInterceptor` | Tomada de conta experimental, gravação/exclusão indevida de slots |
| **Cookies & Mutações** | **CSRF (*Cross-Site Request Forgery*)** em rotas que confiam no cookie de sessão/refresh | `POST /auth/refresh`, `/auth/logout`, slots e rotas BFF | Renovação/encerramento ou mutação forçada por site terceiro malicioso |
| **Controle de Acesso** | **BOLA / IDOR** (*Broken Object Level Authorization*) e escalonamento entre Visitante e Usuário Logado | `PokedexSlotsService`, `AuthModule` | Um usuário ler/alterar os 10 slots de outra conta |
| **Proxy PokéAPI** | **SSRF**, poluição de cache no Redis, esgotamento de banda/slots por parâmetros gigantes | `PokeApiCacheService` (`GET /pokedex/pokemon/:idOrName`) | Indisponibilidade da Pokédex, explosão de chaves no Redis ou redirecionamento malicioso |
| **WebSockets** | Origem não autorizada e *flood* de conexões por IP | `WorldGateway` (`/ws/world` somente leitura) | Esgotamento de conexões WebSocket ou spam de origens terceiras |
| **Front-end / 3D / WebGL** | **XSS**, injeção de URL (`javascript:`), **Open Redirect** em `returnUrl`, abuso de memória GPU/WASM | `apps/web`, templates Angular, Babylon.js 9 (Holocron `/assets/draco/`) | Execução de script no navegador, phishing de redirecionamento, travamento do cliente |
| **Dados, Cache & Kafka** | SQL Injection, vazamento de hash/segredo em erro ou log, *poison pill* no Kafka, *eviction* silenciosa | `PrismaService`, `RedisService`, `OutboxRelayService`, `WorldEventsConsumerService`, `GlobalExceptionFilter` | Perda de integridade, negação de serviço em partições Kafka, vazamento de PII/credenciais |
| **Containers & Supply Chain** | Container como `root`, pacotes com CVEs, segredos em Git | `docker-compose.yml`, `api.Dockerfile`, CI GitHub Actions | Comprometimento de runtime ou vazamento de credenciais |

---

## 2. Radiografia Atual: Controles Implementados vs. Lacunas Abertas

Baseado na auditoria direta do código atual pós-**Hardening de Segurança, Concorrência & CI/CD** (após Fases 2A/2B/3/4A e Ondas 1–4 de [`ARCHITECTURE.md`](ARCHITECTURE.md)):

| Controle | Estado Atual no Código | Lacuna Aberta / Trade-off Documentado | Severidade Atual |
| :--- | :--- | :--- | :---: |
| **Hashing de senha & timing shield** | `argon2` (`argon2id`) + `DUMMY_ARGON2_HASH` em [credentials-auth.service.ts](../apps/api/src/modules/auth/credentials-auth.service.ts) igualando latência quando o e-mail não existe | Resolvido. | **Resolvido** |
| **Armazenamento de sessão no navegador** | **Sessão Opaca BFF no Redis + cookies `HttpOnly`** em [session.service.ts](../apps/api/src/modules/auth/session.service.ts) e [session-cookies.util.ts](../apps/api/src/modules/auth/session-cookies.util.ts); **zero JWT no JS** e proxy same-origin Cloudflare Pages | Resolvido (`__Host-` ativo quando HTTPS sem `COOKIE_DOMAIN` e `SameSite != none`). | **Resolvido** |
| **Refresh Token, Rotação & Revogação Imediata** | Token opaco (`randomBytes`), hash SHA-256 no Postgres, `familyId`, detecção de reuso, grace window de `10s`, revogação imediata no Redis via `/auth/logout` e expurgo periódico ativo a cada 6h em [session-management.service.ts](../apps/api/src/modules/auth/session-management.service.ts) | Resolvido. | **Resolvido** |
| **Consumo one-time sem TOCTOU (OAuth / Passkey / OTP)** | `GETDEL` atômico (`consumeString` / `consumeJson`) em [redis.service.ts](../apps/api/src/infra/redis.service.ts) usado por [google-oauth.service.ts](../apps/api/src/modules/auth/google-oauth.service.ts) e [passkey.service.ts](../apps/api/src/modules/auth/passkey.service.ts); `DEL` atômico no [otp.service.ts](../apps/api/src/modules/auth/otp.service.ts) + contadores Lua (`INCR` + `EXPIRE`) | Resolvido. | **Resolvido** |
| **OIDC RS256 & WebAuthn FIDO2** | Verificação RS256 estrita por JWKS cacheado (`iss`, `aud`, `nonce`, `exp`, `email_verified`) em [google-oidc.verifier.ts](../apps/api/src/modules/auth/google-oidc.verifier.ts) sem auto-link em conta não verificada; Passkeys + TOTP criptografado | Resolvido. | **Resolvido** |
| **Proteção CSRF** | [CsrfOriginGuard](../apps/api/src/common/guards/csrf-origin.guard.ts) global validando `Sec-Fetch-Site`, `Origin`/`Referer` contra `CORS_ORIGINS`, bloqueio de `Content-Type` de formulário e rejeição de mutação com cookie sem `Origin`/`same-origin` | Resolvido. | **Resolvido** |
| **Rate Limiting Distribuído** | `@nestjs/throttler` conectado ao [RedisThrottlerStorage](../apps/api/src/common/guards/redis-throttler.storage.ts) (script Lua atômico no Redis), limites estritos por rota (`/login`, `/register`, `/refresh`, `/verify-email`, `/resend-verification`, `/forgot-password`, `/reset-password`, `/mfa/totp/*`, `/mfa/verify`, `/passkeys/*`, `DELETE /auth/me`, `GET /auth/me/export`, `/pokedex/slots*`) e trava `(IP, email)` no login | **Trade-off conhecido:** `RedisThrottlerStorage` opera em modo *fail-open* se o Redis ficar inacessível para preservar disponibilidade. | **Baixa** |
| **Cabeçalhos HTTP, CSP & Body Limits** | API com `helmet()` (`defaultSrc: 'none'`, `frameAncestors: 'none'`, `baseUri: 'none'`, `CORP: same-site`), `Permissions-Policy`, `TRUST_PROXY`, `bodyParser: false` + `express.json({ limit: '64kb' })` + `urlencoded({ limit: '16kb' })` e tratamento `413`/`400` em [global-exception.filter.ts](../apps/api/src/common/filters/global-exception.filter.ts); Front com CSP + HSTS em [apps/web/public/_headers](../apps/web/public/_headers) (`script-src 'self' 'wasm-unsafe-eval'`, `worker-src 'self' blob:`, `connect-src 'self' blob: https://pokeapi.co https://raw.githubusercontent.com` para Draco WASM e `.glb` do Holocron 3D sem `ws: wss:` wildcard) e timeout `15s` / `502` seguro em [api-proxy.ts](../apps/web/cloudflare/api-proxy.ts) | `style-src` no front ainda usa `'unsafe-inline'` até adoção futura de `ngCspNonce`. | **Média** |
| **Validação de Entrada & SSRF** | `ZodValidationPipe` `.strict()` em corpo/query/params, `PokemonIdentifierParamSchema` (`{1,64}`), `redirect: 'error'` em `PokeApiCacheService`, `GoogleOAuthHttpClient` e `MailService`, e validação Zod na ida/volta do Redis | Resolvido. | **Resolvido** |
| **WebSockets (`/ws/world`)** | [WorldGateway](../apps/api/src/modules/world/world.gateway.ts) rejeita `!origin` em `NODE_ENV=production`, valida `CORS_ORIGINS` com normalização e aplica cota simultânea (`10` conexões/IP, `1000` globais) com log `WS_CONNECTION_LIMIT_HIT` | Conexão permanece estritamente read-only para o ticker público da topbar. | **Baixa** |
| **Open Redirect no Front** | [auth.guard.ts](../apps/web/src/app/core/guards/auth.guard.ts) restringe `targetRoute` por regex `^\/[a-zA-Z0-9/_-]*$` e o callback Google redireciona apenas para `WEBAUTHN_ORIGIN` | Resolvido. | **Resolvido** |
| **Segredos, Logs & Supply Chain** | [StructuredLoggerService](../apps/api/src/common/telemetry/structured-logger.service.ts) aplica redação recursiva (`authorization`, `cookie`, `password`, `token`, `otp`, `Bearer`, query OAuth) + logs HTTP usam `req.path` sem query string; Docker Compose usa `${VAR:?}`; `ci.yml` executa **Gitleaks**, **Trivy** (`CRITICAL`), **`npm audit --omit=dev --audit-level=critical`** e job **`integration-e2e`** com Postgres/Redis/Kafka reais | Triagem aberta: `npm audit --omit=dev` reporta `4` avisos `high` transitivos em `@prisma/config` (CLI do `prisma@6.19.3` listado sob `@prisma/client`, dependente de `prisma@7` ESM). Em runtime de produção o impacto é mitigado porque o CLI `/opt/prisma` foi removido do [api.Dockerfile](../infra/docker/api.Dockerfile). | **Baixa** |

---

## 3. Camada 1 — Blindagem de Autenticação (Evoluindo além do JWT Padrão)

A crítica mais importante ao fluxo atual é estrutural: **em uma arquitetura onde front-end e back-end convivem sob o mesmo domínio/proxy (`127.0.0.1:4200` -> `/api` e `/socket.io`, ou domínio/subdomínio único em produção), expor um JWT Bearer ao JavaScript do navegador é risco desnecessário**.

### 3.1. Comparativo das Arquiteturas Alvo de Sessão

| Critério | **Opção A: Sessão Opaca no Redis + Cookie `HttpOnly` (BFF Puro — Recomendado)** | **Opção B: JWT Hardened (`EdDSA` + Revogação `jti` no Redis + Cookie/Bearer)** |
| :--- | :--- | :--- |
| **Token acessível via JavaScript (XSS)** | **Zero.** O browser nunca recebe token no JSON nem envia `Authorization: Bearer`. | Em Cookie `HttpOnly`: zero no JS. Em Bearer RAM: ainda exposto a XSS ativo. |
| **Revogação instantânea (logout/ban/troca de senha)** | **Imediata (`< 1ms`).** `DEL session:{id}` no Redis invalida HTTP e novas conexões WS na hora. | Exige consulta adicional de blacklist `jti` ou `sessionVersion` no Redis em toda requisição protegida (perde a vantagem "stateless"). |
| **Superfície criptográfica** | ID opaco de 256 bits (`randomBytes(32)`); nenhum parser JWT, sem risco de `alg=none` ou confusão de chave. | Requer pinagem estrita de algoritmo (`EdDSA`/`ES256`), `iss`, `aud`, rotação de chave `kid`. |
| **Compatibilidade com WebSocket (`/ws/world`, `/ws/battle`)** | Excelente no modelo **same-origin / proxy** (handshake envia o cookie `HttpOnly` automaticamente; servidor valida no Redis). | Funciona tanto por cookie quanto por token no `auth` do handshake, útil se um cliente não-browser externo existir no futuro. |
| **Dependência operacional** | Exige alta disponibilidade do **Redis** para autenticar (que já é crítico para cache, ranking e idempotência no PokéVerse). | Em fallback extremo sem Redis, assinatura pode validar expiração curta, mas sem revogação imediata. |

### 3.2. Arquitetura Alvo Recomendada: BFF com Sessão Opaca no Redis + Refresh Rotacionado

```mermaid
sequenceDiagram
  actor Trainer as "Navegador (Angular)"
  participant API as "NestJS AuthController"
  participant Redis as "Redis 7 (Sessões Ativas)"
  participant PG as "PostgreSQL (Refresh Family)"

  Trainer->>API: "POST /api/v1/auth/login (email, senha)"
  API->>PG: "Busca Trainer (ou executa Argon2id dummy)"
  API->>Redis: "SET sess:{sidHash} = {trainerId, username, familyId} EX 900"
  API->>PG: "Grava RefreshToken SHA-256 + familyId (TTL 7d)"
  API-->>Trainer: "200 OK JSON {trainer} + Set-Cookie __Host-pv_session (HttpOnly, SameSite=Lax, Path=/)"
  Note over Trainer,API: "Set-Cookie __Host-pv_refresh (HttpOnly, SameSite=Lax, Path=/api/v1/auth)"

  Trainer->>API: "PUT /api/v1/pokedex/slots/0 + Origin/Sec-Fetch-Site válidos"
  Note right of Trainer: "Browser anexa cookie de sessão automaticamente"
  API->>Redis: "GET sess:{sidHash} (< 2ms)"
  API-->>Trainer: "200 OK"

  Trainer->>API: "POST /api/v1/auth/logout"
  API->>Redis: "DEL sess:{sidHash} (revogação imediata)"
  API->>PG: "Revoga toda a familyId do RefreshToken"
  API-->>Trainer: "204 No Content + Clear-Cookie"
```

### 3.3. Autenticação Moderna Sem Atrito (Adicional à Sessão)

- **Passkeys (WebAuthn / FIDO2):**
  - Fluxo resistente a *phishing* vinculado à origem (`rpID`) com desafio criptográfico único gravado no Redis (`TTL 120s`).
  - Nova tabela `TrainerPasskey` no Prisma (`credentialId`, `publicKey`, `counter` monotônico anti-clonagem, `transports`, `deviceType`).
- **Login Social via OAuth2 + OIDC PKCE (`S256`):**
  - Provedores de desenvolvedor/gamer: **GitHub**, **Google** e **Discord**;
  - `state` (anti-CSRF) + `nonce` + `code_verifier` armazenados exclusivamente no lado do servidor/Redis ligados a cookie `HttpOnly` temporário;
  - Tabela `TrainerOAuthAccount` vinculando `(provider, providerAccountId)` sem sobrescrever conta existente de mesmo e-mail não verificado (*Account Takeover Prevention*).

### 3.4. Controles Obrigatórios em Qualquer Estratégia de Auth

1. **Equalização de Tempo no Login (Anti-*Timing Enumeration*):**
   - Pré-computar um hash Argon2id fictício (`DUMMY_ARGON2_HASH`) na inicialização do `AuthService`. Se o `email` não existir no banco, executar `await argon2.verify(DUMMY_ARGON2_HASH, input.password)` antes de responder `401 Credenciais inválidas.`, mantendo exatamente a mesma latência (`~40–100ms`).
   - Padronizar mensagens de `/register` quando possível ou aplicar cooldown por IP para impedir coleta de e-mails cadastrados.
2. **Throttling Multidimensional em Banco/Redis no Login:**
   - Limitar por **IP + e-mail normalizado** (ex.: 5 falhas -> backoff exponencial / bloqueio temporário de 5 min no Redis para a dupla `(ip, email)`, impedindo *credential stuffing* distribuído sem causar bloqueio permanente da conta por atacante).
3. **Semântica Máxima de Cookies em Produção (`NODE_ENV=production`):**
   - Prefixos **`__Host-`** quando sobre HTTPS sem atributo `Domain`:
     - Cookie de Sessão: `__Host-pv_session` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`).
     - Cookie de Refresh: `__Host-pv_refresh` (`HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/api/v1/auth`).
   - Em desenvolvimento HTTP local (`http://127.0.0.1:4200`), manter nomes sem `__Host-` com flag `COOKIE_SECURE=false` somente quando `NODE_ENV=development`.
4. **Expurgo Automático de Sessões:**
   - Cron/worker leve diário removendo `RefreshToken` cujo `expiresAt < NOW() - INTERVAL '7 days'` ou revogados há mais de 30 dias.
5. **Regra de Segredos e Políticas de Senha:**
   - Mínimo de **8 caracteres** no schema atual (`PasswordSchema` — padrão NIST SP 800-63B, recomendando passphrases de 12+ caracteres ao usuário), máximo até **128** (aceitando espaços sem regras arbitrárias que enfraquecem senhas), nunca truncando antes do Argon2id.
   - Se mantiver JWT (`EdDSA`/`ES256` ou `HS256`): exigir segredo com entropia alta (`>= 256 bits`) no `.env`, validar `algorithms`, `iss: 'pokeverse-api'` e `aud: 'pokeverse-web'`, e incluir `jti` + verificação de revogação no Redis.

---

## 4. Camada 2 — Segurança Web: Anti-CSRF, XSS, CSP e Redirecionamento Seguro

### 4.1. Defesa em Profundidade Contra CSRF

Como cookies `HttpOnly` são anexados automaticamente pelo navegador, todas as rotas de mutação (`POST`, `PUT`, `PATCH`, `DELETE`) devem passar por um **`CsrfOriginGuard` global**:

1. Exigir `SameSite=Lax` (ou `Strict` onde não quebre retorno de OAuth2) em todos os cookies de sessão e refresh.
2. Verificar os cabeçalhos modernos **Fetch Metadata** enviados pelo navegador:
   - Rejeitar (`403`) requisições com `Sec-Fetch-Site: cross-site` em métodos mutáveis (exceto endpoints estritamente públicos que não lêem cookies, se houver).
3. Validar explicitamente `Origin` (e `Referer` como fallback para clientes sem `Origin`) contra a allowlist `CORS_ORIGINS` em todo `POST`/`PUT`/`PATCH`/`DELETE` autenticado por cookie (exigindo presença de `Origin` ou `Sec-Fetch-Site: same-origin` em navegadores).
4. Bloquear `Content-Type: text/plain` ou `application/x-www-form-urlencoded` nas rotas JSON da API REST para que formulários HTML simples cross-origin não consigam disparar requisições sem *preflight* CORS.

### 4.2. Content Security Policy (CSP) e Hardening HTTP

O `helmet()` atual precisa de configuração explícita por ambiente para proteger o **Angular + Babylon.js 9** sem enfraquecer diretivas:

| Diretiva / Header | Valor Recomendado em Produção | Justificativa Técnica no PokéVerse |
| :--- | :--- | :--- |
| `default-src` | `'self'` | Bloqueia qualquer origem externa não autorizada por padrão |
| `script-src` | `'self' 'wasm-unsafe-eval'` | Zero `'unsafe-inline'` e zero `'unsafe-eval'` JS; `'wasm-unsafe-eval'` habilitado para decodificação WASM do Draco (`DracoDecoder` em `/assets/draco/`); `ngCspNonce` no Angular caso estilos/scripts precisem de nonce |
| `style-src` | `'self' 'unsafe-inline'` (ou preferencialmente **nonces via `ngCspNonce`** + hashes) | Eliminar `'unsafe-inline'` completamente usando nonce dinâmico do Angular (`CSP_NONCE`) |
| `img-src` | `'self' https://raw.githubusercontent.com data: blob:` | Sprites oficiais da PokéAPI, texturas locais WebP/SVG e snapshots `DynamicTexture`/Blob do WebGL |
| `media-src` | `'self' https://raw.githubusercontent.com blob:` | *Cries* de Pokémon e efeitos via Web Audio |
| `connect-src` | `'self' blob: https://pokeapi.co https://raw.githubusercontent.com` | Proxy `/api/v1/pokedex/*`, fallback PokéAPI, download CORS de modelos 3D `.glb` (`Pokemon-3D-api/assets`) e leitura local de `.wasm`/texturas `blob:` via `@babylonjs/loaders` |
| `worker-src` | `'self' blob:` | Web Workers do `DracoDecoder` (Babylon.js) |
| `frame-ancestors` | `'none'` | Previne **Clickjacking** |
| `object-src` | `'none'` | Bloqueia plugins legados (Flash/PDF embutido) |
| `base-uri` | `'self'` | Impede ataques de hijacking de `<base href>` |
| `form-action` | `'self'` | Impede sequestro de destino de `<form>` |
| `Permissions-Policy` | `camera=(), microphone=(), geolocation=(), payment=()` | Desativa APIs de hardware sensíveis não utilizadas pela aplicação |
| `Strict-Transport-Security` | `max-age=31536000; includeSubDomains` *(apenas HTTPS)* | Obriga TLS contínuo em produção |

### 4.3. Segurança no Front-end Angular (`apps/web`)

- **Zero bypass de sanitização:** proibido `bypassSecurityTrustHtml`, `bypassSecurityTrustScript` e `[innerHTML]` com entrada da PokéAPI, apelidos de Pokémon ou nomes de conta.
- **Validação estrita de URLs de mídia e links:** todo `spriteUrl`, `cryUrl` ou link vindo da API passa por Zod (`z.url()`) e por verificação explícita `protocol === 'https:'` (bloqueando `javascript:` e `data:text/html`).
- **Prevenção de Open Redirect:** ao implementar retorno automático para `targetRoute` / `returnUrl` após login em [auth.guard.ts](../apps/web/src/app/core/guards/auth.guard.ts), aceitar exclusivamente caminhos relativos internos (`^\/[a-zA-Z0-9/_-]*$`), rejeitando `//evil.com`, `https://...` ou `\`.
- **Zero exposição de segredos em bundle ou Storage:** `localStorage` e `sessionStorage` só podem guardar preferências não sensíveis (`pv_quality_pref`, áudio/cenário com opt-in LGPD) — **nunca tokens, emails ou IDs privados manipuláveis para bypass de autorização**.

---

## 5. Camada 3 — Blindagem da API NestJS (`apps/api`)

1. **BOLA / IDOR Zero (Regra Inviolável em Todos os Serviços):**
   - Toda consulta/mutação em recursos de usuário (`PokedexSlot`) recebe `trainer.trainerId` extraído exclusivamente da sessão validada no servidor e inclui `trainerId` diretamente na cláusula `where` da query Prisma (`where: { trainerId_slotIndex: { trainerId, slotIndex } }`).
   - Nunca aceitar `trainerId` no corpo JSON (`SavePokedexSlotSchema.strict()` já bloqueia campos extras).
2. **Hardening da Integração Externa (`PokeApiCacheService` — SSRF & Cache Poisoning):**
   - Limitar comprimento do parâmetro `:idOrName` para **`1..64` caracteres** (`SAFE_POKEMON_PARAM = /^[a-z0-9-]{1,64}$/`) para barrar abuso de chaves gigantes no Redis e *log flooding*.
   - Passar `redirect: 'error'` em todas as chamadas `fetch()` para a PokéAPI, travando qualquer possibilidade de redirecionamento aberto para rede interna (*SSRF*).
   - Continuar validando tanto a resposta da PokéAPI quanto o JSON lido do Redis com `PokemonDetailSchema.safeParse(...)` antes de devolver ao cliente.
3. **Rate Limiting Distribuído com Redis & Quotas de Payload:**
   - Conectar `@nestjs/throttler` ao **Redis** (`RedisService`) para que múltiplas réplicas compartilhem contadores de limite.
   - Definir limites por rota:
     - `/api/v1/auth/login` e `/register`: `5–10 req/min` por IP + janela progressiva por e-mail;
     - `/api/v1/auth/refresh`: `20 req/min`;
     - `/api/v1/pokedex/slots` (escritas): `30 req/min`;
     - Global fallback: `120 req/min`.
   - Configurar limites explícitos de corpo no Express (`json({ limit: '64kb' })`, `urlencoded({ limit: '16kb', extended: false })`) em [app.setup.ts](../apps/api/src/app.setup.ts), desabilitar `x-powered-by` e configurar `trust proxy` numérico exato (`1`) apenas quando atrás de proxy reverso confiável (Nginx/Cloudflare) para evitar falsificação de `X-Forwarded-For`.
4. **Sanitização de Erros & Prevenção de Vazamentos:**
   - [global-exception.filter.ts](../apps/api/src/common/filters/global-exception.filter.ts) nunca devolve `stack`, código Prisma (`P2002`, SQL) ou chaves de ambiente; apenas `{ code, message, correlationId }`.
   - Adicionar higienização em logs de requisições/exceções para mascarar automaticamente cabeçalhos `authorization`, `cookie`, `set-cookie` e chaves `password`/`token`/`secret`.

---

## 6. Camada 4 — WebSocket Seguro (`/ws/world`)

| Controle WebSocket | Estado Atual (Implementado) |
| :--- | :--- |
| **Operação Somente Leitura** | `WorldGateway` entrega apenas o ticker público de eventos sem aceitar `@SubscribeMessage` mutáveis do cliente |
| **Validação de Origem (`CORS` WS)** | `isAllowedWebSocketOrigin` **rejeita `Origin` ausente quando `NODE_ENV=production`** e valida `CORS_ORIGINS` normalizada |
| **Cota de Conexões por IP** | Limite ativo em `WorldGateway`: máx. `10` sockets simultâneos por IP e `1000` globais (`WS_CONNECTION_LIMIT_HIT` + `disconnect(true)`) |

---

## 7. Camada 5 — Infraestrutura de Dados: PostgreSQL, Redis e Kafka/Redpanda

### 7.1. PostgreSQL + Prisma ORM

- **Separação de migrations vs. runtime stateless:** [api.Dockerfile](../infra/docker/api.Dockerfile) **não executa** `prisma migrate deploy` no startup nem carrega o CLI `/opt/prisma` em runtime; as migrations rodam em **etapa única pré-deploy** no [.github/workflows/deploy.yml](../.github/workflows/deploy.yml) via `DATABASE_URL_UNPOOLED`, eliminando competição entre réplicas simultâneas e permitindo uso de role restrita (`DML` sem `DDL`) para a aplicação em nuvem.
- **SSL obrigatório em nuvem:** `DATABASE_URL` no Neon/Supabase sempre com `?sslmode=verify-full` (ou padrão TLS estrito gerenciado).
- **SQL bruto seguro:** única query raw atual está em [outbox-event.repository.ts](../apps/api/src/modules/events/outbox-event.repository.ts) usando *tagged template* parametrizado (`tx.$queryRaw`). Fica **proibido** `$queryRawUnsafe` ou `$executeRawUnsafe`.
- **Higiene periódica (`OutboxEvent` & `RefreshToken`):** [SessionManagementService](../apps/api/src/modules/auth/session-management.service.ts) executa expurgo periódico a cada `6h` (janela de retenção de `7` dias) removendo `RefreshToken` expirados/revogados e `OutboxEvent` já publicados.

### 7.2. Redis 7 (Segregação de Domínios e Política de Eviction)

- **Alerta crítico de arquitetura Redis:**
  - Dados **voláteis recomputáveis** (cache da PokéAPI `pokeapi:v2:*`) toleram `eviction` (`allkeys-lru`), mas **Sessões opacas (`sess:*`), Idempotência Kafka (`idemp:*`) e Rate Limiting (`rl:*`) NÃO podem sofrer despejo aleatório** se o cache crescer.
  - **Solução prática:** usar `noeviction` no Redis principal controlando limite máximo do cache da PokéAPI (apenas ~1.350 Pokémon + catálogo cabem em `< 40 MB`), **ou** separar instâncias/databases lógicos distintos no ambiente gerenciado.
- **Produção Upstash / Redis gerenciado:** exigir TLS (`rediss://`), senha forte e ACL impedindo comandos administrativos perigosos (`FLUSHALL`, `FLUSHDB`, `CONFIG`, `EVAL` se desnecessário) para o usuário da API.

### 7.3. Redpanda / Kafka

- **Autenticação & Criptografia em produção:** SASL (`SCRAM-SHA-256` / `SCRAM-SHA-512`) + TLS habilitados (padrão suportado pela Aiven Free).
- **Validação na entrada e saída (*Defense in Depth*):** produtor valida evento via `WorldTickerEventSchema.parse` dentro da transação; consumidor valida novamente com `.safeParse(...)` e encaminha mensagens corrompidas (*poison pills*) para `pokeverse.dlq.v1` sem travar a partição nem aplicar efeitos duplicados (`SET idemp:... NX EX 86400`, com rollback no `catch`).
- **Teto de DLQ & Privacidade:** nunca gravar `password`, `email` sensível ou `cookie` em `payload` de `OutboxEvent`, já que eventos em `pokeverse.world.events.v1` são transmitidos globalmente no Ticker e auditáveis no Redpanda Console.

---

## 8. Camada 6 — Containers Docker, Supply Chain & CI/CD DevSecOps

1. **Hardening do Container da API ([api.Dockerfile](../infra/docker/api.Dockerfile)):**
   - Multi-stage (`node:22-slim`), copiando apenas `dist/`, `node_modules` de produção com `.prisma/client` gerado (sem CLI `/opt/prisma` e sem pasta `prisma/` de migrations), **removendo no estágio `runner` os módulos e binários globais `npm` e `corepack` (`/usr/local/lib/node_modules/{npm,corepack}` e wrappers em `/usr/local/bin`)** para reduzir a superfície de ataque e impedir vulnerabilidades transitivas da imagem base no Trivy (ex.: `CVE-2026-137199` em `cross-spawn@7.0.6`);
   - Execução sem privilégios (`USER node`), `HEALTHCHECK` apontando para `/health/live` e `CMD ["node", "apps/api/dist/main.js"]`;
   - Para ambientes orquestrados adicionais: aplicar `read_only: true`, `cap_drop: [ALL]`, `security_opt: [no-new-privileges:true]` e tetos de memória/CPU.
2. **Pipeline de Segurança & Integração Real ([ci.yml](../.github/workflows/ci.yml)):**
   - **Secret Scanning:** `gitleaks` em container (`--no-git --redact`) executado antes de `npm ci` (apoiado por [`.gitleaks.toml`](../.gitleaks.toml)) em todo push/PR;
   - **Dependências (SCA):** `npm ci` + `npm audit --omit=dev --audit-level=high` bloqueante (`0` vulnerabilidades via `overrides` + `@prisma/config`) e geração de **SBOM CycloneDX**;
   - **Qualidade Estática, Zero Duplicação & SonarQube Gate (`ci.yml`):** `npm run lint` (`eslint-plugin-sonarjs` + `no-await-in-loop` + complexidade/profundidade/tamanho), `npm run audit:duplication` (`jscpd` a `0%` respeitando `.sonarcloud.properties`) e job bloqueante `sonarqube` ([`scripts/sonar-quality-gate.mjs`](../scripts/sonar-quality-gate.mjs) reprovando qualquer issue de qualquer severidade, Security Hotspot `TO_REVIEW` ou duplicação);
   - **Varredura de Imagem (Trivy):** `aquasecurity/trivy-action` pinado por commit SHA imutável (`v0.36.0`) falhando o pipeline em vulnerabilidades `CRITICAL` na imagem `pokeverse-api:ci`;
   - **Backing Services Reais no CI:** job dedicado `integration-e2e` provisionando `postgres:16-alpine`, `redis:7-alpine` e `apache/kafka:3.9.2` reais, aplicando `prisma migrate deploy` e executando [app.integration-spec.ts](../apps/api/test/app.integration-spec.ts), separado da suíte HTTP edge ([app.e2e-spec.ts](../apps/api/test/app.e2e-spec.ts)).
3. **Observabilidade de Segurança (Alertas Acionáveis):**
   - Eventos estruturados com `errorCode` explícito em [StructuredLoggerService](../apps/api/src/common/telemetry/structured-logger.service.ts) (com redação automática de segredos/tokens/PII):
     - `REFRESH_REUSE_DETECTED`
     - `LOGIN_RATE_LIMIT_HIT`
     - `CSRF_ORIGIN_BLOCKED`
     - `WS_CONNECTION_LIMIT_HIT`
     - `POKEAPI_CIRCUIT_OPEN`
     - `REDIS_THROTTLE_DEGRADED`
     - `PURGE_EXPIRED_WARN`

---

## 9. Governança Ampliada de Segurança, Privacidade, Operações e IA (35 Controles)

> **Contexto real da arquitetura:** após a separação definitiva entre a Pokédex (`pokedex-frontend`) e o repositório do Jogo (`covenant`), o módulo `DevkitAgentModule` (LangChain + LangGraph + MCP) passou a residir exclusivamente no `covenant`. Neste repositório, aplicam-se os controles ativos de autenticação, borda, RBAC, anti-SSRF, DLP, auditoria imutável (`AuditLog`) e SCA/SAST/SonarQube, mantendo documentados os requisitos da **Onda 5 — Gate Pré-IA** como norma preventiva para qualquer futura funcionalidade com modelos.

### 9.1. Pilar 1 — Acesso, Borda e Controle de Permissões (`#1, #2, #16, #20, #23, #28, #33, #34`)

| # | Controle | Estado Atual no Código | Lacuna / Extensão Adicionada | Regra & Implementação Alvo (`REQ-SEC`) |
| :-: | :--- | :--- | :--- | :--- |
| **1** | **Autenticação forte para chamadas de API** | **Implementado no BFF:** sessões opacas no Redis + cookies `__Host-`/`__Secure-`, Argon2id, TOTP, Passkeys FIDO2 e Google OAuth PKCE. | Para múltiplos consumidores internos ou gateway ML dedicado no futuro, adicionar tokens M2M escopados/HMAC ou mTLS entre serviços. | Exigir `SessionAuthGuard` + MFA para rotas humanas e credenciais server-side isoladas / M2M assinadas sem exposição no client (**`REQ-SEC-01`**). |
| **2** | **Autorização baseada em escopos e papéis (RBAC)** | **Implementado:** `@Roles(...)` (`VISITOR`, `TRAINER`, `MODERATOR`, `ADMIN`) e `@Scopes(...)` (`pokedex:read`, `pokedex:write`, `account:read`, `account:manage`, `lab:run`, `ops:audit`) no [`RbacGuard`](../apps/api/src/common/guards/rbac.guard.ts) com política *deny-by-default* em todas as rotas privadas (`AuthController`, `MfaController`, `GoogleOAuthController`, `PokedexController`) e preservação de `Trainer.role` no refresh/passkey. | Expandir conforme eventuais experimentos futuros. | Manter *deny-by-default* em qualquer novo controller/handler e princípio do menor privilégio (**`REQ-SEC-02`**). |
| **16** | **Limitação de capacidade contra geração/execução automática de comandos** | **Sem execução dinâmica de IA neste repositório:** `pokedex-frontend` não executa shell/prompts nem ferramentas generativas. | Aplicável apenas se IA for introduzida no futuro. | Proibir execução automática de código/comandos gerados por IA no servidor (**`REQ-SEC-16`**). |
| **20** | **Rotinas de revisão de permissões concedidas a terceiros** | **Não coberto:** operadores listados na LGPD ([doc 16](16-cookies-lgpd-e-requisitos.md)), sem auditoria periódica formal por ser ambiente experimental. | Checklist de tokens e escopos OAuth em Cloudflare, Azure, Neon, Upstash, Aiven, Resend, Google. | Manter revisão periódica de credenciais (**`REQ-SEC-20`**). |
| **23** | **Controle estrito de acesso aos logs e métricas sensíveis** | **Implementado:** `StructuredLoggerService` mascara segredos/PII e registra apenas `req.path` (sem stack local de Grafana/OTel neste laboratório). | Manter RBAC/rede privada em consoles gerenciados. | Restringir acesso a logs em produção (**`REQ-SEC-23`**). |
| **28** | **Proteção contra DDoS e WAF (Web Application Firewall)** | **Parcial:** Cloudflare Pages na borda web + `RedisThrottlerStorage` na API + body limits `64kb`/`16kb` + cota WS (`10`/IP, `1000` globais). | Falta WAF com regras gerenciadas OWASP na origem. | Ativar regras WAF + rate limit L7 se virar produção (**`REQ-SEC-28`**). |
| **33** | **Prevenção contra SSRF (Server-Side Request Forgery)** | **Implementado pós-DNS:** utilitário [`assertSafeOutboundUrl`](../apps/api/src/common/http/safe-outbound-http.ts) ativo em `PokeApiHttpCacheClient` (`pokeapi.co` e `graphql.pokeapi.co`), `GoogleOAuthHttpClient` e `MailService` (allowlist HTTPS + `redirect: 'error'` + bloqueio RFC1918/loopback/`169.254.169.254`/IPv6 local pós-DNS). | Aplicado a todas as saídas HTTP externas atuais. | Manter allowlist estrita de domínios HTTPS (**`REQ-SEC-33`**). |
| **34** | **Configuração estrita de CORS e CSP** | **Implementado com ressalva:** `CORS_ORIGINS` explícito em [app.setup.ts](../apps/api/src/app.setup.ts) (`credentials: true`), `!origin` bloqueado no `WorldGateway` em prod, `helmet()` e CSP em [apps/web/public/_headers](../apps/web/public/_headers) (`script-src 'self' 'wasm-unsafe-eval'`, `object-src 'none'`, `frame-ancestors 'none'`). | `style-src` no front ainda usa `'unsafe-inline'` até adoção futura de `ngCspNonce`. | Manter zero wildcard (`*`) em CORS e CSP estrita (**`REQ-SEC-34`**). |

### 9.2. Pilar 2 — Privacidade e Proteção de Dados (`#4, #5, #6, #8, #10, #18, #19, #26, #30`)

| # | Controle | Estado Atual no Código | Lacuna / Extensão Adicionada | Regra & Implementação Alvo (`REQ-SEC`) |
| :-: | :--- | :--- | :--- | :--- |
| **4** | **Logging mínimo e seguro (zero PII)** | **Coberto na API/Web:** redação recursiva no `StructuredLoggerService`, HTTP logs só com `req.path` e Kafka ticker sem PII. | N/A | Proibir logging com PII, e-mails, tokens ou IPs em claro (**`REQ-SEC-04`**). |
| **5** | **Criptografia de ponta a ponta (em trânsito e em repouso)** | **Parcial:** HTTPS/TLS + HSTS na borda, `sslmode=verify-full` no Postgres, `rediss://` TLS, mTLS+SASL no Kafka e AES-256-GCM para TOTP, grace refresh e Outbox de e-mail. | KMS gerenciado opcional fora do escopo experimental. | Exigir TLS 1.2+/1.3 estrito e criptografia AES-256-GCM (**`REQ-SEC-05`**). |
| **6** | **Tokenização de dados sensíveis pré-modelo** | **Sem modelo LLM neste repositório:** os fluxos agênticos vivem no repositório `covenant`. | N/A nesta Pokédex. | N/A (**`REQ-SEC-06`**). |
| **8** | **Sanitização de saída contra segredos e chaves internas** | **Implementado na API:** `GlobalExceptionFilter`, `env.schema.ts` e `StructuredLoggerService` mascaram chaves, DSNs e PII em erros e logs. | N/A | Nunca expor stack traces ou segredos ao cliente (**`REQ-SEC-08`**). |
| **10** | **Detectores de vazamento de dados e exfiltração** | **Parcial (CI + Redação DLP):** **Gitleaks** no `ci.yml` e redação DLP ampliada (JWT, PEM e e-mail) em `StructuredLoggerService`, além de *rate limit* em `GET /auth/me/export`. | Alertas comportamentais de exfiltração fora de escopo. | Manter Gitleaks + DLP em logs (**`REQ-SEC-10`**). |
| **18** | **Consentimento explícito para uso/processamento de dados pessoais** | **Coberto para cookies/conta LGPD (`PrivacyConsentSchema`):** `PrivacyConsentStore` gere preferências granulares (`functionalPreferences`, `optionalTelemetry`), somadas a `GET /auth/me/export` e `DELETE /auth/me`. | Zero telemetria remota ativa neste ambiente. | Exigir opt-in revogável antes de gravar preferências opcionais (**`REQ-SEC-18`**). |
| **19** | **Políticas automatizadas de retenção e deleção (TTL)** | **Ativo:** TTLs Redis (`15m` sessão, `10m` OTP, `24h/7d` cache), retenção `3d` no Kafka, expurgo `6h` (`7d`) de `RefreshToken`/`OutboxEvent` e `DELETE /auth/me`. | Logs locais não são retidos em Loki/Tempo. | Manter TTLs e expurgos automatizados (**`REQ-SEC-19`**). |
| **26** | **Anonimização / Privacidade estrutural** | **Não aplicável:** sem datasets públicos ou treinamento ML. | N/A | N/A (**`REQ-SEC-26`**). |
| **30** | **Cofre de segredos centralizado** | **Parcial:** GitHub Actions Secrets, segredos criptografados em Azure/Cloudflare, `.env` local validado por `env.schema.ts` e Gitleaks no CI. | Key Vault dedicado fora do escopo experimental. | Zero `.env` ou chave versionada no repositório (**`REQ-SEC-30`**). |

### 9.3. Pilar 3 — Conteúdo e Integridade (`#7, #9, #11, #14, #15, #22, #24`)

Os controles específicos de inferência LLM (`#7, #9, #11, #14, #15, #22, #24`) não se aplicam neste repositório (não há LLM, MCP nem emulador WASM aqui — esses domínios residem no [`covenant`](../../covenant/README.md)); entradas HTTP são protegidas por `ZodValidationPipe` `.strict()` e assinaturas Google OIDC RS256 JWKS / Passkeys FIDO2.

### 9.4. Pilar 4 — Operações, Supply Chain e Auditoria (`#3, #12, #13, #17, #21, #25, #27, #29, #31, #32, #35`)

| # | Controle | Estado Atual no Código | Lacuna / Extensão Adicionada | Regra & Implementação Alvo (`REQ-SEC`) |
| :-: | :--- | :--- | :--- | :--- |
| **3** | **Rate limiting configurado por chave ou por usuário** | **Implementado por Usuário/IP:** [`TrainerThrottlerGuard`](../apps/api/src/common/guards/trainer-throttler.guard.ts) sobre `RedisThrottlerStorage` Lua chaveia por `trainer:{trainerId}` autenticado ou `ip:{addr}`, somado à trava `(IP, email)` no login e cota WS por IP. | N/A | Manter cota por `trainerId`/IP em Redis Lua (**`REQ-SEC-03`**). |
| **12** | **Monitoramento contínuo de performance Web/API** | **Leve:** `FpsWatchdog` + `QualityStore` no cliente (`ULTRA`/`BALANCED`/`LITE`) e logs JSON com `traceparent` na API (stack Grafana/Sentry/OTel removida por ser pesada para este lab). | N/A | Manter orçamento de bundle e watchdog FPS (**`REQ-SEC-12`**). |
| **13** | **Deploy imutável** | **Ativo:** imagens Docker pinadas no `deploy.yml`. | N/A | Manter rastreabilidade por commit SHA (**`REQ-SEC-13`**). |
| **17** | **Gatilhos de confirmação humana (`HITL`) para alto risco** | **Implementado na Conta (LGPD):** confirmação em 2 etapas para `DELETE /auth/me`. | N/A | Exigir confirmação explícita em exclusão de conta (**`REQ-SEC-17`**). |
| **21** | **Logs estruturados para incidentes** | **Ativo:** `errorCode`s estruturados no `StructuredLoggerService` e DLQ `pokeverse.dlq.v1`. | Sem Alertmanager externo/Sentry neste laboratório. | Preservar logs sanitizados e DLQ isolada (**`REQ-SEC-21`**). |
| **25** | **Documentação clara de escopo experimental** | **Ativo:** [README.md](../README.md) deixa explícito que é laboratório de testes (não produto). | N/A | Manter aviso e uso aceitável documentados (**`REQ-SEC-25`**). |
| **27** | **Responsabilidade dos provedores Free Tier** | **Formalizado:** operadores LGPD listados em [doc 16](16-cookies-lgpd-e-requisitos.md). | Planos Free/Student sem SLA comercial. | Consolidado na Seção 9.6 (**`REQ-SEC-27`**). |
| **29** | **Proteção contra abuso de upstream** | **Ativo:** cache Redis (`24h`/`7d`), *singleflight* e *Circuit Breaker* em `PokeApiCacheService`. | N/A | Proteger upstream PokéAPI dentro da Fair Use Policy (**`REQ-SEC-29`**). |
| **31** | **Escaneamento de dependências (SCA / SBOM)** | **Implementado:** [ci.yml](../.github/workflows/ci.yml) executa `npm audit --omit=dev --audit-level=high`, **Trivy** (`os,library`, `CRITICAL`) na imagem `pokeverse-api:ci` e gera/publica artefato **SBOM CycloneDX** (`sbom-cyclonedx.json`). | Manter atualização contínua se surgirem alertas `high`. | Manter SBOM CycloneDX + Trivy + `npm audit` bloqueantes (**`REQ-SEC-31`**). |
| **32** | **SAST & SonarQube Gate no CI/CD** | **Implementado:** [ci.yml](../.github/workflows/ci.yml) executa **CodeQL** (`sast`), ESLint + `eslint-plugin-sonarjs`, `audit:duplication` (`0%` CPD + paridade estática TS/HTML/SCSS), TypeScript, Gitleaks, Trivy, `app.e2e-spec.ts`, `integration-e2e` e job bloqueante **`sonarqube`** ([sonar-quality-gate.mjs](../scripts/sonar-quality-gate.mjs)), apoiados pelas skills `sonarqube-clean-code` e `sonarqube-quality-gate` ([doc 21](21-qualidade-de-codigo-sonarqube-e-regras.md)). | DAST externo fora do escopo experimental. | Manter CodeQL SAST + SonarQube Gate bloqueantes (**`REQ-SEC-32`**). |
| **35** | **Trilha de auditoria imutável** | **Implementado no PostgreSQL:** tabela `"AuditLog"` protegida por trigger SQL `prevent_audit_log_mutation()` (proíbe `UPDATE`/`DELETE`), fora do expurgo de `6h`, com [`AuditTrailService`](../apps/api/src/common/telemetry/audit-trail.service.ts) registrando LGPD (`export`/`delete` pseudonimizado), negações RBAC e reuso de refresh token (`REFRESH_REUSE_DETECTED`). | N/A | Manter triggers append-only e `trace_id` sanitizado (**`REQ-SEC-35`**). |

### 9.5. Limitações Arquitetônicas e Casos de Uso Proibidos (`#25` / `REQ-SEC-25`)

- **Limitações Arquitetônicas Conhecidas:**
  1. *Modo Degradado sem Redis (`RedisThrottlerStorage`):* opera em *fail-open* controlado caso o Redis caia momentaneamente para preservar disponibilidade de leitura pública, emitindo `REDIS_THROTTLE_DEGRADED`.
  2. *Modo Visitante Offline/Fallback PokéAPI:* em caso de indisponibilidade total da API NestJS, o front-end consulta apenas dados públicos de leitura diretamente na PokéAPI sem acesso a slots autenticados.
  3. *CSP `style-src` atual:* utiliza `'unsafe-inline'` exclusivamente para estilos até adoção futura de `ngCspNonce`, sem liberar scripts inline.
  4. *Escopo Exclusivo Pokédex (Lab):* módulos de jogo e agentes de IA foram movidos para o repositório [`covenant`](../../covenant/README.md).
- **Casos de Uso Estritamente Proibidos (Política de Uso Aceitável):**
  1. Uso da plataforma para coleta automatizada em massa (*scraping* abusivo), enumeração de contas, força bruta ou tentativa de contornar controles de sessão/CSRF/rate limit.
  2. Submissão de segredos corporativos, dados bancários ou documentos sensíveis (Art. 5º, II da LGPD) nos campos experimentais de perfil ou apelido de slot.

### 9.6. Matriz de Responsabilidade Compartilhada, Contratos e SLAs (`#27` / `REQ-SEC-27`)

| Parte Envolvida | Responsabilidades de Segurança & Proteção | Garantias / Referências |
| :--- | :--- | :--- |
| **PokéVerse Lab (Código & CI)** | Código validado (Zod, BFF, CSRF, Argon2id, AES-256-GCM), pipeline DevSecOps (`Gitleaks`, `Trivy`, `npm audit`, `integration-e2e`), gestão LGPD (`GET /auth/me/export`, `DELETE /auth/me`). | Projeto experimental sem SLA comercial; SLOs internos de referência em [doc 11](11-performance-hardware-gates-e-mobile.md). |
| **Provedores Gerenciados (Cloudflare Pages, Azure, Neon, Upstash, Aiven, Resend, Google OAuth)** | Infraestrutura TLS/mTLS e disponibilidade conforme planos gratuitos/estudante. | Regido pelos Termos/DPAs oficiais de cada operador. |
| **Usuário** | Uso lícito deste laboratório sem submissão de dados reais críticos nem tentativas de abuso. | Autoatendimento LGPD completo em `Segurança, 2FA & Dados da Conta`. |

---

## 10. Resumo das Ondas de Blindagem Executadas

| Onda | Escopo Concluído | Status |
| :--- | :--- | :---: |
| **Onda 1 — BFF Auth, HTTP, WS & CI/CD** | Sessão opaca Redis (`__Host-`/`__Secure-`), `CsrfOriginGuard`, Argon2id + dummy hash, Redis Lua throttler, `GETDEL` em OAuth/Passkeys, `bodyParser: false` (`64kb`/`16kb`), CSP + HSTS sem `ws: wss:`, `WorldGateway` com `!origin` e cota/IP, `StructuredLoggerService`, expurgo `6h`, `api.Dockerfile` stateless e CI (`integration-e2e`, Gitleaks, Trivy, `npm audit`) | **Concluída** |
| **Onda 4 — RBAC Granular, DLP, Anti-SSRF & Auditoria** | `@Roles`/`@Scopes` + `RbacGuard`, `TrainerThrottlerGuard`, `assertSafeOutboundUrl` pós-DNS, `AuditLog` append-only por trigger SQL + `AuditTrailService`, DLP ampliado, SBOM CycloneDX e SAST CodeQL + SonarQube Gate no `ci.yml` | **Concluída (Código/CI)** |
| **Limpeza Pokédex-Only** | Remoção de `ObjectStoragePort`/MinIO S3, stack OTel/Sentry/Grafana/Datadog, rotas `/telemetry/*` e tabelas/colunas residuais de jogo (`covenant` é o destino de qualquer módulo de jogo/IA) | **Concluída** |

---

### Checklist Rápido Antes de Cada Commit

- [ ] Nenhuma rota privada sem autenticação nem query sem filtro `trainerId` da sessão no servidor (e escopo/papel RBAC quando aplicável);
- [ ] Todo payload externo (HTTP body, params, query, WebSocket, Kafka, resposta da PokéAPI e JSON do Redis) validado por Zod `.safeParse` / `.parse`, com `redirect: 'error'` e proteção anti-SSRF em fetches externos;
- [ ] Nenhum segredo, token JWT, `passwordHash`, `tokenHash`, cookie ou PII em código, logs JSON, eventos públicos ou `localStorage`;
- [ ] Cabeçalhos `CSP`, `CORS`, `Origin`/`Sec-Fetch-Site` e cookies `HttpOnly` validados por testes automatizados E2E;
- [ ] `audit:sonar:local` (`lint` com `eslint-plugin-sonarjs` + `audit:duplication` `0%` + paridade estática TS/HTML/SCSS), `audit:sonar` (SonarCloud `0` issues/`0` hotspots/`0` duplicação), `typecheck`, testes unitários, E2E, `build`, SCA/Trivy/Gitleaks e futuras checagens SAST/DAST aprovados sem violações bloqueantes — aplicando as skills preventivas `sonarqube-clean-code` e `sonarqube-quality-gate` conforme [21 — Qualidade de Código, SonarQube e Regras](21-qualidade-de-codigo-sonarqube-e-regras.md);
- [ ] Se houver qualquer nova integração de terceiro ou módulo de IA/modelo: validar cofre de segredos (`REQ-SEC-30`), revisão de escopos (`REQ-SEC-20`), limites financeiros EDoS (`REQ-SEC-29`), trilha imutável (`REQ-SEC-35`), consentimento (`REQ-SEC-18`), TTL (`REQ-SEC-19`) e 100% dos portões da **Onda 5 (Gate Pré-IA)**.
