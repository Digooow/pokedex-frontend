<p align="center">
  <img src="docs/assets/banner.svg" alt="PokéVerse — Pokédex 3D & Laboratório Experimental" width="100%">
</p>

# Pokédex 3D & PokéVerse (Laboratório Experimental)

> [!IMPORTANT]
> **Leia antes de explorar este repositório (Laboratório de Testes — Não é um Produto):**
>
> - A **Pokédex / PokéVerse** virou oficialmente um **laboratório de testes**, um espaço onde experimento ideias, arquitetura, visuais 3D e infra sempre que dá vontade. **Este projeto NÃO deve ser levado como um projeto sério nem como produto final.**
> - Dele podem acabar nascendo ideias e peças para projetos mais sérios ou produtos reais — mas **ele próprio não é um produto**.
> - **Inspiração para outro repositório (`covenant`):** este projeto acabou virando inspiração para um projeto próprio mais sério, no repositório **`covenant`**. Se você olhar para este repositório e estranhar recursos que normalmente não fariam sentido em uma simples Pokédex (como criação de contas, Google OAuth, autenticação em 2 fatores, Passkeys, Redis, Redpanda/Kafka ou pipeline enterprise), visite o repositório do **`covenant`** — muita coisa daqui nasceu exatamente como experiência para ir para lá ou para projetos mais sérios.
> - Tudo o que era código/documentação exclusiva de **jogo** (personagens, overworld, Arcade WASM, Arena/Battle Frontier, agentes de IA, marketing) já foi removido daqui e arquivado/separado no **`covenant`**, mantendo neste repositório **única e exclusivamente a Pokédex** (com todo o polimento visual que ela recebeu) + os experimentos de backend/auth em cima de **PostgreSQL, Redis e Redpanda/Kafka**.

---

## O que Realmente Existe Aqui Hoje

### 1. Pokédex 3D Skeuomórfica & Enciclopédica (`apps/web`)

A **Pokédex** mantém intacto todo o polimento visual construído desde a Fase 0 estática até a versão atual em **Angular 22** (Standalone + Signals + Zoneless) e **Babylon.js 9**:

- **Carcaça 3D Fiel & Física da Tampa:** abertura 3D reversível (`preserve-3d` sem borrão na leitura), tokens em `oklch`, iluminação reativa ao ponteiro (`--luz-x` / `--luz-y`), microtexturas em `.webp`, câmera ótica animada e **4 cenários de fundo** alternáveis em perfis adaptativos de hardware (`ULTRA`, `BALANCED` e `LITE` via `FpsWatchdog`).
- **Busca Inteligente & Catálogo Contextual:** normalização Unicode (`NFD`), chave fonética bilíngue PT/EN e distância de Damerau-Levenshtein em `@pokeverse/shared`, além de filtros combinados por elemento, geração, egg group, região/habitat, jogo/versão, golpe e habilidade (completando listas unitárias com evoluções, tipos e vizinhos).
- **Visor LCD & Projeção Holográfica (Holograma-First):**
  - **Ficha Técnica (5 abas):** Resumo/Lore (com alternador Normal / Shiny / Home / Showdown animado), Base Stats + matriz defensiva `0x..4x`, Árvore Evolutiva + Formas regionais/Mega/Gmax, Golpes/Habilidades/Itens e Mapa/Encontros.
  - **Holocron 3D (`Babylon.js 9`):** streaming de modelos `.glb` (`1..1025`, normal e shiny) via `DRACOLoader` auto-hospedado (`/assets/draco/`), pedestal holográfico com giro 360° real, animações de esqueleto/idle e player de *cries* com espectrograma **Web Audio API** (`AnalyserNode`).
  - **Comparador 1v1:** comparação lado a lado com placar resumido `VS`, barras espelhadas e perfil defensivo.
  - **Calculadora de Atributos & Dano:** simulador completo com `25` naturezas oficiais, `8` presets Smogon OU/VGC, cálculo de dano Gen V–IX (`16` rolls + KO verdict) e Import/Export no formato Pokémon Showdown.
  - **Enciclopédia & Atlas das Regiões:** consulta paginada para `moves`, `abilities`, `items`, `berries`, `locations`, `regions`, `pokedexes`, `egg-groups`, `growth-rates`, `natures` e `types`, além da linha do tempo histórica (`1996–2022`) das 9 gerações (`Kanto` a `Paldea`).
