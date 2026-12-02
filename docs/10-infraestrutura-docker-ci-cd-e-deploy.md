# 10 — Infraestrutura Docker, Execução Local, Logs e CI/CD

## 1. Execução Local, Scripts do Monorepo e Docker Compose (`infra/docker/docker-compose.yml`)

> **Acesso em Produção:** o projeto já está publicado e operando em **`https://pokeverse.pages.dev/`**. Use os passos abaixo apenas quando precisar rodar o monorepo localmente para depuração, desenvolvimento ou validação de suítes locais.

### 1.1. Pré-requisitos

- **Node.js `>= 22`** e **npm `>= 10`**
- **Docker** (para PostgreSQL 16, Redis 7, Redpanda e Mailpit locais — opcional se quiser executar somente builds/testes unitários ou testar apenas o front-end `apps/web` em fallback direto contra a PokéAPI)
- **Chrome, Chromium ou Edge** (apenas para `npm run audit:ui` / `npm run test:e2e:web`)

### 1.2. Passo a Passo Local

**Modo completo (Front-end Angular + API NestJS + Banco, Cache e Mensageria):**

1. Instale as dependências: `npm install`
2. Copie `.env.example` para `.env` na raiz do repositório (arquivo ignorado pelo Git — **nunca versione senhas reais** nem deixe segredos hardcoded no YAML):
   `cp .env.example .env`
3. Suba a infraestrutura essencial de desenvolvimento (`postgres`, `redis`, `redpanda`, `redpanda-console`, `mailpit`) com `healthcheck` em um único comando:

```bash
npm run infra:up
```

4. Gere o pacote compartilhado, o Prisma Client e aplique as migrations:

```bash
npm run build:shared
npm run prisma:generate --workspace=pokeverse-api
npm run prisma:deploy --workspace=pokeverse-api
```

5. Inicie a API (`:3000`) e o Angular (`:4200` com proxy automático `/api`, `/health` e `/socket.io`):

```bash
npm run dev:api
npm run dev:web
```

**Modo rápido (somente front-end sem Docker/API):** rode `npm install && npm run build:shared && npm run dev:web` e abra `http://localhost:4200` (a Pokédex opera em fallback direto contra a PokéAPI).

### 1.3. Serviços, Portas e Variáveis de Ambiente

| Serviço local | Porta | Observação |
| :--- | :---: | :--- |
| **Web (Angular)** | `4200` | Proxy automático para `/api`, `/health` e `/socket.io` |
| **API (NestJS)** | `3000` | Prefixo `/api/v1` (exceto `/health/*`) |
| **PostgreSQL 16 (`postgres:16-alpine`)** | `5433` | Container `pokeverse-postgres` (evita colidir com Postgres local) |
| **Redis 7 (`redis:7-alpine`)** | `6379` | Container `pokeverse-redis` com `--appendonly yes` |
| **Redpanda / Console** | `19092` / `8085` | Broker Kafka local e Redpanda Console web |
| **Mailpit (`axllent/mailpit:v1.22`)** | `1025` / `8025` | SMTP local e interface Web para inspecionar OTPs do experimento IAM |
| **API em Container (`--profile app`)** | `3000` | Serviço opcional `api` usando `infra/docker/api.Dockerfile` |

Todas as variáveis de ambiente estão documentadas em [`.env.example`](../.env.example) e validadas *fail-fast* na inicialização da API em [`env.schema.ts`](../apps/api/src/config/env.schema.ts) (`NODE_ENV`, `API_PORT`, `CORS_ORIGINS`, `COOKIE_*`, `APP_ENCRYPTION_KEY`, `DATABASE_URL`, `DATABASE_URL_UNPOOLED`, `REDIS_URL`, `KAFKA_*`, `MAIL_*`/`SMTP_*`/`RESEND_API_KEY`, `GOOGLE_*`, `WEBAUTHN_*`).

> Serviços pesados removidos na simplificação deste laboratório: MinIO/S3 (`pgsty/silo`) e stack local de observabilidade (`OTel Collector`, `Prometheus`, `Loki`, `Promtail`, `Tempo`, `Grafana`, `Datadog`).

### 1.4. Scripts do Monorepo (`package.json`)

