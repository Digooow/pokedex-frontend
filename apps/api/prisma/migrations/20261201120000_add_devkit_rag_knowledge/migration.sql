CREATE TABLE "DevkitKnowledgeChunk" (
    "id" UUID NOT NULL,
    "sourcePath" VARCHAR(200) NOT NULL,
    "title" VARCHAR(160) NOT NULL,
    "section" VARCHAR(160) NOT NULL,
    "chunkIndex" SMALLINT NOT NULL,
    "content" TEXT NOT NULL,
    "contentHash" CHAR(64) NOT NULL,
    "embeddingModel" VARCHAR(64) NOT NULL,
    "embedding" DOUBLE PRECISION[] NOT NULL DEFAULT ARRAY[]::DOUBLE PRECISION[],
    "createdAt" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMPTZ(6) NOT NULL,

    CONSTRAINT "DevkitKnowledgeChunk_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "DevkitKnowledgeChunk_sourcePath_chunkIndex_key" ON "DevkitKnowledgeChunk"("sourcePath", "chunkIndex");
CREATE INDEX "DevkitKnowledgeChunk_sourcePath_idx" ON "DevkitKnowledgeChunk"("sourcePath");

CREATE INDEX "DevkitKnowledgeChunk_fts_idx"
  ON "DevkitKnowledgeChunk"
  USING GIN (to_tsvector('simple', coalesce("title", '') || ' ' || coalesce("section", '') || ' ' || coalesce("content", '')));

DO $$
BEGIN
  CREATE EXTENSION IF NOT EXISTS vector;
  ALTER TABLE "DevkitKnowledgeChunk" ADD COLUMN IF NOT EXISTS "embeddingVec" vector(768);
  CREATE INDEX IF NOT EXISTS "DevkitKnowledgeChunk_vec_hnsw_idx"
    ON "DevkitKnowledgeChunk"
    USING hnsw ("embeddingVec" vector_cosine_ops);
EXCEPTION
  WHEN OTHERS THEN
    NULL;
END $$;
