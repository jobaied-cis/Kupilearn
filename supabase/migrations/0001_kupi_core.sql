-- Kupi core schema for Supabase (PostgreSQL + pgvector).
-- Apply with the Supabase CLI (`supabase db push`) or the Supabase MCP server.
-- Learner data uses pseudonymous ids only (no names, phones or addresses).

CREATE EXTENSION IF NOT EXISTS vector;

-- Relational: learners, sessions, activities, milestones -------------------
CREATE TABLE IF NOT EXISTS learners (
  id TEXT PRIMARY KEY CHECK (id ~ '^[A-Za-z0-9_-]{3,64}$'),
  class_level INT NOT NULL CHECK (class_level BETWEEN 6 AND 10),
  preferred_language TEXT NOT NULL DEFAULT 'bn' CHECK (preferred_language IN ('bn', 'en', 'mixed')),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS learning_sessions (
  id TEXT PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL,
  goal TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'ended')),
  progress REAL NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 1),
  summary TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  ended_at TIMESTAMPTZ
);

CREATE TABLE IF NOT EXISTS learning_records (
  id BIGSERIAL PRIMARY KEY,
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  topic_id TEXT NOT NULL,
  activity TEXT NOT NULL CHECK (activity IN ('lesson', 'practice', 'quiz', 'game', 'interactive', 'homework')),
  score REAL NOT NULL CHECK (score BETWEEN 0 AND 1),
  duration_sec INT NOT NULL DEFAULT 0,
  occurred_on DATE NOT NULL,
  source TEXT NOT NULL DEFAULT 'app'
);
CREATE INDEX IF NOT EXISTS learning_records_learner_topic ON learning_records (learner_id, topic_id);

CREATE TABLE IF NOT EXISTS learning_milestones (
  learner_id TEXT NOT NULL REFERENCES learners(id) ON DELETE CASCADE,
  milestone_id TEXT NOT NULL,
  title TEXT NOT NULL,
  topic_id TEXT,
  status TEXT NOT NULL CHECK (status IN ('not_started', 'in_progress', 'achieved')),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  PRIMARY KEY (learner_id, milestone_id)
);

-- Vector DB: curriculum chunks for RAG --------------------------------------
CREATE TABLE IF NOT EXISTS rag_chunks (
  id TEXT PRIMARY KEY,
  text TEXT NOT NULL,
  class_level INT NOT NULL,
  subject TEXT NOT NULL,
  chapter_id TEXT NOT NULL DEFAULT '',
  chapter_title TEXT NOT NULL DEFAULT '',
  embedding vector(256),
  embedding_model TEXT NOT NULL DEFAULT 'local:hash-tf-256'
);
CREATE INDEX IF NOT EXISTS rag_chunks_embedding_hnsw ON rag_chunks USING hnsw (embedding vector_cosine_ops);
CREATE INDEX IF NOT EXISTS rag_chunks_text_fts ON rag_chunks USING gin (to_tsvector('simple', text));

-- Cosine similarity search used by SupabasePgVectorStore (src/lib/rag/vector-store.ts).
CREATE OR REPLACE FUNCTION match_rag_chunks(query_embedding vector(256), match_count INT DEFAULT 10, filter_class_level INT DEFAULT NULL)
RETURNS TABLE (id TEXT, chapter_id TEXT, class_level INT, similarity FLOAT)
LANGUAGE sql STABLE AS $$
  SELECT c.id, c.chapter_id, c.class_level, 1 - (c.embedding <=> query_embedding) AS similarity
  FROM rag_chunks c
  WHERE filter_class_level IS NULL OR c.class_level = filter_class_level
  ORDER BY c.embedding <=> query_embedding
  LIMIT match_count;
$$;

-- Row Level Security: the anon key can read curriculum chunks only.
ALTER TABLE learners ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE learning_milestones ENABLE ROW LEVEL SECURITY;
ALTER TABLE rag_chunks ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS rag_chunks_public_read ON rag_chunks;
CREATE POLICY rag_chunks_public_read ON rag_chunks FOR SELECT USING (true);
