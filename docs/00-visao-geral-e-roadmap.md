# 00 — Visão Geral, Laboratório PokéVerse e Roadmap

> **Identidade Atual (Pokédex Exclusiva + Laboratório de Testes):** Este repositório (**PokéVerse / Pokédex 3D**) concentra única e exclusivamente a **Pokédex 3D skeuomórfica e enciclopédica** em Angular 22 + Babylon.js 9 + BFF NestJS 11 (`@pokeverse/shared`, PostgreSQL, Redis, Kafka/Redpanda). O projeto foi convertido em um **laboratório experimental de arquitetura, visual 3D, cache e segurança** (não é um produto comercial nem pretende ser), servindo de base e inspiração para projetos autorais derivados — qualquer módulo de jogo, narrativa autoral ou evolução de produto vive hoje no repositório **[`covenant`](../../covenant/README.md)**.

## 1. Propósito do Laboratório

O **PokéVerse OS** mantém a fidelidade visual da Pokédex original da Fase 0 (`index.html`, `css/style.css` e `js/app.js`, já migrada para Angular e removida da raiz), enriquecida com:

- **Interface & Motor 3D (`apps/web`):** carcaça skeuomórfica dobrável em SCSS + WebGL2/**Babylon.js 9** + DRACO auto-hospedado no Holocron 3D, sintetizador de *cries* (Web Audio), 5 abas de ficha técnica no Visor LCD, busca multi-atributos, Comparador 1v1, Calculadora de Dano/Atributos e Enciclopédia + Atlas das Regiões.
- **Experimentos de Plataforma (`apps/api` + Redis + Redpanda/Kafka):** contas de usuário, **10 slots salvos** da Pokédex por conta, **Google OAuth 2.0 PKCE**, **2FA TOTP (QR + backup codes)**, **Passkeys WebAuthn**, proteção CSRF/RBAC/Throttling em Lua script, logs JSON estruturados, **Transactional Outbox** (`UPDATE ... RETURNING`) e mensageria idempotente via **Kafka/Redpanda**. Esses fluxos foram mantidos propositalmente como laboratório prático para testar conceitos reais antes de levá-los a projetos mais sérios (como o `covenant`).

> **Performance & Mobile-First:** após um *post-mortem* real de travamento em smartphone na versão estática inicial (imagens 4K de `9,34 MB`, *reflow* por `padding-top`, filtros SVG `feTurbulence` e `backdrop-filter`), a Pokédex conta com **Detecção Automática de Hardware (`ULTRA` / `BALANCED` / `LITE`)** e **UI Quality Gate** automatizado ([11 — Desempenho Ponta a Ponta](11-performance-hardware-gates-e-mobile.md)).

---

## 2. Diagrama de Arquitetura Ativa

```mermaid
flowchart TB
  Visitor["Visitante (Leitura Pública)"] --> Title["Tela de Entrada (Abrir Pokédex)"]
  Trainer["Conta Experimental (Sessão BFF Redis)"] --> Title

  Title --> Home["Hub Inicial (/inicio) & Pokédex (/pokedex)"]
  Home --> DexMod["Pokédex 3D, Holocron GLB, Enciclopédia, Comparador, Calculadora & Atlas"]
  Trainer -->|"Opcional (Experimento)"| SlotsCloud["10 Slots na Nuvem + 2FA/Passkeys/Google OAuth"]
  SlotsCloud --> DexMod

  DexMod -->|"HTTP REST /api/v1/*"| NestAPI["Back-end NestJS 11 (BFF Stateless)"]
  NestAPI -->|"Cache 24h/7d + Fair Use"| PokeAPI["PokéAPI v2 + Pokemon-3D-api"]
  NestAPI --> PG[("PostgreSQL 16 (Prisma 6.19.3)")]
  NestAPI --> RD[("Redis 7 (Sessões, OTP, Cache, Lua)")]
  NestAPI -->|"Outbox -> Relay"| Kafka[["Kafka / Redpanda"]]
```

---

## 3. O Que Existe e Permanece Neste Repositório

| Pilar | Tecnologia | Estado Atual |
| :--- | :--- | :--- |
| **Pokédex 3D Skeuomórfica & HUD** | Angular 22 (Standalone + Signals + Zoneless) + SCSS `oklch` | Ativo e polido (`ULTRA` / `BALANCED` / `LITE`) |
| **Holocron 3D & Espectrograma** | Babylon.js 9 + Draco WASM + Web Audio API | Streaming `.glb` (`1..1025`), rotação isolada e animações |
| **Enciclopédia & Atlas das Regiões** | `@pokeverse/shared` + PokéAPI GraphQL/REST | 51 endpoints catalogados, busca combinada e linha do tempo 9 gerações |
| **Camada BFF, Auth & Mensageria** | NestJS 11 + PostgreSQL 16 + Redis 7 + Kafka/Redpanda + Mailpit | Experimento ativo (OAuth, 2FA, Passkeys, LGPD, 10 slots, Outbox + DLQ) |

> Recursos de **jogo propriamente dito** (personagens, overworld, Arcade WASM, Battle Frontier, IA Devkit/MCP, Blender), armazenamento S3/MinIO, stack pesada de observabilidade (Grafana/Prometheus/Loki/Tempo/OTel/Datadog/Sentry) e planos de growth/marketing **não pertencem mais a este repositório** e foram removidos ou arquivados em `covenant`.

---

## 4. Histórico das Fases Concluídas

| Etapa | Entrega | Estado Real |
| :--- | :--- | :---: |
| **Fase 0** | Pokédex 3D Estática (`index.html`, `css/style.css`, `js/app.js`) | Portada integralmente para Angular e removida da raiz |
| **Fase 1** | Monorepo (`@pokeverse/shared`, `pokeverse-api`, `pokeverse-web`) + Docker local | Concluída |
| **Fase 2** | BFF NestJS + PostgreSQL + Redis (`X-Cache`) + 10 Slots + Outbox/Redpanda | Concluída |
| **Etapa 2A+2B** | Experimento IAM BFF completo (Cookies `HttpOnly`, Argon2id, OTP, 2FA TOTP, Passkeys, Google PKCE) | Concluída |
| **Fase 3** | Pipeline CI/CD (`ci.yml` + `deploy.yml`), Cloudflare Pages + Azure/Neon/Upstash/Aiven/Resend | Concluída |
| **Fase 4** | Pokédex Suprema (5 abas, Comparador 1v1, Calculadora Showdown, Holocron Babylon.js 9, Atlas das Regiões) | Concluída |
| **Limpeza Atual** | Separação do `covenant`, remoção de restos de jogo/MinIO/OTel e consolidação como **Laboratório Pokédex** | Concluída |

---

## 5. Índice da Documentação Técnica Ativa

- [00 — Fila Prioritária de Melhorias da Pokédex](00-fila-prioritaria-melhorias.md)
- [01 — Arquitetura do Monorepo e Padrões de Engenharia](01-arquitetura-monorepo-e-padroes.md)
- [02 — Front-end Angular, HUD e Gerenciamento de Estado](02-frontend-angular-hud-e-estado.md)
- [04 — Back-end NestJS, Experimentos de Auth e Segurança](04-backend-nestjs-auth-e-seguranca.md)
- [05 — Banco de Dados PostgreSQL e Prisma ORM](05-banco-de-dados-postgresql-e-prisma.md)
- [06 — Cache com Redis e Mensageria com Apache Kafka / Redpanda](06-cache-redis-e-eventos-kafka.md)
- [08 — Atlas das Regiões, Lore e Pokédex Holocron 3D](08-museu-lore-e-holocron-pokedex.md)
- [10 — Infraestrutura Docker, CI/CD e Deploy](10-infraestrutura-docker-ci-cd-e-deploy.md)
- [11 — Desempenho Ponta a Ponta, Detecção de Hardware e Release Gates](11-performance-hardware-gates-e-mobile.md)
- [12 — Pokédex 2.0: Catálogo Completo da PokéAPI v2 e Controles](12-pokedex-2-0-pokeapi-e-controles.md)
- [13 — Dossiê Completo de Segurança e Blindagem](13-dossie-de-seguranca-e-blindagem.md)
- [14 — Status Real da Implementação e Changelog](14-status-e-changelog-implementacao.md)
- [15 — Pokédex Suprema: Endpoints e Calculadora/Lab em `@pokeverse/shared`](15-pokedex-suprema-51-endpoints-e-laboratorio-genetico.md)
- [16 — Cookies, Privacidade (LGPD) e Requisitos](16-cookies-lgpd-e-requisitos.md)
- [17 — Plano SOLID, Clean Code e Engenharia](17-plano-solid-clean-code-e-engenharia-big-tech.md)
- [18 — Auditoria Técnica e Dívida Arquitetural (`ARCHITECTURE.md`)](18-auditoria-e-plano-divida-tecnica-arquitetura.md)
- [20 — Polimento Visual e Design System da Pokédex](20-polimento-visual-e-design-system-frontend.md)
- [21 — Prioridade Máxima: Qualidade de Código, SonarQube e Regras de CI/CD](21-qualidade-de-codigo-sonarqube-e-regras.md)
