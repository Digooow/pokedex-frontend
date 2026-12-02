<!-- markdownlint-disable MD033 MD041 -->
<p align="center">
  <img src="docs/assets/banner.svg" alt="PokéVerse OS — Pokédex 3D interativa e plataforma full-stack" width="100%">
</p>

<p align="center">
  <a href="https://pokeverse.pages.dev/"><strong>Abrir a plataforma ao vivo</strong></a>
  &nbsp;·&nbsp;
  <a href="docs/capitulo-00-como-tudo-comecou.md">Capítulo 00: como tudo começou</a>
  &nbsp;·&nbsp;
  <a href="#galeria">Galeria</a>
  &nbsp;·&nbsp;
  <a href="#arquitetura">Arquitetura</a>
  &nbsp;·&nbsp;
  <a href="docs/ARCHITECTURE.md">Contrato de Qualidade</a>
  &nbsp;·&nbsp;
  <a href="#documentação-técnica-docs">Documentação</a>
</p>

<p align="center">
  <img alt="Angular 22" src="https://img.shields.io/badge/Angular-22_Zoneless-DD0031?logo=angular&logoColor=white">
  <img alt="Babylon.js 9" src="https://img.shields.io/badge/Babylon.js-9_3D-BB464B">
  <img alt="NestJS 11" src="https://img.shields.io/badge/NestJS-11-E0234E?logo=nestjs&logoColor=white">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-6.0_strict-3178C6?logo=typescript&logoColor=white">
  <img alt="Prisma" src="https://img.shields.io/badge/Prisma-6.19-2D3748?logo=prisma&logoColor=white">
  <img alt="PostgreSQL" src="https://img.shields.io/badge/PostgreSQL-Neon-4169E1?logo=postgresql&logoColor=white">
  <img alt="Redis" src="https://img.shields.io/badge/Redis-7_Upstash-DC382D?logo=redis&logoColor=white">
  <img alt="Kafka" src="https://img.shields.io/badge/Kafka-Redpanda%20%2F%20Aiven-231F20?logo=apachekafka&logoColor=white">
  <img alt="Testes" src="https://img.shields.io/badge/testes-214_unit_%2B_10_gates_%2B_24_E2E_%2B_3_integra%C3%A7%C3%A3o-3ddc84">
  <img alt="Status" src="https://img.shields.io/badge/status-Online_em_Produ%C3%A7%C3%A3o-3ddc84">
</p>

# PokéVerse OS — Pokédex 3D & Laboratório Experimental

**Uma Pokédex 3D skeuomórfica, com tampa que gira, LEDs, metal e vidro, publicada em produção sobre uma plataforma full-stack real.**

O projeto começou como a **atividade final de Front-end no Senac**: uma Pokédex feita apenas com HTML, CSS e JavaScript puro. Gostei tanto do tema que continuei expandindo por conta própria até transformar a ideia neste monorepo com deploy em nuvem. A história completa (com o README original preservado) está no **[Capítulo 00](docs/capitulo-00-como-tudo-comecou.md)**.