| Comando | O que executa |
| :--- | :--- |
| `npm run dev:api` / `npm run dev:web` | Inicia API NestJS (`:3000`) e Angular (`:4200`) em modo desenvolvimento |
| `npm run build` | Build completo dos workspaces (`build:shared`, `build:api`, `build:web`) |
| `npm run typecheck` | Verificação estrita `tsc --noEmit` em `@pokeverse/shared`, `pokeverse-api` e `pokeverse-web` |
| `npm run lint` | ESLint 9 (`--max-warnings=0`, SonarJS, Prettier e limites de complexidade/profundidade) |
| `npm run format:check` | Verifica formatação Prettier em `shared`, `api` e `web` |
| `npm run audit:secrets` | Varredura local estilo Gitleaks sobre arquivos rastreados/não ignorados (`.gitleaks.toml`) |
| `npm run audit:prisma` | Valida `schema.prisma` (`DATABASE_URL_UNPOOLED`), ordem das migrations e `prisma validate` |
| `npm run audit:deps` | Audita dependências de produção contra vulnerabilidades `high`/`critical` (`npm audit --omit=dev`) |
| `npm run audit:duplication` | Detector CPD Type-1 (`jscpd` 0%) + Type-2 (`sonar-cpd-parity.mjs`) + paridade estática SonarCloud |
| `npm run audit:sonar:local` | Executa `lint` + `audit:duplication` localmente |
| `npm run audit:sonar` | Consulta a API do SonarCloud e reprova qualquer issue, hotspot ou duplicação |
| `npm run audit:docker` | Simula contexto e hardening do `api.Dockerfile` (e roda `docker build` se o daemon estiver ativo) |
| `npm run audit:ui` | Auditoria visual Chrome Headless (contraste WCAG AA, overflow, tipografia em `1440×900` e `375×812`) |
| `npm run test:quality-gates` | Suíte de regressão (`scripts/quality-gate.spec.mjs`: Sonar, CPD, Gitleaks, Docker, Prisma, CI/Deploy) |
| `npm run test:unit` | Vitest (`shared`, `web`) + Jest (`api` unitários) |
| `npm run test` | Runner paralelo (`--mode=test`): portões estáticos + `test:quality-gates` + `test:unit` |
| `npm run test:e2e:api` / `test:e2e:web` | Suítes E2E HTTP edge (Supertest) e jornadas reais no navegador (Playwright) |
| `npm run test:integration --workspace=pokeverse-api` | Integração real sem mocks contra Postgres, Redis e Kafka (ou `test:integration:tc` via Testcontainers) |
| `npm run verify:commit` / `npm run verify:push` | Hooks pré-commit rápido (`.githooks/pre-commit`) e paridade total do CI pré-push (`.githooks/pre-push`) |
| `npm run infra:up` / `npm run infra:down` | Sobe e derruba a infraestrutura Docker local (`docker-compose.yml`) |