- **10 Slots Azuis/Verdes & Navegação D-Pad:** cliques diretos para abrir favoritos, reordenação via Drag & Drop ou botões `↑`/`↓`, e suporte integral a navegação por D-Pad/teclado (`Enter`, `Esc`, setas).

### 2. Contas, Google OAuth, 2FA, Redis & Kafka (Experimentos de Plataforma)

> [!NOTE]
> **Por que uma Pokédex tem Login, Google OAuth, 2FA, Passkeys, Redis e Redpanda/Kafka?**
>
> Toda a navegação e consulta da Pokédex funciona **100% aberta para visitantes, sem necessidade de conta**. O módulo de contas (`AuthModule`), o cache distribuído (**Redis**) e a mensageria (**Redpanda / Kafka**) permaneceram aqui de propósito como **experimento prático** para testar esses recursos em fluxo real antes de utilizá-los em um projeto mais sério (como o **`covenant`**):
>
> - **Autenticação Experimental BFF:** sessões opacas no **Redis** com cookies `HttpOnly`, senhas em **Argon2id** com proteção contra *timing attack*, rotação de refresh tokens com detecção de reuso, **Google OAuth 2.0 PKCE + OIDC (`RS256` JWKS)**, **2FA TOTP (QR Code + 8 códigos backup cifrados em AES-256-GCM)**, **Passkeys WebAuthn (FIDO2)**, exportação/exclusão **LGPD** e persistência dos **10 slots da Pokédex** por conta no PostgreSQL.
> - **Redis (`ioredis`):** cache-aside da PokéAPI (`24h` + cópia de resiliência `:stale` por `7d`/`14d` em caso de falha do upstream), rate limiting distribuído com scripts **Lua** atômicos (`INCR` + `PEXPIRE`), consumo *one-time* `GETDEL` e travas de idempotência.
> - **Kafka / Redpanda + Outbox:** padrão **Transactional Outbox** com reivindicação atômica (`WITH claimed AS (... FOR UPDATE SKIP LOCKED) UPDATE ... RETURNING`), publicação em `3` tópicos (`pokeverse.world.events.v1`, `pokeverse.notifications.email.v1`, `pokeverse.dlq.v1`), e-mails OTP via Mailpit/Resend com payload cifrado em AES-256-GCM, consumidores idempotentes com rollback de trava no `catch` e ticker em tempo real via Socket.IO (`/ws/world`).

---

## Galeria Visual (Pokédex)

<p align="center">
  <img src="docs/assets/screenshots/01-pokedex-fechada-desktop.webp" alt="Pokédex 3D fechada (desktop)" width="48%">&nbsp;
  <img src="docs/assets/screenshots/03-pokedex-pikachu-desktop.webp" alt="Pokédex 3D aberta exibindo Pikachu (desktop)" width="48%">
</p>

<details>
  <summary>Ver mais capturas da Pokédex (Desktop, Mobile e Fase 0 original)</summary>
  <br>
  <p align="center">
    <img src="docs/assets/screenshots/02-pokedex-aberta-desktop.webp" alt="Pokédex 3D aberta em modo busca" width="48%">&nbsp;
    <img src="docs/assets/screenshots/04-museu-desktop.webp" alt="Atlas das Regiões na Pokédex" width="48%">
  </p>
  <p align="center">
    <img src="docs/assets/screenshots/07-pokedex-pikachu-mobile.webp" alt="Pokédex responsiva no mobile (375x812)" width="24%">&nbsp;
    <img src="docs/assets/screenshots/08-museu-mobile.webp" alt="Atlas das Regiões no mobile (375x812)" width="24%">&nbsp;
    <img src="docs/assets/screenshots/09-fase0-estatica-fechada.webp" alt="Fase 0 original fechada" width="24%">&nbsp;
    <img src="docs/assets/screenshots/10-fase0-estatica-aberta.webp" alt="Fase 0 original aberta" width="24%">
  </p>
