# 06 — Cache com Redis e Mensageria com Apache Kafka / Redpanda

## 1. Papel Estratégico do Redis

O **Redis 7** atua como camada em memória de baixíssima latência (`< 5ms`) complementar ao PostgreSQL, aplicando a *Fair Use Policy* da PokéAPI com cache distribuído e sustentando sessões opacas, OTPs, throttling atômico em Lua e deduplicação de eventos:

| Domínio | Padrão & Estrutura de Chave | Estrutura Redis | TTL / Retenção |
| :--- | :--- | :--- | :--- |
| **Cache da PokéAPI (Core & Agregados)** | `pokeapi:v2:catalog`, `pokeapi:v2:catalog:enriched`, `pokeapi:v2:pokemon:{slugOrId}`, `pokeapi:v2:bundle:{slugOrId}`, `pokeapi:v2:encounters:{slugOrId}`, `pokeapi:v2:forms:{slugOrId}` (+ `:stale`) | String (JSON) | `24h` fresco + `7d` stale |
| **Cache da PokéAPI (Bruto & Estático)** | `pokeapi:v2:meta:filters` (+ `:stale`), `pokeapi:v2:raw:*` e `pokeapi:v2:raw:type:{name}` (+ `:stale`) | String (JSON) | `raw:*` `24h` (`meta-list:*` `7d`, sem `:stale`); `meta:filters` e `type` `7d` + `14d` stale |
| **Cache Enciclopédia (`11` recursos)** | `pokeapi:v2:encyclopedia:index:<recurso>`, `<recurso>:<idOrName>`, `{natures,types}:all` (+ `:stale`) | String (JSON) | `24h`+`7d` (`moves/abilities/items/berries/locations`) e `7d`+`14d` (`regions/pokedexes/egg-groups/growth-rates/natures/types`) |
| **Sessões Opacas BFF (Experimento IAM)** | `sess:{sidHash}`, `trainer_sessions:{trainerId}` | String / Set | `SESSION_TTL_SEC` (`900s`) |
| **Desafios Single-Use (`GETDEL`) & OTP** | `oauth:pkce:{state}`, `passkey:challenge:{key}`, `otp:{purpose}:{key}` | String / JSON | Consumo atômico via `GETDEL` / `DEL` |
| **Rate Limiting & Bloqueios Atômicos** | `rl:hits:*`, `rl:block:*`, `login_fail:*`, `otp_attempts:*` | Script Lua (`INCR` + `PEXPIRE`) | Janela deslizante sem corrida (*TOCTOU*) |
| **Idempotência de Consumidores Kafka** | `idemp:{consumerGroup}:{eventId}` | `SET ... NX EX 86400` | `24h` (com rollback no `catch`) |

### Estratégia Cache-Aside + Stale-If-Error na PokéAPI

1. O visitante ou conta logada busca um Pokémon (`GET /api/v1/pokedex/pokemon/pikachu`).
2. `PokeApiCacheService` consulta `pokeapi:v2:pokemon:pikachu` no Redis.
3. Em caso de **Cache Hit**, devolve instantaneamente (`X-Cache: HIT`) sem tocar na PokéAPI externa.
4. Em caso de **Cache Miss**, aplica *Singleflight* em memória para evitar chamadas duplicadas concorrentes (*cache stampede*), valida o host remoto anti-SSRF (`assertSafeOutboundUrl`), consulta a PokéAPI com `AbortController` (`POKEAPI_TIMEOUT_MS`) e `redirect: 'error'`, salva no Redis (`24h` fresco + `7d` stale) e responde com `X-Cache: MISS` (ou `STALE-FALLBACK` se o *Circuit Breaker* abrir durante instabilidade da PokéAPI).

---

## 2. Arquitetura Orientada a Eventos com Apache Kafka / Redpanda

Mantemos o **Redpanda** (engine 100% compatível com o protocolo **Apache Kafka**, sem JVM/Zookeeper e com Console Web integrado) para testar, neste laboratório, o padrão **Transactional Outbox**, e-mails transacionais assíncronos e transmissão de eventos de Pokédex no Ticker em tempo real.