```yaml
services:
  postgres:
    image: postgres:16-alpine
    container_name: pokeverse-postgres
    restart: unless-stopped
    environment:
      POSTGRES_USER: ${POSTGRES_USER:?Defina POSTGRES_USER no .env}
      POSTGRES_PASSWORD: ${POSTGRES_PASSWORD:?Defina POSTGRES_PASSWORD no .env}
      POSTGRES_DB: ${POSTGRES_DB:?Defina POSTGRES_DB no .env}
    ports:
      - "${POSTGRES_PORT:-5433}:5432"
    volumes:
      - pg_data:/var/lib/postgresql/data
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U \"$${POSTGRES_USER}\" -d \"$${POSTGRES_DB}\""]
      interval: 5s
      timeout: 5s
      retries: 10
      start_period: 10s

  redis:
    image: redis:7-alpine
    container_name: pokeverse-redis
    restart: unless-stopped
    command: ["redis-server", "--appendonly", "yes"]
    ports:
      - "${REDIS_PORT:-6379}:6379"
    volumes:
      - redis_data:/data
    healthcheck:
      test: ["CMD", "redis-cli", "ping"]
      interval: 5s
      timeout: 3s
      retries: 10
      start_period: 5s

  redpanda:
    image: redpandadata/redpanda:v24.2.4
    container_name: pokeverse-redpanda
    restart: unless-stopped
    command:
      - redpanda
      - start
      - --kafka-addr internal://0.0.0.0:9092,external://0.0.0.0:19092
      - --advertise-kafka-addr internal://redpanda:9092,external://localhost:${REDPANDA_KAFKA_PORT:-19092}
      - --pandaproxy-addr internal://0.0.0.0:8082,external://0.0.0.0:18082
      - --advertise-pandaproxy-addr internal://redpanda:8082,external://localhost:${REDPANDA_PROXY_PORT:-18082}
      - --smp 1
      - --memory 1G
      - --mode dev-container
    ports:
      - "${REDPANDA_KAFKA_PORT:-19092}:19092"
      - "${REDPANDA_PROXY_PORT:-18082}:18082"
    volumes:
      - redpanda_data:/var/lib/redpanda/data
    healthcheck:
      test: ["CMD-SHELL", "rpk cluster health | grep -E 'Healthy:.+true'"]
      interval: 10s
      timeout: 5s
      retries: 10
      start_period: 15s

  redpanda-console:
    image: redpandadata/console:v2.7.2
    container_name: pokeverse-redpanda-console
    restart: unless-stopped
    depends_on:
      redpanda:
        condition: service_healthy
    environment:
      KAFKA_BROKERS: redpanda:9092
    ports:
      - "${REDPANDA_CONSOLE_PORT:-8085}:8080"

  mailpit:
    image: axllent/mailpit:v1.22
    container_name: pokeverse-mailpit
    restart: unless-stopped
    environment:
      MP_MAX_MESSAGES: 500
      MP_SMTP_AUTH_ACCEPT_ANY: 1
      MP_SMTP_AUTH_ALLOW_INSECURE: 1
    ports:
      - "${MAILPIT_SMTP_PORT:-1025}:1025"
      - "${MAILPIT_UI_PORT:-8025}:8025"
    healthcheck:
      test: ["CMD", "/mailpit", "readyz"]
      interval: 5s
      timeout: 3s
      retries: 10
      start_period: 5s

volumes:
  pg_data:
  redis_data:
  redpanda_data:
```

---

## 2. Padrão de Containers em Produção (Dockerfiles)

Todos os serviços empacotados em container (`apps/api`, Workers, Web SSR/Nginx) seguem rigorosamente:

1. **Multi-Stage Build:** etapa `builder` instala dependências e compila TypeScript; etapa `runner` copia apenas o artefato compilado e dependências de produção sobre `node:22-slim`, **removendo explicitamente os pacotes globais `npm` e `corepack` (`/usr/local/lib/node_modules/{npm,corepack}` e binários em `/usr/local/bin`)** para reduzir superfície de ataque e impedir falhas do scanner Trivy causadas por CVEs transitivas no `npm` da imagem base (como `CVE-2026-137199` em `cross-spawn@7.0.6`).
2. **Execução sem privilégios de `root`:** usuário e grupo dedicados (`USER node` / `appuser`) com permissões mínimas de escrita.
3. **`HEALTHCHECK` nativo no Dockerfile** apontando para `/health/live`.
4. **12-Factor App:** configuração integral via variáveis de ambiente (`.env` fora do repositório) e processos *stateless*.
5. **Graceful Shutdown:** tratamento de sinais `SIGTERM` e `SIGINT` para drenar conexões HTTP/WebSocket, concluir mensagens em voo no Kafka com *commit* limpo de offsets e encerrar conexões Prisma/Redis.

---

## 3. Logs Estruturados, Rastreio W3C e Probes de Saúde

### 3.1. Logs Estruturados em JSON & Trace Context

Proibido `console.log("erro no usuario " + id)` em texto solto. A API emite JSON estruturado via `StructuredLoggerService` (`process.stdout.write`) com campos padronizados (`timestamp`, `level`, `service_name`, `trace_id`, `span_id`, `error_code`, `message`) e redação automática de senhas, tokens, cookies e PII. O `CorrelationMiddleware` propaga `x-correlation-id` e cabeçalho W3C `traceparent` entre requisições HTTP, eventos em `OutboxEvent`, mensagens Kafka e `/ws/world`.

### 3.2. Separação Rigorosa de Health Checks

- `GET /health/live`: responde `200` enquanto o event loop do Node/NestJS estiver responsivo.
- `GET /health/ready`: valida ativamente conectividade com **PostgreSQL**, **Redis** e **Kafka/Redpanda** via `InfraProbesService` (sem dependência S3).

### 3.3. Governança Operacional, Segurança HTTP e CI/CD DevSecOps