</details>

---

## Arquitetura do Monorepo

```mermaid
flowchart LR
  Web["Angular 22 + Babylon.js 9<br/>(apps/web)"] -->|"REST / Cookies HttpOnly + WS"| API["NestJS 11 BFF Stateless<br/>(apps/api)"]
  API -->|"Validação Zod & Regras"| Shared["@pokeverse/shared<br/>(packages/shared)"]
  API -->|"ACID + Outbox + AuditLog"| PG[("PostgreSQL 16<br/>Prisma 6.19")]
  API -->|"Cache PokéAPI 24h/7d + Sessão + Lua"| Redis[("Redis 7")]
  API -->|"Atomic Lease Outbox"| Kafka[["Redpanda / Kafka<br/>(3 Tópicos + Mailpit)"]]
  API -->|"Fair Use + Circuit Breaker"| PokeAPI["PokéAPI v2 &<br/>Pokemon-3D-api"]
```

```text
pokedex-frontend/
├── apps/
│   ├── api/                        # Back-end NestJS 11 (Pokédex BFF + experimento Auth/Outbox/Kafka)
│   │   ├── prisma/                 # schema.prisma (8 modelos, 2 enums) + 8 migrations
│   │   ├── src/
│   │   │   ├── common/             # Guards (CSRF/Session/RBAC/Throttler), Filters, Logger JSON, AuditTrail
│   │   │   ├── config/             # Env schema fail-fast via Zod
│   │   │   ├── infra/              # PrismaService, RedisService (Lua/GETDEL), KafkaService, InfraProbesService
│   │   │   └── modules/            # auth, pokedex, events, notifications, health, system, world
│   │   └── test/                   # Suítes E2E HTTP edge & integração real (Testcontainers)
│   └── web/                        # Front-end Angular 22 (Standalone + Signals + Zoneless + Babylon.js 9)
│       ├── cloudflare/ & functions/# Proxy same-origin Cloudflare Pages Functions
│       ├── e2e/                    # Testes Playwright em navegador real
│       ├── public/                 # /assets/draco/ (WASM auto-hospedado), cenários WebP, _headers, _routes.json
│       └── src/
│           ├── app/features/       # title-screen, home-hub, pokedex-device, holocron, encyclopedia, regions-museum
│           ├── app/shared/         # HUD, diálogos Auth/2FA/LGPD, diretivas e helpers de tipos
│           └── styles/             # Tokens oklch (--pv-*), _pokedex-classic.scss e parciais styles/pokedex/
├── packages/shared/                # Contratos Zod, constantes, busca Damerau-Levenshtein, calc Gen V-IX
├── infra/docker/                   # docker-compose.yml (Postgres, Redis, Redpanda, Console, Mailpit) e api.Dockerfile
├── scripts/                        # Verificações CI/Sonar/UI Gate/Hooks (quality-gate.spec.mjs, ui-quality-gate.mjs)
├── docs/                           # Documentação técnica exclusiva da Pokédex & Guias de Estudos
├── AGENTS.md                       # Regras do workspace e precedência P0-CI / SonarQube
└── package.json                    # Scripts raiz dos workspaces npm
```

---

## Como Rodar Localmente

### Pré-requisitos

- **Node.js `>= 22`** e **npm `>= 10`**
- **Docker** (para PostgreSQL 16, Redis 7, Redpanda e Mailpit locais — opcional se quiser testar somente builds/testes unitários ou a Pokédex em fallback público)

### Passo a passo

