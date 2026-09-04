export interface DocumentInfo {
  id: string;
  title: string;
  source_type: string;
  source_url?: string;
  metadata?: Record<string, unknown>;
  created_at: string;
  chunks_count: number;
}

export interface ChunkInfo {
  id: string;
  document_id: string;
  content: string;
  chunk_index: number;
  page_number: number | null;
}

export interface SourceDocument {
  doc_ref: string;
  document_id: string;
  title: string;
  source_type: string;
  relevance_score: number;
  snippet: string;
}

export interface TraceLog {
  timestamp: string;
  level: string;
  message: string;
}

export interface CitationData {
  ref: string;
  title: string;
  document_id: string;
}

export interface ChatMetadata {
  type: 'metadata';
  sources: SourceDocument[];
  trace_logs: TraceLog[];
  citations: CitationData[];
}

export interface HighlightedChunk {
  chunk_id: string;
  document_id: string;
  content: string;
  page_number: number | null;
}