### 2.1. Transactional Outbox Pattern (Zero Eventos Perdidos)

```mermaid
sequenceDiagram
  participant API as "NestJS Service"
  participant PG as "PostgreSQL (Prisma)"
  participant Relay as "Outbox Relay Worker"
  participant Kafka as "Redpanda / Kafka"
  participant Consumer as "Kafka Consumer Group"
  participant WS as "WorldGateway (/ws/world)"

  API->>PG: "BEGIN TRANSACTION"
  API->>PG: "Grava Entidade (Trainer / PokedexSlot)"
  API->>PG: "INSERT INTO OutboxEvent (status='PENDING')"
  API->>PG: "COMMIT"

  loop "Polling com índice parcial WHERE status='PENDING'"
    Relay->>PG: "WITH claimed AS (... FOR UPDATE SKIP LOCKED)<br/>UPDATE processedAt = NOW() RETURNING (lote 25, lease 60s)"
    Relay->>Kafka: "Publica evento com eventId e traceparent"
    Relay->>PG: "UPDATE OutboxEvent SET status='PUBLISHED' (ou libera lease)"
  end

  Kafka-->>Consumer: "Entrega at-least-once"
  Consumer->>Consumer: "Checa Idempotência (SET NX + rollback no catch)"
  Consumer->>WS: "Emite evento no Ticker Global da Topbar"
```

---

## 3. Catálogo Real de Tópicos Kafka (`KAFKA_TOPICS` em `@pokeverse/shared`)

A topologia real ativa consolidou exatamente **`3` tópicos** compatíveis tanto com **Redpanda local** quanto com **Aiven for Apache Kafka Free**:

| Tópico | Chave de Partição | Produtor | Consumidor | Propósito |
| :--- | :--- | :--- | :--- | :--- |
| **`pokeverse.world.events.v1`** | `trainerId` | `AuthModule` / `PokedexModule` (via Outbox) | `WorldEventsConsumerService` -> `WorldGateway` | Eventos do ticker (`trainer.registered`, `pokedex.slot.saved`, `pokedex.slot.cleared`) |
| **`pokeverse.notifications.email.v1`** | `trainerId` | `AuthOutboxPublisher` (via Outbox) | `EmailNotificationsConsumerService` -> `MailService` | Disparo de e-mails (`welcome`, `email_verification_otp`, `password_reset_otp`, `security_alert`) com envelope cifrado em AES-256-GCM |
| **`pokeverse.dlq.v1`** | Original | `BaseIdempotentKafkaConsumer` | Inspeção / Redpanda Console | **DLQ unificada**: isola eventos inválidos ou falhos após limite de tentativas preservando header `originalTopic`, `trace_id`, payload e erro |

---

## 4. Resiliência, Idempotência e Tolerância a Falhas

1. **Idempotência Obrigatória com Rollback no `catch`:**
   - `BaseIdempotentKafkaConsumer` registra trava via `SET idemp:{consumerGroup}:{eventId} 1 NX EX 86400` no Redis antes de executar `MailService` ou broadcast WebSocket.
   - Se o efeito colateral falhar transitoriamente, o `catch` chama `releaseIdempotencyLock()` antes de relançar o erro, evitando perda silenciosa em *retry* até encaminhamento seguro à DLQ após `MAX_OUTBOX_RETRIES = 5`.
2. **Envelope Cifrado em E-mails Transacionais:**
   - `EmailNotificationsConsumerService` exige envelope cifrado em `AES-256-GCM` (`EncryptedOutboxPayloadSchema`), impedindo OTPs ou PII em texto claro no broker Kafka.
3. **Graceful Shutdown & Cobertura de Testes:**
   - Ao receber `SIGTERM`/`SIGINT`, `KafkaService` fecha produtores/consumidores ordenadamente. Validado localmente por suíte de caos [`events-chaos.spec.ts`](../apps/api/src/modules/events/events-chaos.spec.ts) e suíte real com PostgreSQL, Redis e Kafka em `app.integration-spec.ts`.