```bash
# 1. Clonar e instalar dependências
npm install

# 2. Copiar variáveis de ambiente de exemplo
cp .env.example .env

# 3. Subir serviços locais (Postgres :5433, Redis :6379, Redpanda :19092/:8085, Mailpit :1025/:8025)
npm run infra:up

# 4. Gerar build do pacote shared + Prisma Client e aplicar migrações
npm run build:shared
npm run prisma:generate --workspace=pokeverse-api
npm run prisma:deploy --workspace=pokeverse-api

# 5. Iniciar API (:3000) e Angular (:4200 com proxy /api -> :3000)
npm run dev:api
npm run dev:web
```

---

## Scripts de Desenvolvimento, Testes e Qualidade

| Comando | O que executa |
| :--- | :--- |
| `npm run test` | Suite rápida em paralelo (`audit:secrets`, `audit:prisma`, `format:check`, `build:shared`, `typecheck`, `lint`, `audit:duplication`, `test:quality-gates` e todos os unitários `shared`/`api`/`web`) |
| `npm run verify:push` | Paridade local completa do CI antes do `git push` (inclui `test:e2e:api`, `build`, `audit:ui`, `test:e2e:web` em Playwright e `audit:docker`) |
| `npm run typecheck` | Verificação estrita TypeScript em `@pokeverse/shared`, `pokeverse-api` e `pokeverse-web` |
| `npm run lint` | ESLint 9 (`--max-warnings=0`, SonarJS, Prettier e limites de complexidade/profundidade) |
| `npm run audit:duplication` | Portão local de duplicação (`0%` CPD Type-1/Type-2) + paridade estática SonarCloud (`TS`, `HTML`, `SCSS`) |
| `npm run audit:sonar` | Verifica Quality Gate `OK`, `0` issues e `0` Security Hotspots no SonarCloud |
| `npm run test:e2e:api` | Testes E2E HTTP edge da API NestJS (Supertest) |
| `npm run test:e2e:web` | Jornadas visuais e funcionais reais no Chromium via Playwright |
| `npm run audit:ui` | Auditoria visual Chrome Headless (contraste WCAG AA, overflow, tipografia em `1440×900` e `375×812`) |
| `npm run build` | Build completo (`shared` -> `api` -> `web`) |

---

## Documentação Técnica (`docs/`)

Toda documentação remanescente neste repositório descreve **somente a Pokédex, seus experimentos de Auth/Redis/Kafka e os padrões de engenharia deste workspace**:

