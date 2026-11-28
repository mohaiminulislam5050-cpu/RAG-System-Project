'use client';

import React, { useState, FormEvent, useCallback, useEffect } from 'react';
import {
  SourceDocument,
  TraceLog,
  CitationData,
} from '@/types';
import ChatInput from './ChatInput';
import CitationPill from './CitationPill';
import SourceAccordion from './SourceAccordion';
import TraceLogs from './TraceLogs';

interface ChatPanelProps {
  onDocumentSelect: (documentId: string) => void;
}

interface Message {
  role: 'user' | 'assistant';
  content: string;
}

const CHAT_STORAGE_KEY = 'ask-my-doc:chat-state:v1';

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function restoreMessages(value: unknown): Message[] {
  if (!Array.isArray(value)) return [];
  return value.filter((item): item is Message =>
    isRecord(item)
    && (item.role === 'user' || item.role === 'assistant')
    && typeof item.content === 'string'
  );
}

function restoreSources(value: unknown): SourceDocument[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).filter((item) => typeof item.document_id === 'string').map((item) => ({
    doc_ref: typeof item.doc_ref === 'string' ? item.doc_ref : 'Document',
    document_id: item.document_id as string,
    title: typeof item.title === 'string' ? item.title : 'Untitled document',
    source_type: typeof item.source_type === 'string' ? item.source_type : 'unknown',
    relevance_score: Number.isFinite(Number(item.relevance_score)) ? Number(item.relevance_score) : 0,
    snippet: typeof item.snippet === 'string' ? item.snippet : '',
  }));
}

function restoreTraceLogs(value: unknown): TraceLog[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord).map((item) => ({
    timestamp: typeof item.timestamp === 'string' ? item.timestamp : '',
    level: typeof item.level === 'string' ? item.level : 'INFO',
    message: typeof item.message === 'string' ? item.message : '',
  }));
}

function restoreCitations(value: unknown): CitationData[] {
  if (!Array.isArray(value)) return [];
  return value.filter(isRecord)
    .filter((item) => typeof item.ref === 'string' && typeof item.document_id === 'string')
    .map((item) => ({
      ref: item.ref as string,
      title: typeof item.title === 'string' ? item.title : 'Untitled document',
      document_id: item.document_id as string,
    }));
}

/**
 * Parse [Doc N] citation patterns in text and return segments that
 * alternate between plain text and citation references.
 */
function parseCitations(
  text: string,
  citations: CitationData[]
): Array<{ type: 'text'; content: string } | { type: 'citation'; ref: string; documentId: string }> {
  const citationRegex = /\[Doc\s+(\d+)\]/g;
  const segments: Array<
    { type: 'text'; content: string } | { type: 'citation'; ref: string; documentId: string }
  > = [];
  let lastIndex = 0;
  let match: RegExpExecArray | null;

  while ((match = citationRegex.exec(text)) !== null) {
    // Text before citation
    if (match.index > lastIndex) {
      segments.push({ type: 'text', content: text.slice(lastIndex, match.index) });
    }
    const docNum = match[1];
    const ref = `Doc ${docNum}`;
    const citation = citations.find((c) => c.ref === ref);
    segments.push({
      type: 'citation',
      ref: `[${ref}]`,
      documentId: citation?.document_id || '',
    });
    lastIndex = match.index + match[0].length;
  }

  // Remaining text
  if (lastIndex < text.length) {
    segments.push({ type: 'text', content: text.slice(lastIndex) });
  }

  return segments;
}

