'use client';

import React, { useState, useEffect, useCallback } from 'react';
import Header from '@/components/Header';
import DocumentViewer from '@/components/DocumentViewer';
import ChatPanel from '@/components/ChatPanel';
import { fetchDocumentContent, fetchDocuments } from '@/lib/api';
import { HighlightedChunk, CitationData, ChunkInfo, DocumentInfo } from '@/types';

export default function HomePage() {
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [documentContent, setDocumentContent] = useState<string | null>(null);
  const [documentTitle, setDocumentTitle] = useState<string | null>(null);
  const [highlightedChunks, setHighlightedChunks] = useState<HighlightedChunk[]>([]);
  const [activeCitation, setActiveCitation] = useState<CitationData | null>(null);
  const [documents, setDocuments] = useState<DocumentInfo[]>([]);

  // Load the knowledge base whenever the Ask AI page is opened. This makes
  // documents ingested on the Knowledge Base page immediately available here.
  useEffect(() => {
    let cancelled = false;

    async function loadDocuments() {
      try {
        const docs = await fetchDocuments();
        if (cancelled) return;

        setDocuments(docs);
        setSelectedDocumentId((currentId) => currentId ?? docs[0]?.id ?? null);
      } catch (err) {
        // Chat remains usable if the document list cannot be loaded; the
        // document viewer will show its normal empty state instead.
        console.error('Failed to load document list:', err);
      }
    }

    loadDocuments();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const docId = selectedDocumentId;

    if (!docId) {
      setDocumentContent(null);
      setDocumentTitle(null);
      setHighlightedChunks([]);
      return;
    }

    let cancelled = false;

    async function loadDocument() {
      try {
        const data = await fetchDocumentContent(docId!);
        if (cancelled) return;

        const sortedChunks = [...data.chunks].sort((a, b) => a.chunk_index - b.chunk_index);
        const fullText = sortedChunks.map((c: ChunkInfo) => c.content).join('\n\n');

        setDocumentContent(fullText);
        setDocumentTitle(data.document.title);
      } catch (err) {
        console.error('Failed to load document:', err);
        if (!cancelled) {
          setDocumentContent('Failed to load document content.');
          setDocumentTitle('Error');
        }
      }
    }

    loadDocument();

    return () => {
      cancelled = true;
    };
  }, [selectedDocumentId]);

  const handleDocumentSelect = useCallback((documentId: string) => {
    setSelectedDocumentId(documentId);
    setHighlightedChunks([]);
    setActiveCitation(null);
  }, []);

  return (
    <div className="h-screen flex flex-col bg-navy overflow-hidden">
      <Header />
      <div className="flex-1 flex h-[calc(100vh-4rem)]">
        <div className="w-1/2 p-4 overflow-hidden">
          <div className="h-full flex flex-col gap-3">
            <label className="sr-only" htmlFor="document-selector">Knowledge base document</label>
            <select
              id="document-selector"
              value={selectedDocumentId ?? ''}
              onChange={(event) => handleDocumentSelect(event.target.value)}
              disabled={documents.length === 0}
              className="w-full shrink-0 bg-slate-dark border border-slate-700 rounded-lg px-3 py-2.5 text-sm text-gray-200 disabled:text-gray-500 focus:outline-none focus:border-accent-blue"
            >
              {documents.length === 0 ? (
                <option value="">No documents in the knowledge base</option>
              ) : (
                documents.map((document) => (
                  <option key={document.id} value={document.id}>{document.title}</option>
                ))
              )}
            </select>
            <div className="min-h-0 flex-1">
              <DocumentViewer
                documentContent={documentContent}
                documentTitle={documentTitle}
                highlightedChunks={highlightedChunks}
                activeCitation={activeCitation}
              />
            </div>
          </div>
        </div>
        <div className="w-1/2 p-4 border-l border-slate-700 overflow-hidden">
          <ChatPanel onDocumentSelect={handleDocumentSelect} />
        </div>
      </div>
    </div>
  );
}
