'use client';

import React, { useEffect, useRef, useMemo } from 'react';
import { HighlightedChunk, CitationData } from '@/types';

interface DocumentViewerProps {
  documentContent: string | null;
  documentTitle: string | null;
  highlightedChunks: HighlightedChunk[];
  activeCitation: CitationData | null;
}

/**
 * Builds highlighted HTML from document content and highlighted chunks.
 * Alternates between green and yellow highlights for each chunk.
 */
function buildHighlightedContent(
  content: string,
  chunks: HighlightedChunk[]
): React.ReactNode[] {
  if (chunks.length === 0) {
    return [<span key="raw">{content}</span>];
  }

  // Collect all highlight positions (earliest char match for each chunk)
  const highlights: Array<{
    start: number;
    end: number;
    chunkIdx: number;
    className: string;
  }> = [];

  const usedRanges: Array<[number, number]> = [];

  chunks.forEach((chunk, idx) => {
    const searchContent = chunk.content.trim();
    if (!searchContent) return;

    // Try to find the chunk text in the document
    // Use the first ~80 chars for a shorter match window
    const needle = searchContent.length > 80 ? searchContent.slice(0, 80) : searchContent;
    let pos = content.indexOf(needle);

    // If not found, try the last 80 chars
    if (pos === -1 && searchContent.length > 80) {
      const altNeedle = searchContent.slice(-80);
      pos = content.indexOf(altNeedle);
      if (pos !== -1) {
        pos = Math.max(0, pos - 40);
      }
    }

    // If still not found, try whole chunk
    if (pos === -1) {
      pos = content.indexOf(searchContent);
    }

    if (pos === -1) return;

    const end = Math.min(pos + searchContent.length, content.length);

    // Check overlap with already-used ranges
    const overlaps = usedRanges.some(
      ([rs, re]) => pos < re && end > rs
    );
    if (overlaps) return;

    usedRanges.push([pos, end]);
    highlights.push({
      start: pos,
      end,
      chunkIdx: idx,
      className: idx % 2 === 0 ? 'highlight-green' : 'highlight-yellow',
    });
  });

  if (highlights.length === 0) {
    return [<span key="raw">{content}</span>];
  }

  // Sort by start position
  highlights.sort((a, b) => a.start - b.start);

  // Build segments
  const segments: React.ReactNode[] = [];
  let lastEnd = 0;

  highlights.forEach((h, i) => {
    // Text before this highlight
    if (h.start > lastEnd) {
      segments.push(
        <span key={`text-${i}`}>{content.slice(lastEnd, h.start)}</span>
      );
    }
    // Highlighted text
    segments.push(
      <span
        key={`hl-${i}`}
        className={h.className}
        data-chunk-id={h.chunkIdx}
      >
        {content.slice(h.start, h.end)}
      </span>
    );
    lastEnd = h.end;
  });

  // Remaining text
  if (lastEnd < content.length) {
    segments.push(
      <span key="text-end">{content.slice(lastEnd)}</span>
    );
  }

  return segments;
}

export default function DocumentViewer({
  documentContent,
  documentTitle,
  highlightedChunks,
  activeCitation,
}: DocumentViewerProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  const highlightedRef = useRef<HTMLDivElement>(null);

  // Scroll to highlighted section when activeCitation changes
  useEffect(() => {
    if (highlightedRef.current && activeCitation) {
      const firstHighlight = highlightedRef.current.querySelector('[data-chunk-id]');
      if (firstHighlight) {
        firstHighlight.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }
  }, [activeCitation, documentContent]);

  const renderedContent = useMemo(() => {
    if (!documentContent) return null;
    return buildHighlightedContent(documentContent, highlightedChunks);
  }, [documentContent, highlightedChunks]);

  // Empty state
  if (!documentContent) {
    return (
      <div
        ref={containerRef}
        className="h-full flex flex-col items-center justify-center text-gray-500"
      >
        <svg
          width="64"
          height="64"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1"
          strokeLinecap="round"
          strokeLinejoin="round"
          className="mb-4 opacity-40"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
          <line x1="16" y1="13" x2="8" y2="13" />
          <line x1="16" y1="17" x2="8" y2="17" />
          <polyline points="10 9 9 9 8 9" />
        </svg>
        <p className="text-sm text-center max-w-xs">
          Select a document or ask a question to view context
        </p>
      </div>
    );
  }

  return (
    <div ref={containerRef} className="h-full flex flex-col gap-3">
      {/* Document Title Bar */}
      <div className="bg-slate-dark rounded-xl px-4 py-3 flex items-center gap-2 shrink-0">
        <svg
          width="16"
          height="16"
          viewBox="0 0 24 24"
          fill="none"
          stroke="#9CA3AF"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
          <polyline points="14 2 14 8 20 8" />
        </svg>
        <span className="text-sm text-gray-300 truncate">{documentTitle || 'Document'}</span>
      </div>

      {/* Document Content */}
      <div
        ref={highlightedRef}
        className="flex-1 overflow-y-auto bg-white rounded-xl p-6 text-gray-900 text-sm leading-relaxed"
      >
        {renderedContent}
      </div>
    </div>
  );
}
