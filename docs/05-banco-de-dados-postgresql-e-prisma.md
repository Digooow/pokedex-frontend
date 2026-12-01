# 05 — Banco de Dados PostgreSQL e Prisma ORM

## 1. Papel do Banco Relacional no Sistema

O **PostgreSQL 16** é a fonte de verdade transacional (**ACID**) para as contas experimentais de usuários (credenciais, refresh tokens, códigos backup 2FA, vínculos Google OAuth, Passkeys WebAuthn), sincronização dos **10 slots da Pokédex**, fila de saída confiável (**Transactional Outbox**) e trilha de auditoria imutável (**`AuditLog`**). O acesso é feito exclusivamente via **Prisma ORM (`6.19.3`)** com tipagem gerada e repositórios isolados.

---

## 2. Diagrama Entidade-Relacionamento Atual

```mermaid
erDiagram
  TRAINER ||--o{ REFRESH_TOKEN : "possui sessões"
  TRAINER ||--o{ MFA_BACKUP_CODE : "gera códigos 2FA"
  TRAINER ||--o{ TRAINER_OAUTH_ACCOUNT : "vincula Google OAuth"
  TRAINER ||--o{ TRAINER_PASSKEY : "registra WebAuthn"
  TRAINER ||--o{ POKEDEX_SLOT : "salva até 10 slots"

  TRAINER {
    uuid id PK
    string username UK
    string email UK
    string passwordHash
    datetime emailVerifiedAt
    boolean mfaEnabled
    string totpSecretEncrypted
    enum role
    datetime createdAt
  }

  POKEDEX_SLOT {
    uuid id PK
    uuid trainerId FK
    int slotIndex
    int pokemonId
    string pokemonName
    string nickname
  }

  OUTBOX_EVENT {
    uuid id PK
    string aggregateType
    string aggregateId
    string eventType
    jsonb payload
    enum status
    int retryCount
    datetime processedAt
  }

  AUDIT_LOG {
    uuid id PK
    uuid actorTrainerId
    string actorRole
    string action
    string resource
    string outcome
    string ipHash
    string traceId
    jsonb metadata
    datetime createdAt
  }
```

---

## 3. Especificação Real (`apps/api/prisma/schema.prisma`)

O schema ativo contém **`8` modelos** e **`2` enums** (`OutboxStatus` e `TrainerRole`):

