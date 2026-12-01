# 23 — Plano Mestre de Organização: Separação Pokédex × Jogo e Evolução IA/MCP/RAG/Infra

> **Objetivo deste documento:** Centralizar, organizar e acompanhar **todo o plano de trabalho** para:
> 1. Corrigir urgentemente os erros de **Infraestrutura, MCP, LangChain, LangGraph e Observabilidade** ([doc 24](24-diagnostico-erros-ia-mcp-rag-infra.md));
> 2. Implantar **RAG Híbrido** (`pgvector` + FTS/BM25 + embeddings com fallback offline) integrado ao LangGraph e `@pokeverse/mcp`;
> 3. Disponibilizar guias didáticos completos para **MCP, RAG, LangChain, LangGraph, Blender e todas as ferramentas do projeto** ([docs 25–28](25-guia-mcp-model-context-protocol.md));
> 4. **Separar definitivamente a Pokédex do Jogo em 2 repositórios independentes**, removendo qualquer citação, token ou nomenclatura de `pokedex`/`pokemon`/`pokeapi`/`pokeverse`/`pv-` do repositório do Jogo.

---

## 1. Visão Executiva das Frentes de Trabalho

```mermaid
flowchart TB
  subgraph Frente1["Frente 1 — Estabilização Urgente & RAG (Neste Repo)"]
    E1["Corrigir 8 erros críticos<br/>(LangGraph, LangChain, MCP, Docker, OTel)"]
    E2["Implementar RAG Híbrido<br/>(pgvector + FTS + Embeddings + Nó LangGraph)"]
    E3["Guias Didáticos (Docs 24–28)<br/>+ Painel /devkit transparente"]
    E1 --> E2 --> E3
  end

  subgraph Frente2["Frente 2 — Desacoplamento de Fronteiras"]
    S1["Auditoria automatizada de fronteira<br/>(Pokédex vs Jogo vs Base Compartilhada)"]
    S2["Isolar módulos do Jogo sem citações Pokédex<br/>(domínio, rotas, schemas, tokens, assets)"]
    S1 --> S2
  end

  subgraph Frente3["Frente 3 — Corte em 2 Repositórios"]
    R1["Repo 1: pokedex-frontend<br/>(Pokédex 3D, PokéAPI BFF, Enciclopédia, Calc, Lab)"]
    R2["Repo 2: Novo Repositório do Jogo<br/>(Jogo 3D/HD-2D, Personagem, MCP, Devkit IA/RAG, Blender)"]
    S2 --> R1
    S2 --> R2
  end

  Frente1 --> Frente2 --> Frente3
```

---

## 2. Mapa de Separação: O que fica na Pokédex × O que vai para o Jogo

### 2.1. Inventário por Camada

