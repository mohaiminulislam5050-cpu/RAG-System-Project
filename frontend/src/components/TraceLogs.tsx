'use client';

import React, { useState, useRef, useEffect } from 'react';
import { TraceLog } from '@/types';

interface TraceLogsProps {
  logs: TraceLog[];
  isOpen: boolean;
  onToggle: () => void;
}

const levelColorMap: Record<string, string> = {
  INFO: 'text-gray-400',
  Retrieval: 'text-cyan-400',
  Reranker: 'text-purple-400',
  Generation: 'text-green-400',
  Citation: 'text-amber-400',
  WARNING: 'text-yellow-400',
  ERROR: 'text-red-400',
};

function getLevelColor(level: string): string {
  return levelColorMap[level] || 'text-gray-400';
}

export default function TraceLogs({ logs, isOpen, onToggle }: TraceLogsProps) {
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
  }, [isOpen, logs]);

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
            <polyline points="4 17 10 11 4 5" />
            <line x1="12" y1="19" x2="20" y2="19" />
          </svg>
          Execution Trace Logs
        </span>
        <div className="flex items-center gap-2">
          {logs.length > 0 && (
            <span className="text-xs text-gray-500">{logs.length} entries</span>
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
        <div className="px-4 pb-3">
          {logs.length === 0 ? (
            <p className="text-xs text-gray-500 italic">No trace logs yet.</p>
          ) : (
            <div className="max-h-48 overflow-y-auto space-y-1">
              {logs.map((log, idx) => (
                <div key={idx} className="flex items-start gap-2 text-xs font-mono">
                  <span className="text-gray-600 shrink-0">
                    {(typeof log.timestamp === 'string' && log.timestamp.split('T')[1]?.slice(0, 12)) || log.timestamp || ''}
                  </span>
                  <span className={`shrink-0 w-20 ${getLevelColor(log.level)}`}>
                    [{log.level}]
                  </span>
                  <span className="text-gray-300 break-all">{log.message}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