Conforme o catálogo em [doc 13 §9](13-dossie-de-seguranca-e-blindagem.md) e [doc 16](16-cookies-lgpd-e-requisitos.md):

- **Borda CORS/CSP & Anti-SSRF:** `CORS_ORIGINS` explícito sem `*`, CSP estrita em `_headers`/`helmet()` e bloqueio pós-DNS contra IPs internos/metadados (`assertSafeOutboundUrl`).
- **Logs Restritos & Trilha Imutável (`AuditLog`):** consoles restritos por rede/autenticação, redação sem PII e armazenamento *append-only* imutável no PostgreSQL via trigger `prevent_audit_log_mutation()` (`AuditTrailService`).
- **SCA/SBOM, SAST & Sonar Gate:** `ci.yml` executa `npm audit --omit=dev --audit-level=high`, Trivy + SBOM CycloneDX, Gitleaks, CodeQL, ESLint/SonarJS, `audit:duplication` / `audit:sonar:local`, job bloqueante `sonarqube` (`0` issues/`0` hotspots/`0` duplicação) e Edge/Integration E2E ([doc 21](21-qualidade-de-codigo-sonarqube-e-regras.md)).

---

## 4. Topologia Cloud 100% Gratuita (Free Tiers + Benefícios de Estudante) e CI/CD

Para publicar a plataforma Full-Stack completa sem custo mensal fixo, a arquitetura combina **Free Tiers permanentes** (sem expiração de 30 dias) com **créditos do GitHub Student Developer Pack / e-mail acadêmico**:

```mermaid
flowchart LR
  User["Navegador Desktop & Mobile (Angular + Babylon.js 9)"] -->|"HTTPS / CDN Ilimitada"| CF["Cloudflare Pages / Vercel Hobby (apps/web)"]
  User -->|"HTTPS REST + WSS"| APIHost["Azure for Students / Heroku Student / OCI ARM / Render (apps/api + Workers)"]
  APIHost --> Neon[("Neon Serverless Postgres (Free Permanente)")]
  APIHost --> Upstash[("Upstash Redis (Free Permanente)")]
  APIHost --> Aiven[["Aiven Apache Kafka Free (3 Tópicos / Sem Cartão)"]]
```

### Matriz de Hospedagem Custo Zero

| Camada | Provedor Gratuito Recomendado | Benefício / Limite Atual | Notas de Arquitetura |
| :--- | :--- | :--- | :--- |
| **Front-end Angular + WebGL2** | **Cloudflare Pages** (ou **Vercel Hobby**) | Gratuito permanente; banda estática ilimitada no Cloudflare Pages | Proxy *same-origin* `/api/*` via Cloudflare Pages Functions |
| **PostgreSQL** | **Neon** (ou **Supabase**) | Free Tier permanente sem cartão | Evitar Postgres gratuito do Render porque expira após 30 dias |
| **Redis** | **Upstash Redis** | Free Tier serverless permanente sem cartão | Ideal para cache da PokéAPI, sessões BFF e scripts Lua |
| **Apache Kafka** | **Aiven for Apache Kafka Free** | Até `5` tópicos sem cartão (`3` em uso neste laboratório) | Tópicos `world.events`, `notifications.email` e `dlq` (ver [doc 06](06-cache-redis-e-eventos-kafka.md)) |
| **Back-end NestJS + Workers** | **Azure for Students** / **Heroku Student Pack** / **Oracle Always Free** / **Render Free** | Azure: `$100` por 12m sem cartão; Heroku Student: `$13/mês` por 24m; Oracle: VM ARM Always Free; Render: 750h/mês com *spin-down* 15m | Azure/Heroku Student mantêm WebSockets ativos 24/7 sem hibernação; DigitalOcean/Fly/Koyeb não possuem mais free tier equivalente |
| **Domínio Customizado** | **Namecheap / Name.com** (GitHub Student Pack) | `1` ano gratuito (`.me` ou `.tech`) | HTTPS automático via Cloudflare DNS |

### Pipeline CI/CD & Performance Release Gates (GitHub Actions)

