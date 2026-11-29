CREATE TYPE "DevkitThreadStatus" AS ENUM ('IDLE', 'AWAITING_APPROVAL', 'COMPLETED', 'REJECTED', 'FAILED');

CREATE TABLE "DevkitAgentThread" (
    "id" UUID NOT NULL,
    "trainerId" UUID NOT NULL,
    "title" VARCHAR(120) NOT NULL,
    "status" "DevkitThreadStatus" NOT NULL DEFAULT 'IDLE',
    "provider" VARCHAR(32) NOT NULL DEFAULT 'deterministic-fallback',
    "modelName" VARCHAR(80) NOT NULL DEFAULT 'gemini-2.5-flash',
    "promptVersion" VARCHAR(40) NOT NULL DEFAULT 'devkit-graph-v1',
    "lastNode" VARCHAR(64),
    "totalTokensUsed" INTEGER NOT NULL DEFAULT 0,
    "pendingApproval" JSONB,
    "messages" JSONB NOT NULL DEFAULT '[]',
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "DevkitAgentThread_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "DevkitAgentThread_trainerId_updatedAt_id_idx" ON "DevkitAgentThread"("trainerId", "updatedAt" DESC, "id");

ALTER TABLE "DevkitAgentThread" ADD CONSTRAINT "DevkitAgentThread_trainerId_fkey" FOREIGN KEY ("trainerId") REFERENCES "Trainer"("id") ON DELETE CASCADE ON UPDATE CASCADE;
