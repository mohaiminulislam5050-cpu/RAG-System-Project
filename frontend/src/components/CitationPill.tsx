'use client';

import React from 'react';

interface CitationPillProps {
  citationRef: string;
  onClick: () => void;
}

export default function CitationPill({ citationRef, onClick }: CitationPillProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      className="inline-flex items-center bg-accent-blue hover:bg-blue-600 text-white text-xs font-medium rounded px-2 py-0.5 transition-colors cursor-pointer"
    >
      {citationRef}
    </button>
  );
}
