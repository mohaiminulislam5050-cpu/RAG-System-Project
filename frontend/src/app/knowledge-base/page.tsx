'use client';

import React, { useState, useEffect, useRef, useCallback } from 'react';
import Header from '@/components/Header';
import { useUploadState, UploadTab } from '@/components/UploadStateProvider';
import { deleteDocument, fetchDocuments, ingestDocument } from '@/lib/api';
import { DocumentInfo } from '@/types';

// Source type badge colors
const TYPE_COLORS: Record<string, string> = {
  pdf: 'bg-red-500/20 text-red-400',
  markdown: 'bg-blue-500/20 text-blue-400',
  web: 'bg-green-500/20 text-green-400',
};

// Upload tab options
const TABS: UploadTab[] = ['PDF File', 'Markdown File', 'Web Page'];

export default function KnowledgeBasePage() {
  // Upload state
  const {
    activeTab,
    setActiveTab,
    url,
    setUrl,
    selectedFile,
    setSelectedFile,
    customTitle,
    setCustomTitle,
    isUploading,
    setIsUploading,
    uploadResult,
    setUploadResult,
  } = useUploadState();

  // Document list state
  const [documents, setDocuments] = useState<DocumentInfo[]>([]);
  const [isLoadingDocs, setIsLoadingDocs] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [deletingDocumentId, setDeletingDocumentId] = useState<string | null>(null);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch documents on mount
  const loadDocuments = useCallback(async () => {
    setIsLoadingDocs(true);
    setError(null);
    try {
      const docs = await fetchDocuments();
      setDocuments(docs);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load documents';
      setError(message);
    } finally {
      setIsLoadingDocs(false);
    }
  }, []);

  useEffect(() => {
    loadDocuments();
  }, [loadDocuments]);

  async function handleDelete(doc: DocumentInfo) {
    if (!window.confirm(`Delete "${doc.title}" and all its indexed chunks?`)) return;

    setDeletingDocumentId(doc.id);
    setDeleteError(null);
    try {
      await deleteDocument(doc.id);
      setDocuments((current) => current.filter((item) => item.id !== doc.id));
    } catch (err: unknown) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete document');
    } finally {
      setDeletingDocumentId(null);
    }
  }

  // Handle file selection
  function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0] || null;
    setSelectedFile(file);
    if (file && !customTitle) {
      setCustomTitle(file.name.replace(/\.[^/.]+$/, ''));
    }
  }

  // Handle upload/ingest
  async function handleIngest(e: React.FormEvent) {
    e.preventDefault();
    if (isUploading) return;

    setIsUploading(true);
    setUploadResult(null);

    try {
      const formData = new FormData();

      if (activeTab === 'Web Page') {
        if (!url.trim()) {
          setUploadResult({ success: false, message: 'Please enter a URL' });
          setIsUploading(false);
          return;
        }
        formData.append('source_type', 'web');
        formData.append('url', url.trim());
        if (customTitle.trim()) formData.append('title', customTitle.trim());
      } else if (activeTab === 'PDF File') {
        if (!selectedFile) {
          setUploadResult({ success: false, message: 'Please select a PDF file' });
          setIsUploading(false);
          return;
        }
        formData.append('source_type', 'pdf');
        formData.append('file', selectedFile);
        if (customTitle.trim()) formData.append('title', customTitle.trim());
      } else {
        if (!selectedFile) {
          setUploadResult({ success: false, message: 'Please select a Markdown file' });
          setIsUploading(false);
          return;
        }
        formData.append('source_type', 'markdown');
        formData.append('file', selectedFile);
        if (customTitle.trim()) formData.append('title', customTitle.trim());
      }

      const result = await ingestDocument(formData);
      const data = result as { document_id?: string; title?: string; chunks_count?: number; status?: string; error?: string };

      if (data.error) {
        setUploadResult({ success: false, message: data.error });
      } else {
        setUploadResult({
          success: true,
          message: `Successfully ingested "${data.title || customTitle || 'Document'}" with ${data.chunks_count || 0} chunks.`,
        });
        // Reset form
        setSelectedFile(null);
        setUrl('');
        setCustomTitle('');
        if (fileInputRef.current) fileInputRef.current.value = '';
        // Reload document list
        loadDocuments();
      }
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Upload failed';
      setUploadResult({ success: false, message });
    } finally {
      setIsUploading(false);
    }
  }

  // Format date
  function formatDate(dateStr: string): string {
    return new Date(dateStr).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  }

  return (
    <div className="h-screen flex flex-col bg-navy overflow-hidden">
      <Header />

      <div className="flex-1 overflow-y-auto p-6">
        <div className="max-w-5xl mx-auto">
          {/* Page Title */}
          <div className="mb-6">
            <h1 className="text-2xl font-semibold text-white">Knowledge Base</h1>
            <p className="text-gray-400 mt-1">Upload and manage your documents for RAG queries</p>
          </div>

          {/* Ingest Section */}
          <div className="bg-slate-dark rounded-xl border border-slate-700 p-6 mb-6">
            {/* Tab Selector */}
            <div className="flex gap-2 mb-5">
              {TABS.map((tab) => (
                <button
                  key={tab}
                  onClick={() => {
                    setActiveTab(tab);
                    setUploadResult(null);
                    setSelectedFile(null);
                    setUrl('');
                    setCustomTitle('');
                  }}
                  className={`px-4 py-2 rounded-lg text-sm font-medium transition-colors ${
                    activeTab === tab
                      ? 'bg-accent-blue text-white'
                      : 'bg-slate-card text-gray-400 hover:text-gray-300'
                  }`}
                >
                  {tab}
                </button>
              ))}
            </div>

            {/* Upload Form */}
            <form onSubmit={handleIngest} className="space-y-4">
              {/* Title Input */}
              <div>
                <label className="block text-sm font-medium text-gray-300 mb-1.5">
                  Title <span className="text-gray-500 font-normal">(optional)</span>
                </label>
                <input
                  type="text"
                  value={customTitle}
                  onChange={(e) => setCustomTitle(e.target.value)}
                  placeholder={
                    activeTab === 'Web Page'
                      ? 'Auto-detected from page'
                      : 'Auto-detected from filename'
                  }
                  className="w-full bg-slate-card border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-accent-blue focus:ring-1 focus:ring-accent-blue"
                />
              </div>

              {/* File or URL Input */}
              {activeTab === 'Web Page' ? (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    Web Page URL
                  </label>
                  <input
                    type="url"
                    value={url}
                    onChange={(e) => setUrl(e.target.value)}
                    placeholder="https://example.com/article"
                    required
                    className="w-full bg-slate-card border border-slate-600 rounded-lg px-4 py-2.5 text-white placeholder-gray-500 text-sm focus:outline-none focus:border-accent-blue focus:ring-1 focus:ring-accent-blue"
                  />
                </div>
              ) : (
                <div>
                  <label className="block text-sm font-medium text-gray-300 mb-1.5">
                    {activeTab === 'PDF File' ? 'Select PDF File' : 'Select Markdown File'}
                  </label>
                  <div
                    onClick={() => fileInputRef.current?.click()}
                    className="w-full border-2 border-dashed border-slate-600 rounded-lg p-6 text-center cursor-pointer hover:border-accent-blue/50 transition-colors"
                  >
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept={activeTab === 'PDF File' ? '.pdf' : '.md,.markdown,.txt'}
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    {selectedFile ? (
                      <div className="flex items-center justify-center gap-3">
                        <svg className="w-5 h-5 text-accent-blue" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
                        </svg>
                        <span className="text-white text-sm font-medium">{selectedFile.name}</span>
                        <span className="text-gray-500 text-xs">({(selectedFile.size / 1024).toFixed(1)} KB)</span>
                      </div>
                    ) : (
                      <>
                        <svg className="w-8 h-8 text-gray-500 mx-auto mb-2" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1.5}>
                          <path strokeLinecap="round" strokeLinejoin="round" d="M12 16v-8m0 0l-3 3m3-3l3 3M3 16.5v2.25A2.25 2.25 0 005.25 21h13.5A2.25 2.25 0 0021 18.75V16.5" />
                        </svg>
                        <p className="text-gray-400 text-sm">
                          Click to select a {activeTab === 'PDF File' ? 'PDF' : 'Markdown'} file
                        </p>
                        <p className="text-gray-600 text-xs mt-1">
                          {activeTab === 'PDF File' ? '.pdf files only' : '.md, .markdown, .txt files'}
                        </p>
                      </>
                    )}
                  </div>
                </div>
              )}

              {/* Submit Button */}
              <button
                type="submit"
                disabled={isUploading}
                className="w-full bg-accent-blue hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed text-white font-medium py-2.5 px-4 rounded-lg transition-colors flex items-center justify-center gap-2"
              >
                {isUploading ? (
                  <>
                    <svg className="animate-spin h-4 w-4" viewBox="0 0 24 24">
                      <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                      <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                    </svg>
                    Ingesting & Embedding...
                  </>
                ) : (
                  <>
                    <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                      <path strokeLinecap="round" strokeLinejoin="round" d="M12 16V4m0 0l-4 4m4-4l4 4" />
                    </svg>
                    Ingest Document
                  </>
                )}
              </button>
            </form>

            {/* Upload Result Message */}
            {uploadResult && (
              <div
                className={`mt-4 p-3 rounded-lg text-sm flex items-center gap-2 ${
                  uploadResult.success
                    ? 'bg-green-500/10 border border-green-500/30 text-green-400'
                    : 'bg-red-500/10 border border-red-500/30 text-red-400'
                }`}
              >
                {uploadResult.success ? (
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                  </svg>
                ) : (
                  <svg className="w-4 h-4 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                    <path strokeLinecap="round" strokeLinejoin="round" d="M12 9v2m0 4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                )}
                {uploadResult.message}
              </div>
            )}
          </div>

          {/* Documents List */}
          <div className="bg-slate-dark rounded-xl border border-slate-700 p-6">
            <div className="flex items-center justify-between mb-4">
              <h2 className="text-lg font-semibold text-white">Ingested Documents</h2>
              <button
                onClick={loadDocuments}
                disabled={isLoadingDocs}
                className="text-gray-400 hover:text-white text-sm flex items-center gap-1.5 transition-colors disabled:opacity-50"
              >
                <svg className={`w-4 h-4 ${isLoadingDocs ? 'animate-spin' : ''}`} fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15" />
                </svg>
                Refresh
              </button>
            </div>

            {deleteError && (
              <p role="alert" className="mb-3 text-sm text-red-400">{deleteError}</p>
            )}

            {isLoadingDocs ? (
              <div className="flex items-center justify-center py-12">
                <svg className="animate-spin h-6 w-6 text-accent-blue" viewBox="0 0 24 24">
                  <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" fill="none" />
                  <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                </svg>
                <span className="ml-3 text-gray-400 text-sm">Loading documents...</span>
              </div>
            ) : error ? (
              <div className="text-center py-12">
                <p className="text-red-400 text-sm">{error}</p>
                <p className="text-gray-500 text-xs mt-1">Make sure the backend is running and reachable</p>
              </div>
            ) : documents.length === 0 ? (
              <div className="text-center py-12">
                <svg className="w-12 h-12 text-gray-600 mx-auto mb-3" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={1}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M20 13V6a2 2 0 00-2-2H6a2 2 0 00-2 2v7m16 0v5a2 2 0 01-2 2H6a2 2 0 01-2-2v-5m16 0h-2.586a1 1 0 00-.707.293l-2.414 2.414a1 1 0 01-.707.293h-3.172a1 1 0 01-.707-.293l-2.414-2.414A1 1 0 006.586 13H4" />
                </svg>
                <p className="text-gray-400 text-sm">No documents ingested yet</p>
                <p className="text-gray-600 text-xs mt-1">Upload a PDF, Markdown file, or web page above</p>
              </div>
            ) : (
              <div className="space-y-2">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="flex items-center justify-between p-3 bg-slate-card rounded-lg hover:bg-slate-card/80 transition-colors"
                  >
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      {/* File Icon */}
                      <div className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 ${
                        doc.source_type === 'pdf'
                          ? 'bg-red-500/20'
                          : doc.source_type === 'markdown'
                          ? 'bg-blue-500/20'
                          : 'bg-green-500/20'
                      }`}>
                        {doc.source_type === 'pdf' ? (
                          <svg className="w-4 h-4 text-red-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 21h10a2 2 0 002-2V9.414a1 1 0 00-.293-.707l-5.414-5.414A1 1 0 0012.586 3H7a2 2 0 00-2 2v14a2 2 0 002 2z" />
                          </svg>
                        ) : doc.source_type === 'markdown' ? (
                          <svg className="w-4 h-4 text-blue-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z" />
                          </svg>
                        ) : (
                          <svg className="w-4 h-4 text-green-400" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M21 12a9 9 0 01-9 9m9-9a9 9 0 00-9-9m9 9H3m9 9a9 9 0 01-9-9m9 9c1.657 0 3-4.03 3-9s-1.343-9-3-9m0 18c-1.657 0-3-4.03-3-9s1.343-9 3-9" />
                          </svg>
                        )}
                      </div>
                      {/* Document Info */}
                      <div className="min-w-0 flex-1">
                        <p className="text-white text-sm font-medium truncate">{doc.title}</p>
                        <p className="text-gray-500 text-xs mt-0.5">{formatDate(doc.created_at)}</p>
                      </div>
                    </div>
                    {/* Meta Info */}
                    <div className="flex items-center gap-3 shrink-0 ml-4">
                      <span className={`px-2 py-0.5 rounded text-xs font-medium ${TYPE_COLORS[doc.source_type] || 'bg-gray-500/20 text-gray-400'}`}>
                        {doc.source_type.toUpperCase()}
                      </span>
                      <span className="text-gray-500 text-xs font-mono">
                        {doc.chunks_count} chunks
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDelete(doc)}
                        disabled={deletingDocumentId !== null}
                        aria-label={`Delete ${doc.title}`}
                        title="Delete document"
                        className="rounded-md p-2 text-gray-400 hover:bg-red-500/10 hover:text-red-400 disabled:opacity-50 disabled:cursor-not-allowed transition-colors"
                      >
                        {deletingDocumentId === doc.id ? (
                          <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
                            <circle className="opacity-25" cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="4" />
                            <path className="opacity-75" fill="currentColor" d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4z" />
                          </svg>
                        ) : (
                          <svg className="h-4 w-4" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                            <path strokeLinecap="round" strokeLinejoin="round" d="M6 7h12m-10 0V5h8v2m-9 0 1 13h8l1-13M10 11v5m4-5v5" />
                          </svg>
                        )}
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
