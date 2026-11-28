import { DocumentInfo, ChunkInfo } from '@/types';

const API_URL = process.env.NEXT_PUBLIC_API_URL || 'http://localhost:8000';

export async function fetchDocuments(): Promise<DocumentInfo[]> {
  const response = await fetch(`${API_URL}/api/documents`);
  if (!response.ok) {
    throw new Error(`Failed to fetch documents: ${response.statusText}`);
  }
  return response.json();
}

export async function deleteDocument(id: string): Promise<void> {
  const response = await fetch(`${API_URL}/api/documents/${encodeURIComponent(id)}`, {
    method: 'DELETE',
  });
  if (!response.ok) {
    let detail = response.statusText;
    try {
      const body = await response.json();
      if (typeof body.detail === 'string') detail = body.detail;
    } catch {
      // Use the HTTP status text when the server didn't return JSON.
    }
    throw new Error(`Failed to delete document (${response.status}): ${detail}`);
  }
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
    let detail = response.statusText;
    try {
      const body = await response.json();
      if (typeof body.detail === 'string') {
        detail = body.detail;
      } else if (body.detail) {
        detail = JSON.stringify(body.detail);
      } else if (typeof body.message === 'string') {
        detail = body.message;
      }
    } catch {
      // Fall back to the HTTP status text if the server didn't return JSON.
    }
    throw new Error(`Failed to ingest document (${response.status}): ${detail}`);
  }
  return response.json();
}