export default function ChatPanel({ onDocumentSelect }: ChatPanelProps) {
  const [messages, setMessages] = useState<Message[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [sources, setSources] = useState<SourceDocument[]>([]);
  const [traceLogs, setTraceLogs] = useState<TraceLog[]>([]);
  const [citations, setCitations] = useState<CitationData[]>([]);
  const [sourcesOpen, setSourcesOpen] = useState(true);
  const [traceOpen, setTraceOpen] = useState(true);
  const [hasRestoredSession, setHasRestoredSession] = useState(false);

  // Route navigation unmounts this component. Keep the completed and partial
  // conversation in session storage so returning to Ask AI does not erase it.
  useEffect(() => {
    try {
      const stored = window.sessionStorage.getItem(CHAT_STORAGE_KEY);
      if (stored) {
        const state: unknown = JSON.parse(stored);
        if (isRecord(state)) {
          setMessages(restoreMessages(state.messages));
          setSources(restoreSources(state.sources));
          setTraceLogs(restoreTraceLogs(state.traceLogs));
          setCitations(restoreCitations(state.citations));
          setSourcesOpen(typeof state.sourcesOpen === 'boolean' ? state.sourcesOpen : true);
          setTraceOpen(typeof state.traceOpen === 'boolean' ? state.traceOpen : true);
        }
      }
    } catch (error) {
      console.warn('Could not restore the saved chat session:', error);
      try {
        window.sessionStorage.removeItem(CHAT_STORAGE_KEY);
      } catch {
        // Storage can be unavailable in restricted browser contexts.
      }
    } finally {
      setHasRestoredSession(true);
    }
  }, []);

  useEffect(() => {
    if (!hasRestoredSession) return;

    const state: StoredChatState = {
      messages,
      sources,
      traceLogs,
      citations,
      sourcesOpen,
      traceOpen,
    };
    try {
      window.sessionStorage.setItem(CHAT_STORAGE_KEY, JSON.stringify(state));
    } catch (error) {
      console.warn('Could not save the chat session:', error);
    }
  }, [hasRestoredSession, messages, sources, traceLogs, citations, sourcesOpen, traceOpen]);

  const handleSubmit = useCallback(
    async (userMessage: string) => {
      if (isLoading) return;

      setMessages((prev) => [...prev, { role: 'user', content: userMessage }]);
      setMessages((prev) => [...prev, { role: 'assistant', content: '' }]);
      setIsLoading(true);
      setSources([]);
      setTraceLogs([]);
      setCitations([]);

      try {
        const response = await fetch('/api/chat', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          // Let the backend use DEFAULT_LLM from configuration. Keeping a
          // hard-coded model here can request an Ollama model that isn't installed.
          body: JSON.stringify({ query: userMessage }),
        });

        if (!response.ok) {
          throw new Error(`HTTP ${response.status}: ${response.statusText}`);
        }

        const reader = response.body!.getReader();
        const decoder = new TextDecoder();
        let fullContent = '';
        let buffer = '';

        while (true) {
          const { done, value } = await reader.read();
          if (done) break;

          buffer += decoder.decode(value, { stream: true });
          // SSE lines can be separated by \r\n or \n
          const lines = buffer.split('\n');
          buffer = lines.pop() || '';

          for (const line of lines) {
            const trimmed = line.trim();
            // Skip empty lines and event: lines (we only care about data: lines)
            if (!trimmed || trimmed.startsWith('event:')) continue;
            if (!trimmed.startsWith('data:')) continue;

            const data = trimmed.slice(5).trim();
            if (!data || data === '[DONE]') continue;

            try {
              const parsed = JSON.parse(data);

              // Handle metadata event
              if (parsed.type === 'metadata') {
                const nextSources = restoreSources(parsed.sources);
                setSources(nextSources);
                setTraceLogs(restoreTraceLogs(parsed.trace_logs));
                setCitations(restoreCitations(parsed.citations));

                // Auto-select first source document for the viewer
                if (nextSources.length > 0) {
                  onDocumentSelect(nextSources[0].document_id);
                }
                continue;
              }

              // Handle OpenAI-compatible streaming chunk
              if (parsed.choices?.[0]?.delta?.content) {
                fullContent += parsed.choices[0].delta.content;
                setMessages((prev) => {
                  const updated = [...prev];
                  updated[updated.length - 1] = {
                    role: 'assistant',
                    content: fullContent,
                  };
                  return updated;
                });
              }
            } catch {
              // Ignore JSON parse errors (partial chunks, etc.)
            }
          }
        }
      } catch (error) {
        console.error('Chat error:', error);
        setMessages((prev) => {
          const updated = [...prev];
          updated[updated.length - 1] = {
            role: 'assistant',
            content:
              'An error occurred while connecting to the backend. Please make sure the API server is running.',
          };
          return updated;
        });
      } finally {
        setIsLoading(false);
      }
    },
    [isLoading, onDocumentSelect]
  );

  // Find the latest assistant message index
  const latestAssistantIdx = messages.length > 0 && messages[messages.length - 1].role === 'assistant'
    ? messages.length - 1
    : -1;

  return (
    <div className="flex flex-col h-full bg-navy">
      {/* Messages Area */}
      <div className="flex-1 overflow-y-auto px-4 py-4 space-y-4">
        {messages.length === 0 && (
          <div className="h-full flex flex-col items-center justify-center text-gray-500">
            <div className="w-16 h-16 bg-accent-blue/20 rounded-2xl flex items-center justify-center mb-4">
              <svg
                width="32"
                height="32"
                viewBox="0 0 24 24"
                fill="none"
                stroke="#3B82F6"
                strokeWidth="1.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
              </svg>
            </div>
            <p className="text-lg font-medium text-gray-400 mb-1">Ask a question about your documents</p>
            <p className="text-sm text-gray-600 max-w-sm text-center">
              The AI will search through your knowledge base and provide answers with citations.
            </p>
          </div>
        )}

        {messages.map((msg, idx) => {
          if (msg.role === 'user') {
            return (
              <div key={idx} className="flex justify-end">
                <div className="bg-slate-dark rounded-xl rounded-br-sm px-4 py-3 max-w-[80%]">
                  <p className="text-sm text-white">{msg.content}</p>
                </div>
              </div>
            );
          }

          // Assistant message
          const isLatest = idx === latestAssistantIdx;
          const segments = parseCitations(msg.content, citations);

          return (
            <div key={idx} className="flex gap-3">
              {/* AI Avatar */}
              <div className="w-8 h-8 rounded-lg bg-accent-blue flex items-center justify-center shrink-0 mt-1">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="white"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <rect x="3" y="11" width="18" height="10" rx="2" />
                  <circle cx="12" cy="5" r="2" />
                  <path d="M12 7v4" />
                  <line x1="8" y1="16" x2="8" y2="16" />
                  <line x1="16" y1="16" x2="16" y2="16" />
                </svg>
              </div>

              <div className="flex-1 min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="text-xs font-medium text-accent-blue">AI Assistant</span>
                </div>
                <div className={`text-sm text-gray-200 leading-relaxed ${isLatest && isLoading ? 'streaming-cursor' : ''}`}>
                  {segments.map((seg, segIdx) => {
                    if (seg.type === 'text') {
                      return (
                        <span key={segIdx}>{seg.content}</span>
                      );
                    }
                    return (
                      <CitationPill
                        key={segIdx}
                        citationRef={seg.ref}
                        onClick={() => {
                          if (seg.documentId) {
                            onDocumentSelect(seg.documentId);
                          }
                        }}
                      />
                    );
                  })}
                  {!msg.content && isLoading && (
                    <span className="streaming-cursor" />
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Source & Trace Accordions */}
      {messages.length > 0 && (
        <div className="px-4 pb-2 space-y-2 shrink-0">
          <SourceAccordion
            sources={sources}
            isOpen={sourcesOpen}
            onToggle={() => setSourcesOpen((prev) => !prev)}
          />
          <TraceLogs
            logs={traceLogs}
            isOpen={traceOpen}
            onToggle={() => setTraceOpen((prev) => !prev)}
          />
        </div>
      )}

      {/* Chat Input */}
      <ChatInput onSubmit={handleSubmit} isLoading={isLoading} />
    </div>
  );
}
