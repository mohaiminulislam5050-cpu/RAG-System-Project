-- ============================================
-- Ask My Doc System - Database Schema
-- ============================================
-- Run this in your Supabase SQL Editor
-- https://supabase.com/dashboard/project/_/sql

-- Enable pgvector extension
CREATE EXTENSION IF NOT EXISTS vector;

-- Documents table
CREATE TABLE IF NOT EXISTS documents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL,
    source_type TEXT NOT NULL CHECK (source_type IN ('pdf', 'markdown', 'web')),
    source_url TEXT,
    content TEXT NOT NULL,
    metadata JSONB DEFAULT '{}',
    created_at TIMESTAMPTZ DEFAULT NOW()
);

-- Chunks table
CREATE TABLE IF NOT EXISTS chunks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    document_id UUID NOT NULL REFERENCES documents(id) ON DELETE CASCADE,
    content TEXT NOT NULL,
    chunk_index INTEGER NOT NULL,
    page_number INTEGER
);

-- Embeddings from nomic-embed-text (768 dimensions)
CREATE TABLE IF NOT EXISTS embeddings_nomic (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL REFERENCES chunks(id) ON DELETE CASCADE,
    embedding VECTOR(768) NOT NULL
);

-- Embeddings from bge-m3 (1024 dimensions)
CREATE TABLE IF NOT EXISTS embeddings_bge (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    chunk_id UUID NOT NULL REFERENCES chunks(id) ON DELETE CASCADE,
    embedding VECTOR(1024) NOT NULL
);

-- Indexes for faster similarity search
CREATE INDEX IF NOT EXISTS idx_embeddings_nomic_chunk ON embeddings_nomic(chunk_id);
CREATE INDEX IF NOT EXISTS idx_embeddings_bge_chunk ON embeddings_bge(chunk_id);
CREATE INDEX IF NOT EXISTS idx_chunks_document ON chunks(document_id);
CREATE INDEX IF NOT EXISTS idx_documents_created ON documents(created_at);

-- HNSW index for approximate nearest neighbor search (nomic)
CREATE INDEX IF NOT EXISTS idx_embeddings_nomic_hnsw
    ON embeddings_nomic
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- HNSW index for approximate nearest neighbor search (bge)
CREATE INDEX IF NOT EXISTS idx_embeddings_bge_hnsw
    ON embeddings_bge
    USING hnsw (embedding vector_cosine_ops)
    WITH (m = 16, ef_construction = 64);

-- Row Level Security (optional - enable if you add auth later)
-- ALTER TABLE documents ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE chunks ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE embeddings_nomic ENABLE ROW LEVEL SECURITY;
-- ALTER TABLE embeddings_bge ENABLE ROW LEVEL SECURITY;

-- ============================================
-- Vector Search RPC Functions for RAG Pipeline
-- ============================================

-- Function: match_documents_nomic
CREATE OR REPLACE FUNCTION match_documents_nomic(query_embedding VECTOR(768), match_count INT)
RETURNS TABLE(chunk_id UUID, document_id UUID, content TEXT, chunk_index INT, page_number INT, title TEXT, source_type TEXT, similarity FLOAT) AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.id AS chunk_id,
        c.document_id,
        c.content,
        c.chunk_index,
        c.page_number,
        d.title,
        d.source_type,
        1 - (e.embedding <=> query_embedding) AS similarity
    FROM embeddings_nomic e
    JOIN chunks c ON e.chunk_id = c.id
    JOIN documents d ON c.document_id = d.id
    ORDER BY e.embedding <=> query_embedding
    LIMIT match_count;
END;
$$ LANGUAGE plpgsql;

-- Function: match_documents_bge
CREATE OR REPLACE FUNCTION match_documents_bge(query_embedding VECTOR(1024), match_count INT)
RETURNS TABLE(chunk_id UUID, document_id UUID, content TEXT, chunk_index INT, page_number INT, title TEXT, source_type TEXT, similarity FLOAT) AS $$
BEGIN
    RETURN QUERY
    SELECT
        c.id AS chunk_id,
        c.document_id,
        c.content,
        c.chunk_index,
        c.page_number,
        d.title,
        d.source_type,
        1 - (e.embedding <=> query_embedding) AS similarity
    FROM embeddings_bge e
    JOIN chunks c ON e.chunk_id = c.id
    JOIN documents d ON c.document_id = d.id
    ORDER BY e.embedding <=> query_embedding
    LIMIT match_count;
END;
$$ LANGUAGE plpgsql;