```prisma
generator client {
  provider = "prisma-client-js"
}

datasource db {
  provider  = "postgresql"
  url       = env("DATABASE_URL")
  directUrl = env("DATABASE_URL_UNPOOLED")
}

enum OutboxStatus {
  PENDING
  PUBLISHED
  FAILED
}

enum TrainerRole {
  TRAINER
  MODERATOR
  ADMIN
}

model Trainer {
  id                  String      @id @default(uuid()) @db.Uuid
  username            String      @unique @db.VarChar(32)
  email               String      @unique @db.VarChar(255)
  passwordHash        String?     @db.Text
  emailVerifiedAt     DateTime?   @db.Timestamptz(6)
  mfaEnabled          Boolean     @default(false)
  totpSecretEncrypted String?     @db.Text
  role                TrainerRole @default(TRAINER)
  createdAt           DateTime    @default(now()) @db.Timestamptz(6)
  updatedAt           DateTime    @updatedAt @db.Timestamptz(6)

  refreshTokens  RefreshToken[]
  mfaBackupCodes MfaBackupCode[]
  oauthAccounts  TrainerOAuthAccount[]
  passkeys       TrainerPasskey[]
  pokedexSlots   PokedexSlot[]
}

model RefreshToken {
  id        String    @id @default(uuid()) @db.Uuid
  trainerId String    @db.Uuid
  tokenHash String    @unique @db.VarChar(64)
  familyId  String    @db.Uuid
  expiresAt DateTime  @db.Timestamptz(6)
  revokedAt DateTime? @db.Timestamptz(6)
  createdAt DateTime  @default(now()) @db.Timestamptz(6)

  trainer Trainer @relation(fields: [trainerId], references: [id], onDelete: Cascade)

  @@index([trainerId, revokedAt, expiresAt])
}

model MfaBackupCode {
  id        String    @id @default(uuid()) @db.Uuid
  trainerId String    @db.Uuid
  codeHash  String    @db.VarChar(64)
  usedAt    DateTime? @db.Timestamptz(6)
  createdAt DateTime  @default(now()) @db.Timestamptz(6)

  trainer Trainer @relation(fields: [trainerId], references: [id], onDelete: Cascade)

  @@index([trainerId, usedAt])
}

model TrainerOAuthAccount {
  id                String   @id @default(uuid()) @db.Uuid
  trainerId         String   @db.Uuid
  provider          String   @db.VarChar(32)
  providerAccountId String   @db.VarChar(191)
  email             String   @db.VarChar(255)
  createdAt         DateTime @default(now()) @db.Timestamptz(6)

  trainer Trainer @relation(fields: [trainerId], references: [id], onDelete: Cascade)

  @@unique([provider, providerAccountId])
  @@index([trainerId])
}

model TrainerPasskey {
  id           String    @id @default(uuid()) @db.Uuid
  trainerId    String    @db.Uuid
  credentialId String    @unique @db.VarChar(255)
  publicKey    String    @db.Text
  counter      Int       @default(0)
  deviceType   String    @db.VarChar(32)
  backedUp     Boolean   @default(false)
  transports   String[]  @db.VarChar(32)
  label        String    @default("Dispositivo") @db.VarChar(80)
  createdAt    DateTime  @default(now()) @db.Timestamptz(6)
  lastUsedAt   DateTime? @db.Timestamptz(6)

  trainer Trainer @relation(fields: [trainerId], references: [id], onDelete: Cascade)

  @@index([trainerId])
}

model PokedexSlot {
  id          String   @id @default(uuid()) @db.Uuid
  trainerId   String   @db.Uuid
  slotIndex   Int      @db.SmallInt
  pokemonId   Int
  pokemonName String   @db.VarChar(64)
  nickname    String?  @db.VarChar(40)
  spriteUrl   String?  @db.VarChar(512)
  updatedAt   DateTime @updatedAt @db.Timestamptz(6)

  trainer Trainer @relation(fields: [trainerId], references: [id], onDelete: Cascade)

  @@unique([trainerId, slotIndex])
  @@index([trainerId, pokemonId])
}

model OutboxEvent {
  id            String       @id @default(uuid()) @db.Uuid
  aggregateType String       @db.VarChar(48)
  aggregateId   String       @db.VarChar(64)
  eventType     String       @db.VarChar(80)
  payload       Json
  status        OutboxStatus @default(PENDING)
  retryCount    Int          @default(0)
  lastError     String?      @db.Text
  createdAt     DateTime     @default(now()) @db.Timestamptz(6)
  processedAt   DateTime?    @db.Timestamptz(6)
}

model AuditLog {
  id             String   @id @default(uuid()) @db.Uuid
  actorTrainerId String?  @db.Uuid
  actorRole      String   @db.VarChar(24)
  action         String   @db.VarChar(80)
  resource       String   @db.VarChar(120)
  outcome        String   @db.VarChar(24)
  ipHash         String?  @db.VarChar(64)
  traceId        String?  @db.VarChar(64)
  metadata       Json     @default("{}")
  createdAt      DateTime @default(now()) @db.Timestamptz(6)

  @@index([actorTrainerId, createdAt(sort: Desc)])
  @@index([action, createdAt(sort: Desc)])
}
```

---

## 4. Regras de Otimização e Concorrência

> Consulte também o **[Contrato de Qualidade — ARCHITECTURE.md](ARCHITECTURE.md)** para os padrões completos de Repositórios isolados, Anti-AI Slop e Validação Fail-Fast.