| Documento | Escopo |
| :--- | :--- |
| [Contracto de Qualidade (`ARCHITECTURE.md`)](docs/ARCHITECTURE.md) | Padrões de engenharia, SoC, repositórios isolados, concorrência e pirâmide de testes |
| [00 — Visão Geral & Lab](docs/00-visao-geral-e-roadmap.md) | Propósito de laboratório, o que existe na Pokédex e histórico de etapas |
| [00 — Fila Prioritária](docs/00-fila-prioritaria-melhorias.md) | Pendências exclusivas da Pokédex e histórico recente (`ENT-01..21`) |
| [01 — Monorepo & Padrões](docs/01-arquitetura-monorepo-e-padroes.md) | Estrutura em workspaces e contratos únicos em `@pokeverse/shared` |
| [02 — Angular, HUD & Estado](docs/02-frontend-angular-hud-e-estado.md) | Shell Zoneless, Signal Stores, rotas e ponte com Babylon.js 9 |
| [04 — NestJS, Auth & Segurança](docs/04-backend-nestjs-auth-e-seguranca.md) | Experimento IAM BFF (cookies `HttpOnly`, 2FA, Passkeys, OAuth PKCE) e Pokédex API |
| [05 — PostgreSQL & Prisma ORM](docs/05-banco-de-dados-postgresql-e-prisma.md) | Modelagem enxuta atual (`8` modelos, `2` enums, `8` migrations) |
| [06 — Redis & Kafka / Redpanda](docs/06-cache-redis-e-eventos-kafka.md) | Cache PokéAPI (`24h`/`7d`), scripts Lua atômicos, Outbox e os `3` tópicos ativos |
| [08 — Atlas das Regiões & Holocron 3D](docs/08-museu-lore-e-holocron-pokedex.md) | Projetor Babylon.js 9 + Web Audio e Atlas das 9 regiões na Enciclopédia |
| [10 — Docker, Logs & CI/CD](docs/10-infraestrutura-docker-ci-cd-e-deploy.md) | Compose enxuto, `api.Dockerfile` stateless e pipeline GitHub Actions |
| [11 — Performance & Hardware Gates](docs/11-performance-hardware-gates-e-mobile.md) | Perfis `ULTRA`/`BALANCED`/`LITE`, `FpsWatchdog` e orçamentos de bundle |
| [12 — Pokédex 2.0 & PokéAPI](docs/12-pokedex-2-0-pokeapi-e-controles.md) | Mapeamento de endpoints da PokéAPI sem novos botões físicos |
| [13 — Dossiê de Segurança](docs/13-dossie-de-seguranca-e-blindagem.md) | Blindagem BFF, CSRF, SSRF, CSP, `AuditLog` e SCA/SAST no CI |
| [14 — Status & Changelog Real](docs/14-status-e-changelog-implementacao.md) | Inventário vivo do código e registro das mudanças aplicadas |
| [15 — Pokédex Suprema & Calc Lab](docs/15-pokedex-suprema-51-endpoints-e-laboratorio-genetico.md) | Catálogo dos `51` endpoints e utilitários puros de simulação |
| [16 — Cookies, LGPD & Requisitos](docs/16-cookies-lgpd-e-requisitos.md) | Consentimento, exportação/exclusão LGPD e requisitos ativos |
| [17 — Plano SOLID & Engenharia](docs/17-plano-solid-clean-code-e-engenharia-big-tech.md) | Refatorações SOLID e prevenção de condições de corrida |
| [18 — Auditoria Técnica](docs/18-auditoria-e-plano-divida-tecnica-arquitetura.md) | Histórico de refatorações e catálogo de dívida técnica |
| [20 — Polimento Visual & Design System](docs/20-polimento-visual-e-design-system-frontend.md) | Tokens semânticos `--pv-*`, paleta dos 18 tipos e primitivos SCSS |
| [21 — Qualidade SonarQube & CI/CD](docs/21-qualidade-de-codigo-sonarqube-e-regras.md) | Precedência `P0-CI`, regras de paridade local e portão zero duplicação |
| [Capítulo 00](docs/capitulo-00-como-tudo-comecou.md) & [Capítulo 01](docs/capitulo-01-guia-de-estudos-pokedex.md) | Guias de estudo da origem estática até a arquitetura Full-Stack atual |

> Documentos antigos exclusivos de jogo (Phaser, Arcade WASM, Battle Frontier, Devkit/MCP), MinIO/S3, observabilidade pesada e growth/marketing foram arquivados no repositório **`covenant`**.

---

## Créditos, Fontes de Dados & Aviso Legal

- **Dados enciclopédicos e sprites:** consumidos em tempo real com cache e política de uso justo da **[PokéAPI v2](https://pokeapi.co/)** (`BSD-3-Clause`, criada por Paul Hallett e mantida pela comunidade), **[PokeAPI/sprites](https://github.com/PokeAPI/sprites)** e **[PokeAPI/cries](https://github.com/PokeAPI/cries)**.
- **Modelos 3D `.glb` (Holocron):** carregados sob demanda da comunidade **[Pokemon-3D-api](https://github.com/Sudhanshu-Ambastha/Pokemon-3D-api)** com decodificação DRACO auto-hospedada em `/assets/draco/`.
- **Uso educacional e não comercial:** projeto exclusivamente experimental/educacional sem fins lucrativos. **Pokémon** e todas as marcas e personagens relacionados pertencem à **Nintendo**, **Creatures Inc.**, **Game Freak Inc.** e **The Pokémon Company International**, sem qualquer afiliação ou endosso oficial.