| Camada | Fica no Repo 1 (**Pokédex**) | Vai para o Repo 2 (**Jogo**) | Base Clonada/Compartilhada nos 2 (Renomeada no Jogo) |
| :--- | :--- | :--- | :--- |
| **Front-end (`apps/web`)** | `features/pokedex-device/*`, `features/encyclopedia/*`, `features/holocron/*` *(renderizador 3D Pokémon)*, `shared/utils/pokemon-type-style.util.ts`, `_pokemon-types.scss`, `styles/pokedex/*`, `_pokedex-classic.scss` | `features/character-studio/*`, futuras telas de gameplay (`world`, `combat`, `inventory`, `bestiary`), `core/engine-ports/babylon-*.util.ts`, `features/devkit-agent/*` *(opcional/dev)*, `assets/game/*`, `assets/models/characters/*` | Shell Angular (`app.config.ts`, `core/auth`, `core/http`, `core/telemetry`, `core/audio`, `core/stores/quality|privacy|auth`), HUD base, `title-screen`, `home-hub` |
| **Back-end (`apps/api`)** | `modules/pokedex/*` (51 endpoints PokéAPI, cache Redis, enciclopédia, `pokedex-slots`), `modules/world` *(se ticker for de capturas)* | `modules/characters/*`, `modules/devkit-agent/*` (LangGraph + RAG + MCP), futuras mecânicas do jogo (mundo, combate autoral, economia, inventário) | `modules/auth/*` (IAM BFF, TOTP, Passkeys, OAuth, LGPD), `modules/health/*`, `modules/notifications/*`, `modules/events/*` (Outbox/Kafka), `modules/system/*`, `infra/*`, `common/*` |
| **Contratos (`packages/shared`)** | `pokeapi-endpoints.ts`, `pokedex-search.ts`, `pokemon-battle-calc.ts`, `pokemon-lab.ts`, `pokemon-showdown-spread.ts`, `type-effectiveness.ts`, `pokedex*.schemas.ts` | `character-bazaar.ts`, `character-domain.ts`, `character-presets.ts`, `character-progression.ts`, `character-rules.ts`, `character-skill-catalog.ts`, `character.schemas.ts`, `devkit-agent.schemas.ts` | `async-state.ts`, `auth.schemas.ts`, `events.schemas.ts`, `health.schemas.ts`, `rbac.schemas.ts`, `telemetry.schemas.ts`, `platform.constants.ts` *(adaptado por repo)* |
| **Banco Prisma (`schema.prisma`)** | `PokedexSlot`, `PokemonTeam`, `PokemonTeamMember`, `ArcadeRom`, `ArcadeSaveState`, `BattleMatch` *(ou versão do jogo)* | `Character`, `CharacterAttribute`, `DevkitAgentThread`, `DevkitKnowledgeChunk` (`pgvector` + FTS), futuras tabelas autorais | `Trainer` *(no Jogo → `PlayerAccount` / `Account`)*, `RefreshToken`, `MfaBackupCode`, `TrainerOAuthAccount`, `TrainerPasskey`, `OutboxEvent`, `AuditLog` |
| **MCP, IA & Pipeline 3D** | *(Nenhum — Pokédex não depende de Blender/Havok de jogo)* | **`apps/mcp` inteiro** (`Tools`, `Resources`, `Prompts`), **LangGraph + LangChain + RAG**, `.mcp.json`, `.vscode/mcp.json`, `scripts/blender/*`, `scripts/game-assets-gate.mjs`, `.agents/skills/arte-*`, `.agents/rules/arte-identidade-visual.md` | — |
| **Infra, CI/CD & Qualidade** | Mantém deploy atual (Cloudflare Pages + Azure Container Apps + Neon + Upstash + Aiven + R2) | Recebe sua própria cópia limpa de `infra/docker/*`, `infra/observability/*`, `.github/workflows/*`, `scripts/run-verify-suite.mjs`, `eslint.base.mjs`, `.githooks/*` | Mesmos padrões `P0-CI`, SonarQube 0 issues/0% CPD, Gitleaks, Trivy, CodeQL |

---

## 3. Auditoria de Remoção de Citações à Pokédex no Repositório do Jogo

Regra inegociável da direção de arte do Jogo (**Regra Anti-IP**): o repositório do Jogo **não pode conter nenhuma referência** a `pokedex`, `pokemon`, `pokeapi`, `pokeverse`, nem prefixos derivados (`--pv-*`, `pokeverse://`, `@pokeverse/*`, `Trainer`, `pokedex-frontend`).

### 3.1. Tabela de Renomeação Obrigatória para o Repo do Jogo

| Elemento Atual (Acoplado) | Novo Nome / Padrão no Repositório do Jogo | Onde Aparece Hoje |
| :--- | :--- | :--- |
| Escopo npm `@pokeverse/*` | `@<jogo>/*` (ex.: `@atlas-vivo/shared`, `@atlas-vivo/mcp`, `<jogo>-api`, `<jogo>-web`) | `package.json` raiz e workspaces, todos os `import ... from '@pokeverse/...'` |
| Prefixo CSS `--pv-*` e diretivas `pv*` | `--game-*` (UI do jogo) / `--ui-*` e diretivas `game*` (`gameMainHeading`, `requiresAccount`) | `styles/_tokens.scss`, `*.component.scss`, `*.directive.ts`, `hud-devkit.service.ts` |
| URIs MCP `pokeverse://devkit/*` | `<jogo>://devkit/*` (ex.: `atlas://devkit/architecture`) | `apps/mcp/src/resources/register-devkit-resources.ts`, `prompts/`, testes e UI |
| Servidor/env MCP `pokeverse-devkit`, `POKEVERSE_REPO_ROOT` | `<jogo>-devkit`, `GAME_REPO_ROOT` | `.mcp.json`, `.vscode/mcp.json`, `apps/mcp/src/server.ts`, `path-sandbox.util.ts` |
| Entidades de Auth (`Trainer`, `TrainerRole`, `trainerId`) | `Account` / `PlayerAccount`, `AccountRole`, `accountId` *(note que `Character` já usa `accountId`!)* | `schema.prisma`, `auth/*`, `current-trainer.decorator.ts`, `trainer-throttler.guard.ts` |
| Telas `under-construction.data.ts` (`Dragonite`, `Porygon`, `Lucario`, `PokéAPI`, `Battle Frontier`) | Remover completamente citações a Pokémon e PokéAPI; substituir por marcos reais do Jogo | `apps/web/src/app/features/under-construction/under-construction.data.ts` |
| Containers, buckets e tópicos (`pokeverse-postgres`, `pokeverse-roms`, `pokeverse.dlq.v1`) | `<jogo>-postgres`, `<jogo>-assets`, `<jogo>-saves`, `<jogo>.dlq.v1` | `docker-compose.yml`, `.env.example`, `events.schemas.ts`, `observability/*` |
| Checkpointer / AI keys (`ai:devkit:budget:*`, `POKEVERSE_PHASE`) | `<jogo>:ai:budget:*`, `APP_PHASE` | `devkit-agent-security.service.ts`, `system.controller.ts` |
| Arquivos e pastas de Pokédex no repo do Jogo | **Excluídos do repo do Jogo** (`pokedex-device/`, `encyclopedia/`, `holocron/` Pokémon, `modules/pokedex/`, `pokemon-*.ts`, `styles/pokedex/`) | Ver seção 2.1 acima |