1. **Repositórios Isolados & Zero `SELECT *` (Projeção Estrita):**
   - Consultas diretas via Prisma não devem poluir Services de negócio: ficam encapsuladas em Repositórios (`TrainerAccountRepository`, `AuthTokenRepository`, `MfaTotpRepository`, `PasskeyRepository`, `TrainerOAuthRepository`, `OutboxEventRepository`).
   - Todas as chamadas Prisma usam `select: { ... }` explícito (jamais retornam `passwordHash` ou `totpSecretEncrypted` em respostas HTTP).
2. **Tolerância Zero para N+1 Queries:**
   - Buscas relacionais carregam associações em **uma única ida ao banco** com `select`/`include` nativos do Prisma, nunca dentro de laços.
3. **Paginação Obrigatória:**
   - Consultas de listagem usam `take` explícito e paginação validada na borda via Zod (`MAX_PAGE_LIMIT`).
4. **Índices Cirúrgicos e Índices Parciais:**
   - Em índices compostos (`[trainerId, revokedAt, expiresAt]`), colunas de igualdade precedem colunas de faixa/ordenação.
   - Índice parcial dedicado na tabela `OutboxEvent` exclusivamente para eventos pendentes:
     ```sql
     CREATE INDEX idx_outbox_pending
       ON "OutboxEvent" ("createdAt" ASC)
       WHERE "status" = 'PENDING';
     ```
5. **Transações Ultracurtas e Prevenção de Deadlocks:**
   - Chamadas à PokéAPI ou publicações no Kafka **nunca ocorrem dentro de `prisma.$transaction()`**. A transação grava as entidades locais + o registro em `OutboxEvent` e faz commit imediato.
   - Reordenações múltiplas de slots (`PATCH /api/v1/pokedex/slots/swap`) atualizam de forma atômica em transação ACID.

---

## 5. Migrations Aplicadas (`8` migrations)

1. `20261118073124_init_pokeverse_schema` — tabelas iniciais e índice parcial `idx_outbox_pending`.
2. `20261118082535_iam_enterprise_foundation` — `Trainer` com `passwordHash` opcional, `emailVerifiedAt`, 2FA TOTP, `MfaBackupCode`, `TrainerOAuthAccount` e `TrainerPasskey`.
3. `20261123080000_onda4_rbac_and_audit_log` — enum `TrainerRole`, coluna `Trainer.role`, tabela `AuditLog` e trigger SQL `prevent_audit_log_mutation()` (*append-only* imutável).
4. `20261127120000_add_character_creation_core` — criação histórica de tabelas de personagem (removidas posteriormente na separação do `covenant`).
5. `20261201120000_add_devkit_rag_knowledge` — criação histórica de base vetorial de devkit com guard `DO $$ ... EXCEPTION WHEN OTHERS` para compatibilidade com PostgreSQL padrão (removida na separação).
6. `20261201150000_add_mfa_totp_enabled_at` — campo auxiliar `mfaTotpEnabledAt` em transição de 2FA.
7. `20261201180000_remove_game_modules` — remoção das tabelas de personagem/devkit na extração do repositório `covenant`.
8. `20261201200000_simplify_pokedex_only_schema` — remoção definitiva das tabelas/enums residuais de jogo (`ArcadeConsole`, `BattleMode`, `BattleStatus`, `PokemonTeam`, `PokemonTeamMember`, `ArcadeRom`, `ArcadeSaveState`, `MinigameScore`, `BattleMatch`) e das colunas `avatarConfig`, `lastMapId`, `lastX`, `lastY`, `badgesCount`, `eloRating` de `Trainer`.

> **Expurgo temporal ativo:** limpeza periódica de `RefreshToken` expirados/revogados e `OutboxEvent` publicados roda a cada `6h` via `SessionManagementService` (`AuditLog` é preservado integralmente).
