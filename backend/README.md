# Backend architecture

The backend is organized by feature. Each feature keeps its FastAPI router,
request/response schemas, and business logic together.

```text
app/
├── main.py                         # FastAPI composition root
├── core/                           # Application-wide configuration
├── integrations/ollama/            # Ollama API client
└── features/
    ├── chat/                       # Streaming chat and citations
    ├── documents/                  # Document browsing
    ├── ingestion/                  # PDF, Markdown, and web ingestion
    │   └── extractors/             # Source-specific text extraction
    └── retrieval/                  # Vector search
```

Run the service with `uvicorn app.main:app --reload` from this directory.