- **Trigger em Pull Requests e pushes para `main` (portões obrigatórios de bloqueio descritos aqui e em [doc 11](11-performance-hardware-gates-e-mobile.md)):**
  1. `gitleaks` (secret scanning pré-`npm ci`) + `npm audit --omit=dev --audit-level=high` (`0` vulnerabilidades);
  2. `typecheck` compartilhado (`packages/shared`, `apps/api`, `apps/web`), `lint` (`--max-warnings=0`, `eslint-plugin-sonarjs`, `no-await-in-loop`, `complexity <= 15`, `max-depth <= 3`, `max-params <= 7`, `max-lines`, `max-lines-per-function`, `prefer-includes`, `prefer-optional-chain` e `prefer-readonly` nos *type-checked*) + `format:check`;
  3. **Gate Local de Zero Duplicação, Paridade SonarCloud & CI/CD Completo (`npm run audit:duplication`, `npm run verify:commit`):** além do detector CPD (`jscpd` via [`scripts/sonar-quality-gate.mjs`](../scripts/sonar-quality-gate.mjs)) e do motor [`scripts/sonar-parity-rules.mjs`](../scripts/sonar-parity-rules.mjs) (`S6582`, `S7747`, `S7758`, `S7763`, `S7765`, `S7766`, `S7727`, `S7649`, `S7780`, `S7781`, `Web:S6819`, `Web:S1082`, `Web:S6825`, `Web:S6843`, `Web:S6853`, `Web:S7927`, `css:S4656`, `css:S4666`, `css:S9440` e anti-supressão), [`scripts/ci-parity-checks.mjs`](../scripts/ci-parity-checks.mjs) e [`scripts/verify-docker-build.mjs`](../scripts/verify-docker-build.mjs) validam localmente detecção de segredos (`audit:secrets`), `prisma validate` (`audit:prisma`), contexto e lifecycle hooks do `api.Dockerfile` (`audit:docker`), e invariantes de `deploy.yml`/`_headers`/`_routes.json`, cobertos pelas **Suites 1–8** (`10` testes) de [`scripts/quality-gate.spec.mjs`](../scripts/quality-gate.spec.mjs).
  4. Testes unitários/caos, E2E HTTP edge, `build` (orçamentos de bundle), `npm run audit:ui`, suíte **Playwright E2E Web**, `docker build` + **Trivy** (`CRITICAL`) + **SBOM CycloneDX**, além dos jobs paralelos `sast` (**CodeQL**) e `integration-e2e` (PostgreSQL 16, Redis 7 e Apache Kafka reais);
  5. **Gate Bloqueante SonarQube Cloud (job `sonarqube` em `ci.yml`, `needs: [verify]`):** aguarda a análise do SonarQube Cloud referente ao commit/PR (`--wait --sha`) — ou executa `SonarSource/sonarqube-scan-action` quando `vars.SONAR_CI_SCAN == 'true'` e `secrets.SONAR_TOKEN` estiverem configurados — e **reprova automaticamente o pipeline** se qualquer uma das condições ocorrer:
     - `Quality Gate !== 'OK'`;
     - **Qualquer issue em aberto (`resolved=false` > `0`)**, independentemente de tipo (`BUG`, `VULNERABILITY`, `CODE_SMELL`) ou severidade (inclusive `MINOR` e `INFO`);
     - **Qualquer Security Hotspot pendente (`TO_REVIEW` > `0`)**;
     - **Qualquer duplicação de código (`duplicated_lines > 0`, `duplicated_blocks > 0`, `new_duplicated_lines > 0` ou `new_duplicated_blocks > 0`)**.
  6. *(Fases seguintes / Release Gates futuros em [doc 11](11-performance-hardware-gates-e-mobile.md)):* **Lighthouse CI (perfil mobile lento)** + teste de carga **`k6`** e DAST automatizado (OWASP ZAP/Nuclei).