---

## 4. Plano de Execução Passo a Passo (Checklist Vivo)

### Etapa 1 — Documentação de Erros & Guias Completos *(Concluída)*
- [x] Criar `docs/23-plano-separacao-e-evolucao-ia-infra.md` (este plano mestre)
- [x] Criar `docs/24-diagnostico-erros-ia-mcp-rag-infra.md` (todos os 8 erros/lacunas documentados)
- [x] Criar `docs/25-guia-mcp-model-context-protocol.md` (guia didático + técnico do MCP)
- [x] Criar `docs/26-guia-rag-busca-hibrida-pgvector.md` (guia didático + técnico do RAG)
- [x] Criar `docs/27-guia-langchain-e-langgraph.md` (guia didático + técnico de LangChain e LangGraph)
- [x] Criar `docs/28-guia-blender-e-ferramentas-do-projeto.md` (Blender + todas as ferramentas do projeto)
- [x] Atualizar `docs/00-fila-prioritaria-melhorias.md` com os novos itens de prioridade máxima

### Etapa 2 — Correção Urgente dos Erros de Infra, MCP, LangChain, LangGraph & OTel *(Concluída)*
- [x] Corrigir bugs multi-turno do LangGraph (`SystemMessage` duplicado no checkpointer, acúmulo duplo de `tokensUsed`/`toolTraces`, `MemorySaver.deleteThread`)
- [x] Corrigir falha HITL multi-call (`pendingApprovals` / `pendingCalls` listando todas as chamadas do turno)
- [x] Corrigir `DevkitLlmFactoryService` (modelName honesto no fallback, timeout/resiliência no Gemini e suporte a embeddings)
- [x] Corrigir `McpDevkitBridgeService` (allowlist mínima de `env` no `stdio`, timeout por tool, leitura ativa de Resources & Prompts)
- [x] Corrigir infraestrutura Docker & CI (`pgvector/pgvector:pg16`, `.dockerignore` + `api.Dockerfile` permitindo leitura segura de docs/tokens/assets pelo MCP/RAG, serviço opcional `api` no Compose)
- [x] Instrumentar `OpenTelemetryService` com spans e métricas de IA (`LangGraph`, `RAG`, `MCP`, `LLM`)

### Etapa 3 — Implementação do RAG Híbrido & Evolução da UI `/devkit` *(Concluída)*
- [x] Criar modelo e migração Prisma para base de conhecimento (`DevkitKnowledgeChunk` com suporte resiliente a `pgvector` + `tsvector` FTS)
- [x] Implementar `DevkitRagRepository` e `DevkitRagService` (chunking de `docs/`, tokens e MCP Resources + busca híbrida RRF)
- [x] Adicionar nó `retrieve_context` ao `StateGraph` do LangGraph + tools `search_devkit_knowledge` e `read_devkit_resource` no `@pokeverse/mcp`
- [x] Evoluir UI `/devkit` para exibir fontes RAG recuperadas, status do RAG, Resources MCP e aprovação HITL completa (passando `audit:ui`)

### Etapa 4 — Separação Física em 2 Repositórios & Limpeza Total de Citações *(Em Andamento — Aguardando Definição do Repositório do Jogo)*
- [x] Implementar auditor automático de fronteira (`npm run audit:boundaries` -> `96` arquivos do Jogo escaneados, `0` acoplamentos diretos com Pokédex/PokéAPI e `585` ocorrências de marca mapeadas em `63` arquivos)
- [ ] Remover citações/dependências de marca e extrair o Jogo para o **2º repositório separado** (confirmando com o dono do projeto o nome/diretório do novo repositório do Jogo)
- [ ] Enxugar `pokedex-frontend` para manter 100% apenas Pokédex + rodar suíte `P0-CI` em ambos os repositórios (`verify:push`, E2E, `audit:ui`, `audit:docker`, SonarQube)
