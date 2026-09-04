import { DocumentInfo, ChunkInfo } from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function fetchDocuments(): Promise<DocumentInfo[]> {
  const response = await fetch(`${API_URL}/api/documents`);
  if (!response.ok) {
    throw new Error(`Failed to fetch documents: ${response.statusText}`);
  }
  return response.json();
}

export async function fetchDocumentContent(
  id: string
): Promise<{ document: DocumentInfo; chunks: ChunkInfo[] }> {
  const response = await fetch(`${API_URL}/api/documents/${id}/content`);
  if (!response.ok) {
    throw new Error(`Failed to fetch document content: ${response.statusText}`);
  }
  return response.json();
}

export async function ingestDocument(formData: FormData): Promise<unknown> {
  const response = await fetch(`${API_URL}/api/ingest`, {
    method: 'POST',
    body: formData,
  });
  if (!response.ok) {
    throw new Error(`Failed to ingest document: ${response.statusText}`);
  }
  return response.json();
}