> [!NOTE]
> **Status do Projeto & Propósito de Laboratório:**
> - **Acessar agora em produção:** **[https://pokeverse.pages.dev/](https://pokeverse.pages.dev/)** — o projeto está **finalizado no estágio atual** e o caminho principal para experimentar e testar é diretamente no site publicado (futuras evoluções serão apenas de polimento visual/design mais profissional).
> - **Laboratório experimental (inspiração para o `covenant`):** além da **Pokédex 3D completa**, este repositório manteve de propósito experimentos reais de **Auth BFF (Google OAuth PKCE, 2FA TOTP, Passkeys WebAuthn), PostgreSQL, Redis e Kafka/Redpanda** para validar arquitetura, segurança e concorrência antes de levá-los a um projeto mais sério (o repositório **`covenant`**, onde também foram separados todos os módulos exclusivos de jogo).
> - **Uso 100% aberto:** toda a consulta da Pokédex, Holocron 3D, Comparador 1v1, Calculadora e Enciclopédia funciona livremente para visitantes, sem precisar criar conta.

<p align="center">
  <a href="https://pokeverse.pages.dev/">
    <img src="docs/assets/screenshots/03-pokedex-pikachu-desktop.webp" alt="Pokédex 3D aberta exibindo Pikachu em produção" width="100%">
  </a>
</p>

---

## O que Funciona Hoje

<table>
<tr>
<td width="50%" valign="top">

### Pokédex 3D & Experiência (`apps/web`)

- **Chassi 3D skeuomórfico fiel:** tampa metálica com dobradiça e giro 3D **reversível em voo** (`rotateY` no desktop / `rotateX` no mobile), lente de safira, microtexturas WebP, tokens `oklch` e iluminação reativa ao ponteiro (`--luz-x` / `--luz-y`).
- **Entrada & Navegação:** Tela Inicial retrô (`/`) -> Hub (`/inicio`) -> Pokédex (`/pokedex`), com **10 slots azuis/verdes** (abertura direta, Drag & Drop e `↑`/`↓`), botão vermelho com histórico progressivo e suporte integral a D-Pad/teclado.
- **Busca Inteligente & Lista Contextual:** catálogo completo (`1351` entradas) com normalização Unicode (`NFD`), chave fonética PT/EN, distância de Damerau-Levenshtein e filtros combinados (elemento, geração, egg group, região/habitat, jogo/versão, golpe e habilidade), completando buscas unitárias com evoluções, tipos e vizinhos.
- **Visor LCD & Holograma 3D:**
  - **Ficha (5 abas):** Resumo/Lore (Normal/Shiny/Home/Animado), Base Stats + matriz defensiva `0x..4x`, Árvore Evolutiva + formas regionais/Mega/Gmax, Golpes/Itens e Mapa/Encontros.
  - **Holocron 3D (`Babylon.js 9`):** modelos `.glb` (`1..1025`, normal e shiny) via `DRACOLoader` auto-hospedado (`/assets/draco/`), animações esqueléticas/idle, giro 360° real e espectrograma de *cries* via **Web Audio API**.
  - **Comparador 1v1 & Calculadora Competitiva:** comparação lado a lado `VS` com barras espelhadas, **25 naturezas**, **8 presets Smogon OU/VGC**, simulador de dano Gen V–IX (`16` rolls + KO verdict) e Import/Export Showdown.
  - **Enciclopédia & Atlas das Regiões:** consulta paginada para `11` recursos + linha do tempo das **9 gerações** (`Kanto` a `Paldea`, `1996–2022`).
- **4 Cenários & Perfis de Hardware:** *Hoenn, Cidade, Vila e Floresta* em WebP com ajuste automático `ULTRA` / `BALANCED` / `LITE` via `FpsWatchdog`.

</td>
<td width="50%" valign="top">

### Plataforma Full-Stack & Segurança (`apps/api`)

- **Cache Resiliente da PokéAPI (Redis):** TTL quente de `24h` + cópia `:stale` de `7d` (`7d` + `14d` para metadados/enciclopédia), singleflight, *Circuit Breaker* por host e fallback direto no navegador se a API estiver fora.
- **Autenticação Experimental BFF:** sessões opacas no **Redis** com cookies `HttpOnly` (`__Host-`/`__Secure-`), zero JWT no JavaScript, senhas em **Argon2id**, rotação de refresh tokens com detecção de reuso, **Google OAuth 2.0 PKCE**, **2FA TOTP** (+ 8 backup codes em AES-256-GCM) e **Passkeys WebAuthn (FIDO2)**.
- **Concorrência & Dados (PostgreSQL + Prisma 6.19):** `8` modelos, `2` enums e `8` migrations (incluindo `PokedexSlot` ACID e `AuditLog` *append-only* por trigger SQL), rate limiting atômico via script **Lua** (`INCR` + `PEXPIRE`) e consumo *one-time* `GETDEL`.
- **Mensageria Confiável (Transactional Outbox + Kafka):** reivindicação atômica (`WITH claimed AS (... FOR UPDATE SKIP LOCKED) UPDATE ... RETURNING`), `3` tópicos (`world.events.v1`, `notifications.email.v1`, `dlq.v1`), e-mails OTP cifrados via Resend/SMTP, consumidores idempotentes com rollback no `catch` e ticker `/ws/world` via Socket.IO.
- **Privacidade (LGPD) & Borda:** banner de consentimento (`pokeverse_consent`), portabilidade `GET /auth/me/export`, exclusão definitiva em cascata `DELETE /auth/me`, `CsrfOriginGuard`, `RbacGuard` *deny-by-default* e anti-SSRF pós-DNS.

</td>
</tr>
</table>

---

## Galeria

### Pokédex 3D e Responsividade

<table>
<tr>
<td width="50%"><img src="docs/assets/screenshots/01-pokedex-fechada-desktop.webp" alt="Pokédex fechada: tampa vermelha metálica com câmera, LEDs e emblema"><br><sub><b>Fechada (Desktop):</b> tampa metálica, dobradiça, lente de safira e LEDs.</sub></td>
<td width="50%"><img src="docs/assets/screenshots/02-pokedex-aberta-desktop.webp" alt="Pokédex aberta em modo de busca"><br><sub><b>Aberta (Desktop):</b> busca, D-pad, 10 slots e visor LCD.</sub></td>
</tr>
<tr>
<td align="center" width="50%"><img src="docs/assets/screenshots/07-pokedex-pikachu-mobile.webp" alt="Pokédex no mobile 375x812" width="260"><br><sub><b>Mobile (375×812):</b> abertura no eixo X e layout responsivo.</sub></td>
<td align="center" width="50%"><img src="docs/assets/screenshots/08-museu-mobile.webp" alt="Atlas das Regiões no mobile 375x812" width="260"><br><sub><b>Atlas das Regiões (Mobile):</b> linha do tempo das 9 gerações.</sub></td>
</tr>
</table>

<details>
  <summary>Ver mais capturas: Atlas Desktop, Fase 0 original (Senac) e os 4 Cenários WebP</summary>
  <br>
  <table>
  <tr>
  <td width="33%"><img src="docs/assets/screenshots/04-museu-desktop.webp" alt="Atlas das Regiões no desktop"><br><sub><b>Atlas das Regiões (Desktop)</b></sub></td>
  <td width="33%"><img src="docs/assets/screenshots/09-fase0-estatica-fechada.webp" alt="Fase 0 original fechada"><br><sub><b>Fase 0 Senac (fechada)</b></sub></td>
  <td width="33%"><img src="docs/assets/screenshots/10-fase0-estatica-aberta.webp" alt="Fase 0 original aberta"><br><sub><b>Fase 0 Senac (aberta)</b></sub></td>
  </tr>
  </table>
  <table>
  <tr>
  <td width="25%"><img src="assets/backgrounds/mirante-hoenn-desktop.webp" alt="Cenário Mirante de Hoenn"><br><sub><b>Hoenn</b></sub></td>
  <td width="25%"><img src="assets/backgrounds/cidade-anime-desktop.webp" alt="Cenário Cidade"><br><sub><b>Cidade</b></sub></td>
  <td width="25%"><img src="assets/backgrounds/vila-pallet-desktop.webp" alt="Cenário Vila de Pallet"><br><sub><b>Vila</b></sub></td>
  <td width="25%"><img src="assets/backgrounds/floresta-sol-desktop.webp" alt="Cenário Floresta ao sol"><br><sub><b>Floresta</b></sub></td>
  </tr>
  </table>
</details>

---

## Arquitetura

### Visão de Contexto em Produção

```mermaid
flowchart LR
  user(["Visitante ou Treinador<br/>navegador"])

  subgraph edge["Borda: Cloudflare Pages (pokeverse.pages.dev)"]
    spa["Angular 22 SPA<br/>Standalone, Signals, Zoneless"]
    fn["Pages Functions<br/>proxy same-origin<br/>/api, /health, /socket.io"]
  end

  subgraph compute["Azure Container Apps (brazilsouth)"]
    api["NestJS 11<br/>API REST + Socket.IO<br/>container não-root"]
  end

  subgraph data["Dados e Mensageria"]
    pg[("PostgreSQL 16<br/>Neon, via Prisma")]
    redis[("Redis 7<br/>Upstash, TLS")]
    kafka[["Kafka<br/>Aiven, mTLS (3 tópicos)"]]
  end

  resend["Resend<br/>e-mail transacional"]
  pokeapi["PokéAPI v2 + Pokemon-3D-api"]
  google["Google OAuth PKCE"]

  user -->|HTTPS| spa
  spa -->|"mesma origem"| fn
  fn --> api
  api --> pg
  api --> redis
  api <--> kafka
  api --> resend
  api -->|"cache miss"| pokeapi
  api <--> google
  spa -.->|"fallback direto se a API cair"| pokeapi
```

O proxy **same-origin** em `apps/web/functions/` mantém os cookies `HttpOnly` no mesmo host do front-end, viabiliza CSP estrita e fortalece a proteção CSRF.

<details>
  <summary>Ver diagramas internos: Controles do Botão Vermelho, Cache/Degradação e Perfis de Hardware</summary>
  <br>

  **Máquina de estados da tampa e do botão vermelho:**

```mermaid
stateDiagram-v2
  direction LR
  [*] --> Fechada
  Fechada --> Aberta: clique na tampa
  Aberta --> Fechada: clique fora, Esc ou tampa
  state Aberta {
    direction LR
    [*] --> Todos
    Todos --> Busca: digita consulta
    Busca --> Detalhe: 2 cliques, A ou Enter
    Detalhe --> Busca: vermelho 1x
    Busca --> Todos: vermelho 2x
    Todos --> Topo: vermelho 3x
  }
```

  **Detecção automática de hardware (`QualityStore` + `FpsWatchdog`):**

```mermaid
flowchart LR
  probe["Probe de hardware<br/>RAM, CPU, WebGL2, saveData, reduced-motion"] --> tier{"Hardware limitado<br/>ou saveData?"}
  tier -->|Sim| lite["LITE (economia)"]
  tier -->|Não| mid{"Mobile touch<br/>ou <= 4 núcleos?"}
  mid -->|Sim| bal["BALANCED"]
  mid -->|Não| ultra["ULTRA"]
  ultra --> wd["FpsWatchdog rebaixa em queda de FPS"]
  bal --> wd
```

</details>

### Estrutura do Monorepo

```text
pokedex-frontend/
├── apps/
│   ├── api/                        # NestJS 11 (Pokédex BFF, cache Redis, Auth BFF, Outbox/Kafka, WS)
│   │   ├── prisma/                 # schema.prisma (8 modelos, 2 enums) + 8 migrations
│   │   ├── src/                    # common/ (guards, filters, logger JSON, audit), config/, infra/, modules/
│   │   └── test/                   # Suítes E2E HTTP edge & integração real (Postgres/Redis/Kafka)
│   └── web/                        # Angular 22 Standalone/Zoneless + Babylon.js 9
│       ├── cloudflare/ & functions/# Proxy same-origin Cloudflare Pages Functions
│       ├── e2e/                    # Jornadas reais Playwright
│       ├── public/                 # /assets/draco/ (WASM auto-hospedado), _headers, _routes.json
│       └── src/                    # features/ (title-screen, home-hub, pokedex-device, holocron, encyclopedia, regions-museum), shared/, styles/
├── packages/shared/                # Contratos Zod v4, busca Damerau-Levenshtein, calc Gen V–IX, 51 endpoints
├── infra/docker/                   # api.Dockerfile (multi-stage não-root sem npm/corepack no runtime) e docker-compose.yml
├── scripts/                        # Verificações CI/Sonar/CPD/UI Gate/Docker/Hooks (quality-gate.spec.mjs)
├── assets/                         # Cenários WebP (-desktop e -mobile)
├── docs/                           # Documentação técnica e Guias de Estudos
└── AGENTS.md                       # Regras de fidelidade visual, SOLID e precedência P0-CI / SonarQube
```

**Regra de ouro:** contratos Zod, schemas de eventos e regras puras de domínio vivem exclusivamente em `@pokeverse/shared` (`packages/shared/src`), importados por `apps/web` e `apps/api` sem duplicação.

---

## Qualidade, Segurança e CI/CD

| Pilar | O que está ativo no pipeline ([`.github/workflows/ci.yml`](.github/workflows/ci.yml) + [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml)) |
| :--- | :--- |
| **Testes Automatizados** | **251 verificações** (`35` unitários `@pokeverse/shared` + `106` unitários `pokeverse-api` + `73` unitários `pokeverse-web` + `10` suítes de regressão CI/Sonar `test:quality-gates` + `20` E2E HTTP edge API + `4` E2E Playwright Web + `3` integração real com Postgres 16, Redis 7 e Apache Kafka) |
| **SonarQube & Zero Duplicação** | Portão bloqueante com **`0` issues** (qualquer severidade), **`0` Security Hotspots `TO_REVIEW`** e **`0%` de duplicação CPD** (Type-1 `jscpd` + Type-2 *literal-normalized* + paridade estática `TS`/`HTML`/`SCSS` sem `// NOSONAR` ou `cpd-ignore`) |
| **UI Quality Gate** | `scripts/ui-quality-gate.mjs` valida em Chrome Headless (`1440×900` e `375×812`) contraste WCAG AA, legibilidade sobre cenários (`alpha >= 0.55`), ausência de overflow/clipping, tipografia mínima (`>= 10.5px`) e `0` erros de console |
| **Segurança & Supply Chain** | Gitleaks pré-`npm ci`, `npm audit --omit=dev --audit-level=high` (`0` vulnerabilidades), CodeQL SAST, container não-root (`USER node`) sem `npm`/`corepack` globais no `runner`, scan **Trivy** (`CRITICAL`) + **SBOM CycloneDX** |
| **Deploy Contínuo (`main`)** | Build/push no Azure ACR -> `prisma migrate deploy` pré-deploy -> atualização no Azure Container Apps -> validação `/health/live` -> build Angular + `audit:ui` -> publicação automática no **Cloudflare Pages** (`https://pokeverse.pages.dev/`) |

> **Quer rodar localmente ou consultar os scripts de desenvolvimento?** Como o projeto já está publicado em **[https://pokeverse.pages.dev/](https://pokeverse.pages.dev/)**, o guia de execução local, portas do `docker-compose.yml`, variáveis `.env.example` e a tabela de scripts do monorepo ficam documentados em **[`docs/10 — Infraestrutura Docker, Execução Local e CI/CD`](docs/10-infraestrutura-docker-ci-cd-e-deploy.md#1-execução-local-scripts-do-monorepo-e-docker-compose-infradockerdocker-composeyml)**.

---

## Documentação Técnica (`docs/`)

| Documento | Escopo |
| :--- | :--- |
| **[Capítulo 00 — Como tudo começou](docs/capitulo-00-como-tudo-comecou.md)** | Origem na atividade do Senac, README original e evolução até o monorepo |
| [Contrato de Qualidade (`ARCHITECTURE.md`)](docs/ARCHITECTURE.md) | Diretrizes de arquitetura, SoC, repositórios isolados, concorrência e pirâmide de testes |
| [00 — Visão Geral & Lab](docs/00-visao-geral-e-roadmap.md) | Propósito de laboratório, módulos ativos e histórico das fases |
| [00 — Fila Prioritária](docs/00-fila-prioritaria-melhorias.md) | Histórico de entregas (`ENT-01..21`) e eventuais polimentos futuros |
| [01 — Monorepo & Padrões](docs/01-arquitetura-monorepo-e-padroes.md) | Estrutura em workspaces e contratos únicos em `@pokeverse/shared` |
| [02 — Angular, HUD & Estado](docs/02-frontend-angular-hud-e-estado.md) | Shell Zoneless, Signal Stores, rotas e ponte com Babylon.js 9 |
| [04 — NestJS, Auth & Segurança](docs/04-backend-nestjs-auth-e-seguranca.md) | Experimento IAM BFF (cookies `HttpOnly`, 2FA, Passkeys, OAuth PKCE) e Pokédex API |
| [05 — PostgreSQL & Prisma ORM](docs/05-banco-de-dados-postgresql-e-prisma.md) | Modelagem atual (`8` modelos, `2` enums, `8` migrations) |
| [06 — Redis & Kafka / Redpanda](docs/06-cache-redis-e-eventos-kafka.md) | Cache PokéAPI (`24h`/`7d`), scripts Lua atômicos, Outbox e os `3` tópicos ativos |
| [08 — Atlas das Regiões & Holocron 3D](docs/08-museu-lore-e-holocron-pokedex.md) | Projetor Babylon.js 9 + Web Audio e Atlas das 9 regiões na Enciclopédia |
| [10 — Infraestrutura Docker, Execução Local & CI/CD](docs/10-infraestrutura-docker-ci-cd-e-deploy.md) | Como rodar localmente, scripts do monorepo, `api.Dockerfile` e pipeline GitHub Actions |
| [11 — Performance & Hardware Gates](docs/11-performance-hardware-gates-e-mobile.md) | Perfis `ULTRA`/`BALANCED`/`LITE`, `FpsWatchdog` e orçamentos de bundle |
| [12 — Pokédex 2.0 & PokéAPI](docs/12-pokedex-2-0-pokeapi-e-controles.md) | Mapeamento de endpoints da PokéAPI sem novos botões físicos |
| [13 — Dossiê de Segurança](docs/13-dossie-de-seguranca-e-blindagem.md) | Blindagem BFF, CSRF, SSRF, CSP, `AuditLog` e SCA/SAST no CI |
| [14 — Status & Changelog Real](docs/14-status-e-changelog-implementacao.md) | Inventário vivo do código e registro das mudanças aplicadas |
| [15 — Pokédex Suprema & Calc Lab](docs/15-pokedex-suprema-51-endpoints-e-laboratorio-genetico.md) | Catálogo dos `51` endpoints e utilitários puros de simulação |
| [16 — Cookies, LGPD & Requisitos](docs/16-cookies-lgpd-e-requisitos.md) | Consentimento, exportação/exclusão LGPD e requisitos ativos |
| [17 — Plano SOLID & Engenharia](docs/17-plano-solid-clean-code-e-engenharia-big-tech.md) | Refatorações SOLID e prevenção de condições de corrida |
| [18 — Auditoria Técnica](docs/18-auditoria-e-plano-divida-tecnica-arquitetura.md) | Histórico de refatorações e catálogo de dívida técnica |
| [20 — Polimento Visual & Design System](docs/20-polimento-visual-e-design-system-frontend.md) | Tokens `--pv-*`, paleta dos 18 tipos e primitivos SCSS |
| [21 — Qualidade SonarQube & CI/CD](docs/21-qualidade-de-codigo-sonarqube-e-regras.md) | Precedência `P0-CI`, regras de paridade local e portão zero duplicação |
| [Guia 00](docs/capitulo-00-guia-de-estudos-pokedex.md) & [Guia 01](docs/capitulo-01-guia-de-estudos-pokedex.md) | Guias de estudo da origem estática até a arquitetura Full-Stack atual |

> Documentos exclusivos de jogo (`Phaser`, `Arcade WASM`, `Battle Frontier`, `Devkit/MCP`), `MinIO/S3`, observabilidade pesada e `growth/marketing` foram separados e mantidos no repositório **`covenant`**.

---

## Créditos, Fontes de Dados & Aviso Legal

- **APIs e Assets Comunitários:**
  - **[PokéAPI v2](https://pokeapi.co/)** (`BSD-3-Clause`, criada por **Paul Hallett** e mantida pela comunidade), em conformidade com a **[PokéAPI Fair Use Policy](https://pokeapi.co/docs/v2#fairuse)** via cache distribuído Redis (`24h` + `7d` *stale-fallback*), deduplicação *singleflight* e *Circuit Breaker*.
  - **[PokeAPI/sprites](https://github.com/PokeAPI/sprites)** (sprites oficiais, *official-artwork*, *HOME* e *Showdown*) e **[PokeAPI/cries](https://github.com/PokeAPI/cries)** (áudios *latest* e *legacy*).
  - **[Pokemon-3D-api](https://github.com/Sudhanshu-Ambastha/Pokemon-3D-api)** (modelos 3D `.glb` carregados sob demanda no Holocron 3D com decodificação DRACO auto-hospedada em `/assets/draco/`).
- **Origem:** atividade final de Front-end no **Senac**, expandida por iniciativa própria ([Capítulo 00](docs/capitulo-00-como-tudo-comecou.md)).
- **Uso educacional e propriedade intelectual:** projeto experimental/educacional sem fins lucrativos. **Pokémon** e todas as marcas, nomes, sprites e áudios relacionados pertencem à **Nintendo**, **Creatures Inc.**, **Game Freak Inc.** e **The Pokémon Company International**, sem qualquer afiliação ou endosso oficial.
- **Licença:** sem licença de código aberto declarada; todos os direitos sobre o código autoral são reservados ao autor.

<p align="center">
  <sub>Feito com carinho por <a href="https://github.com/digooow">@digooow</a>, de uma atividade de faculdade a uma plataforma inteira — <a href="https://pokeverse.pages.dev/">pokeverse.pages.dev</a>.</sub>
</p>