- **Obrigação Pré-Commit / Pré-Push (Git Hooks & Agentes — Precedência Absoluta `P0-CI`):**
  - Os hooks versionados em [`.githooks/pre-commit`](../.githooks/pre-commit) e [`.githooks/pre-push`](../.githooks/pre-push) (ativados por `npm install` via `prepare` guarda-existência -> [`scripts/setup-git-hooks.mjs`](../scripts/setup-git-hooks.mjs), evitando falhas em builds Docker sem `scripts/`) disparam `npm run verify:commit` ([`scripts/verify-commit-fast.mjs`](../scripts/verify-commit-fast.mjs): checagem rápida em ~1–3s com `audit:secrets`, paridade Sonar/Prettier nos arquivos *staged* e `audit:prisma` condicional) e `npm run verify:push` ([`scripts/run-verify-suite.mjs`](../scripts/run-verify-suite.mjs) `--mode=push`: execução paralela por ondas com cache por *tree SHA* limpo — executando `build:shared` na **Onda 1**, seguido por `audit:secrets`, `audit:prisma`, `format:check`, `audit:deps`, `typecheck:*`, `lint:*` nos 3 workspaces, `audit:duplication`, `test:quality-gates`, `test:unit:*`, `test:e2e:api`, `build:api`, `build:web`, `audit:ui`, `test:e2e:web` e `audit:docker`). As verificações pesadas de lint/typecheck/CPD permanecem concentradas em `npm test` (`--mode=test`) e no `pre-push` paralelo. Conforme [`AGENTS.md §0`](../AGENTS.md#0-prioridade-máxima-absoluta-regras-de-cicd--portão-sonarqube-sempre-à-frente-do-resto) e [doc 21](21-qualidade-de-codigo-sonarqube-e-regras.md), agentes também aplicam a skill preventiva `sonarqube-clean-code` e validam `npm run verify:push` + `npm run audit:sonar` ([`scripts/sonar-quality-gate.mjs`](../scripts/sonar-quality-gate.mjs) `--mode=remote`) para cumprir a regra **"Nunca Falhar Duas Vezes"**.
- **Trigger em Merge na `main` (`deploy.yml`):**
  - Executa migrations seguras do Prisma (`prisma migrate deploy` via `DATABASE_URL_UNPOOLED`), atualiza o container da API no Azure Container Apps, valida `/health/live`, compila o front-end Angular, roda `npm run audit:ui` e publica no Cloudflare Pages.

---

## 5. Estado Atual & Checklist da Migração Oficial (GitHub Pages -> Produção)

- **Infra local implementada:** `infra/docker/docker-compose.yml` com PostgreSQL 16 (`5433`), Redis 7 (`6379`), Redpanda (`19092`), Redpanda Console (`8085`) e **Mailpit (`axllent/mailpit:v1.22` nas portas `1025/8025`)** com adaptador `MailService` pronto para **Resend / SMTP**, além de `CorrelationMiddleware` (`x-correlation-id` + `traceparent`), `StructuredLoggerService`, `/health/live`, `/health/ready` e `.sonarcloud.properties` configurado na raiz.
- **Ponto Crítico para o Deploy de Sessão BFF (`HttpOnly` Cookies):**
  - Como a autenticação usa cookies `HttpOnly` (`__Host-pokeverse_session`, `SameSite=Lax`) e `CsrfOriginGuard`, hospedar Front-end (`*.pages.dev` / `*.vercel.app`) e Back-end (`*.onrender.com` / `*.azurecontainerapps.io`) em domínios distintos faz o navegador tratar as chamadas como *cross-site* e bloquear o cookie se não houver topologia compatível.
  - **Soluções arquiteturais previstas antes do go-live:**
    1. **Domínio compartilhado (Recomendado):** apontar `app.<dominio>` (Cloudflare Pages / Vercel) e `api.<dominio>` (Host API) ou fazer proxy reverso **`/api/*` e `/ws/*` no mesmo host do front-end** (Cloudflare Pages Functions / Worker ou Vercel Rewrites) — preservando `__Host-*` e `SameSite=Lax` intactos.
    2. **Subdomínios gratuitos sem domínio próprio:** configurar explicitamente `SameSite=None; Secure` (sem prefixo `__Host-` quando cross-site) combinado com allowlist estrita em `CORS_ORIGINS` e validação de `Origin` no `CsrfOriginGuard`.
- **Artefatos de Deploy Já Implementados no Repositório (Item 1 / Fase 3 Base):**
  1. **Container de Produção da API ([api.Dockerfile](../infra/docker/api.Dockerfile) + [.dockerignore](../.dockerignore)):** build multi-stage (`node:22-slim`), copiando os manifestos `package.json` dos **3 workspaces** (`packages/shared`, `apps/api`, `apps/web`) para resolução íntegra de `npm ci --include-workspace-root`, compilando `@pokeverse/shared` no stage `builder`, com usuário sem privilégios `USER node`, remoção dos binários/módulos globais `npm` e `corepack` no estágio `runner` (validada por `audit:docker` e `test:quality-gates`), `.prisma/client` gerado no stage `prod-deps` e copiado para o runtime **sem CLI `/opt/prisma` nem migrations embutidas**, `HEALTHCHECK` nativo e boot stateless (`CMD ["node", "apps/api/dist/main.js"]`) sem risco de corrida DDL entre réplicas.
  2. **Suporte Cloud Gerenciado no Back-end:** `env.schema.ts`, `RedisService`, `KafkaService`, `InfraProbesService`, `app.setup.ts`, `schema.prisma` (`directUrl = env("DATABASE_URL_UNPOOLED")`), [`neon.ts`](../neon.ts) e `SessionService` preparados para **Neon** (`DATABASE_URL` `-pooler` + `DATABASE_URL_UNPOOLED` direta + timeout `4000ms` para *scale-to-zero*), **Upstash** (`rediss://` TLS + guard contra quedas transitórias), **Aiven Kafka** (`KAFKA_SSL`, `KAFKA_SSL_CA_PEM`, `KAFKA_SSL_CERT_PEM`, `KAFKA_SSL_KEY_PEM`, `KAFKA_SASL_*`), **`TRUST_PROXY=1`** atrás do proxy Azure/Cloudflare e cookies flexíveis (`COOKIE_SAMESITE`, `COOKIE_DOMAIN`).
  3. **Proxy Same-Origin & Headers no Cloudflare Pages:** [api-proxy.ts](../apps/web/cloudflare/api-proxy.ts) (com timeout `15s` e `502` JSON seguro), rotas em `apps/web/functions/{api,health,socket.io}/[[path]].ts`, [apps/web/public/_routes.json](../apps/web/public/_routes.json) e [apps/web/public/_headers](../apps/web/public/_headers) (`Strict-Transport-Security` + `connect-src 'self' blob: https://pokeapi.co https://raw.githubusercontent.com` sem `ws: wss:` wildcard) — garantindo cookies `__Host-*` e WebSocket no mesmo host (`*.pages.dev` hoje ou domínio customizado).
  4. **Pipelines GitHub Actions:**
     - [ci.yml](../.github/workflows/ci.yml): job `verify` (**Gitleaks** pré-`npm ci` com [`.gitleaks.toml`](../.gitleaks.toml), `npm audit --omit=dev --audit-level=high` com `0` vulnerabilidades via `overrides` + `@prisma/config` na raiz, `typecheck`, `lint` com `eslint-plugin-sonarjs`, `no-await-in-loop`, `max-params`, `prefer-optional-chain` e `prefer-readonly`, `format:check`, **`audit:duplication`** com `jscpd` a `0%` e paridade estática SonarCloud via [`scripts/sonar-quality-gate.mjs`](../scripts/sonar-quality-gate.mjs), unitários/caos, E2E HTTP edge ([app.e2e-spec.ts](../apps/api/test/app.e2e-spec.ts) e [oauth-cache-storage.e2e-spec.ts](../apps/api/test/oauth-cache-storage.e2e-spec.ts)), `build`, `audit:ui`, **Playwright E2E Web** (`npm run test:e2e:web` em [pokeverse-journey.e2e.ts](../apps/web/e2e/pokeverse-journey.e2e.ts)), `docker build` + **Trivy** via `aquasecurity/trivy-action` pinado por commit SHA de `v0.36.0` + SBOM CycloneDX), job **`sonarqube`** (`needs: [verify]`, validando `Quality Gate OK`, **`0` issues de qualquer severidade**, **`0` Security Hotspots `TO_REVIEW`** e **`0` linhas/blocos duplicados** via [`scripts/sonar-quality-gate.mjs`](../scripts/sonar-quality-gate.mjs) e opcionalmente `SonarSource/sonarqube-scan-action` quando `SONAR_CI_SCAN=true`, conforme [doc 21](21-qualidade-de-codigo-sonarqube-e-regras.md)), job `sast` (**CodeQL**) e job `integration-e2e` com `services:` reais (`postgres:16-alpine`, `redis:7-alpine`, `apache/kafka:3.9.2`), aplicando `prisma migrate deploy` e executando [app.integration-spec.ts](../apps/api/test/app.integration-spec.ts) (também executável localmente via `npm run test:integration:tc --workspace=pokeverse-api` com **Testcontainers** subindo Postgres, Redis e Redpanda). Governança complementada por [`.github/CODEOWNERS`](../.github/CODEOWNERS) e [`.github/pull_request_template.md`](../.github/pull_request_template.md).
     - [deploy.yml](../.github/workflows/deploy.yml): build/push ACR, detecção prévia do secret `DATABASE_URL_UNPOOLED` via step `db-secret` (sem acessar `secrets.*` diretamente em `if:`) e **step pré-deploy único de `prisma migrate deploy`**, atualização do Azure Container App e deploy no Cloudflare Pages (`ENABLE_CLOUD_DEPLOY=true` ou *dispatch* manual).
- **Provisionamento Externo (Checklist Executado em Produção):**
  - [x] **Neon (Lakebase Postgres 18 — `aws-sa-east-1`):** projeto `pokeverse` (`weathered-tooth-28070740`), branch `production`, `neon.ts` na raiz, migrations aplicadas e smoke E2E aprovado.
  - [x] **Upstash (Redis `rediss://` — `sa-east-1`):** banco gratuito `pokeverse-redis` (`saved-ewe-133250.upstash.io:6379`) validado em TLS com `PING`, `SET NX EX`, script Lua de throttling e `X-Cache=HIT` em produção.
  - [x] **Aiven for Apache Kafka Free (`aws-sa-east-1`):** cluster `pokeverse-kafka` (`free-0`) conectado em mTLS (`ca.pem`, `service.cert`, `service.key`), com os `3` tópicos ativos (`pokeverse.world.events.v1`, `pokeverse.notifications.email.v1`, `pokeverse.dlq.v1`, `replication=2`, `partitions=2`).
  - [x] **Resend (`MAIL_TRANSPORT=resend`):** API key de envio configurada (`onboarding@resend.dev` validada inicialmente; quando o domínio `digooow.<ext>` for conectado, verificar domínio remetente no Resend/Cloudflare DNS para liberar envio a qualquer destinatário).
  - [x] **Azure for Students (`brazilsouth`):** Resource Group `rg-pokeverse-prod`, ACR `acrpokeverseprod.azurecr.io`, Container Apps Env `cae-pokeverse-prod` e App `pokeverse-api` (`0.25 vCPU`, `0.5 Gi`, `min/max=1`) online em `https://pokeverse-api.gentlebeach-3a27c858.brazilsouth.azurecontainerapps.io` com segredos criptografados.
  - [x] **Cloudflare Pages + GitHub Secrets/Variables:** projeto `pokeverse` publicado em `https://pokeverse.pages.dev` com `API_ORIGIN` configurado e todas as variáveis/segredos (`AZURE_CREDENTIALS`, `CLOUDFLARE_API_TOKEN`, `CLOUDFLARE_ACCOUNT_ID`, `AZURE_ACR_NAME`, `AZURE_CONTAINER_APP_NAME`, `AZURE_RESOURCE_GROUP`, `AZURE_API_FQDN`, `CF_PAGES_PROJECT`, `ENABLE_CLOUD_DEPLOY=true`) gravados no GitHub.
  - [ ] **Pendência opcional de domínio customizado (Student Pack):** registrar `digooow.<ext>`, vincular `pokedex.digooow.<ext>` no Cloudflare Pages/DNS, verificar domínio remetente no Resend e atualizar `CORS_ORIGINS`, `WEBAUTHN_RP_ID`, `WEBAUTHN_ORIGIN` e `GOOGLE_REDIRECT_URI` na Azure.
  - Hardening entregue na **Onda 4 (Código + CI/CD)**: RBAC granular (`@Roles`/`@Scopes` + `RbacGuard` *deny-by-default*), `TrainerThrottlerGuard`, `assertSafeOutboundUrl`, `AuditLog` append-only no PostgreSQL + `AuditTrailService`, redação DLP ampliada, SBOM CycloneDX e SAST CodeQL em `ci.yml`. Permanece pendente em Cloud/Ops e Fases futuras (`Ondas 2–5`): `WsAuthGuard`/WASM, WAF/DDoS Cloudflare na origem, cofre centralizado/KMS, DAST automatizado, proteção EDoS de faturamento, revisão de terceiros, alertas/playbooks IRP e Gate Pré-IA ([13 — Dossiê de Segurança e Blindagem](13-dossie-de-seguranca-e-blindagem.md) e [16 — Requisitos (`REQ-SEC-01..35`)](16-cookies-lgpd-e-requisitos.md)).
