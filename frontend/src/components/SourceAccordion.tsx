'use client';

import React, { useState, useRef, useEffect } from 'react';
import { SourceDocument } from '@/types';

interface SourceAccordionProps {
  sources: SourceDocument[];
  isOpen: boolean;
  onToggle: () => void;
}

export default function SourceAccordion({ sources, isOpen, onToggle }: SourceAccordionProps) {
  const contentRef = useRef<HTMLDivElement>(null);
  const [maxHeight, setMaxHeight] = useState<string>('0px');

  useEffect(() => {
    if (contentRef.current) {
      if (isOpen) {
        setMaxHeight(`${contentRef.current.scrollHeight}px`);
      } else {
        setMaxHeight('0px');
      }
    }
  }, [isOpen, sources]);

  return (
    <div className="bg-slate-dark rounded-xl border border-slate-700 overflow-hidden">
      {/* Header */}
      <button
        type="button"
        onClick={onToggle}
        className="w-full flex items-center justify-between px-4 py-3 text-sm font-medium text-gray-300 hover:text-white transition-colors"
      >
        <span className="flex items-center gap-2">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
            <polyline points="14 2 14 8 20 8" />
          </svg>
          Source Documents (Retrieved)
        </span>
        <div className="flex items-center gap-2">
          {sources.length > 0 && (
            <span className="text-xs text-gray-500">{sources.length} found</span>
          )}
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            className={`transition-transform duration-300 ${isOpen ? 'rotate-180' : ''}`}
          >
            <polyline points="6 9 12 15 18 9" />
          </svg>
        </div>
      </button>

      {/* Content */}
      <div
        ref={contentRef}
        className="accordion-content"
        style={{ maxHeight }}
      >
        <div className="px-4 pb-3 space-y-2">
          {sources.length === 0 ? (
            <p className="text-xs text-gray-500 italic">No sources retrieved.</p>
          ) : (
            sources.map((source, idx) => (
              <div
                key={`${source.document_id}-${idx}`}
                className="bg-slate-card/50 rounded-lg p-3 hover:bg-slate-card transition-colors"
              >
                <div className="flex items-center justify-between mb-1">
                  <span className="text-sm text-white font-medium">
                    [{source.doc_ref}] {source.title}
                  </span>
                  <span className="text-xs font-mono text-gray-400 ml-2 shrink-0">
                    {Number.isFinite(Number(source.relevance_score))
                      ? Number(source.relevance_score).toFixed(2)
                      : '0.00'}
                  </span>
                </div>
                <p className="text-xs text-gray-500 italic line-clamp-2">
                  {source.snippet}
                </p>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
