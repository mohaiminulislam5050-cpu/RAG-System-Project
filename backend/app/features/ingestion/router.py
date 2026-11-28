import asyncio
import logging
import re
import uuid

from fastapi import APIRouter, HTTPException, Request, UploadFile, File, Form

from app.features.ingestion.extractors.markdown import extract_text_from_markdown
from app.features.ingestion.extractors.pdf import extract_text_from_pdf
from app.features.ingestion.extractors.web import extract_text_from_url
from app.features.ingestion.schemas import IngestResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


def _bad_ingest_request(detail: str) -> HTTPException:
    """Log the actionable cause before returning a client error."""
    logger.warning("Document ingestion rejected: %s", detail)
    return HTTPException(status_code=400, detail=detail)


# ---------------------------------------------------------------------------
# Token-aware text splitter (no extra tokenizer dependency)
# ---------------------------------------------------------------------------

_TOKEN_PATTERN = re.compile(r"\w+|[^\w\s]", re.UNICODE)

def _recursive_split(
    text: str,
    chunk_size: int,
    chunk_overlap: int,
    separators: list[str] | None = None,
) -> list[str]:
    """Split into approximate tokenizer-token windows with token overlap.

    Ollama's embedding tokenizer is not exposed by this app, so words and
    punctuation are counted as practical token approximations. Boundaries are
    moved to paragraph/sentence ends when that keeps the chunk near its target.
    """
    del separators  # retained for compatibility with existing callers
    matches = list(_TOKEN_PATTERN.finditer(text))
    if not matches:
        return []
    size = max(1, chunk_size)
    overlap = min(max(0, chunk_overlap), size - 1)
    chunks: list[str] = []
    start = 0
    while start < len(matches):
        end = min(start + size, len(matches))
        if end < len(matches):
            # Prefer a natural boundary in the final 15% of the window.
            floor = start + max(1, int(size * 0.85))
            for idx in range(end - 1, floor - 1, -1):
                gap = text[matches[idx].end():matches[idx + 1].start()]
                if "\n\n" in gap or matches[idx].group() in {".", "!", "?"}:
                    end = idx + 1
                    break
        chunk = text[matches[start].start():matches[end - 1].end()].strip()
        if chunk:
            chunks.append(chunk)
        if end == len(matches):
            break
        start = max(start + 1, end - overlap)
    return chunks


def _split_text_with_page_markers(
    pages: list[dict], chunk_size: int, chunk_overlap: int
) -> list[dict]:
    """Split page-extracted text into chunks, preserving page_number.

    Returns list of {text, page_number}.
    """
    chunks: list[dict] = []
    for page in pages:
        page_chunks = _recursive_split(
            page["text"], chunk_size, chunk_overlap
        )
        for ch in page_chunks:
            chunks.append({"text": ch, "page_number": page["page_number"]})
    return chunks


def _split_plain_text(
    text: str, chunk_size: int, chunk_overlap: int
) -> list[dict]:
    """Split plain text (no page info) into chunks.

    Returns list of {text, page_number: None}.
    """
    raw_chunks = _recursive_split(text, chunk_size, chunk_overlap)
    return [{"text": ch, "page_number": None} for ch in raw_chunks]


# ---------------------------------------------------------------------------
# Endpoint
# ---------------------------------------------------------------------------

@router.post("/ingest", response_model=IngestResponse)
async def ingest_document(
    request: Request,
    source_type: str = Form(...),
    file: UploadFile = File(None),
    url: str = Form(None),
    title: str = Form(None),
    content: str = Form(None),
):
    """Ingest a document (PDF, Markdown, or Web URL) into the RAG system."""
    if source_type not in ("pdf", "markdown", "web"):
        raise _bad_ingest_request(
            f"Invalid source_type '{source_type}'. Must be pdf, markdown, or web."
        )

    config = request.app.state.config
    embedder = request.app.state.embedder
    supabase = request.app.state.supabase

    # ------------------------------------------------------------------
    # 1. Extract text from source
    # ------------------------------------------------------------------
    if source_type == "pdf":
        if not file:
            raise _bad_ingest_request("Select a PDF file before starting ingestion.")
        file_bytes = await file.read()
        try:
            pages = extract_text_from_pdf(file_bytes)
        except Exception as exc:
            logger.info("Could not read uploaded PDF '%s': %s", file.filename, exc)
            raise _bad_ingest_request(
                "Could not read or OCR this PDF. Check that it is a valid, unprotected PDF; if this is a scanned PDF, rebuild the backend image so OCR is installed and configured."
            ) from exc
        if not pages:
            raise _bad_ingest_request(
                "No readable text could be extracted or recognized in this PDF. Check that it is not protected or badly damaged, or upload a clearer copy."
            )

        doc_title = title or (file.filename or "Untitled PDF")
        full_text = "\n\n".join(
            f"--- Page {p['page_number']} ---\n{p['text']}" for p in pages
        )
        chunks = _split_text_with_page_markers(pages, config.CHUNK_SIZE, config.CHUNK_OVERLAP)

    elif source_type == "markdown":
        if not content and file:
            raw = await file.read()
            content = raw.decode("utf-8", errors="replace")
        if not content:
            raise _bad_ingest_request(
                "Select a Markdown/text file or provide Markdown content before starting ingestion."
            )
        plain_text = extract_text_from_markdown(content)
        doc_title = title or (file.filename or "Untitled Markdown")
        full_text = plain_text
        chunks = _split_plain_text(plain_text, config.CHUNK_SIZE, config.CHUNK_OVERLAP)

    elif source_type == "web":
        if not url:
            raise _bad_ingest_request("Enter a web page URL before starting ingestion.")
        result = await extract_text_from_url(url)
        doc_title = title or result["title"]
        full_text = result["content"]
        chunks = _split_plain_text(full_text, config.CHUNK_SIZE, config.CHUNK_OVERLAP)

    else:
        raise HTTPException(status_code=400, detail="Unsupported source type.")

    if not chunks:
        raise _bad_ingest_request(
            "No usable text was extracted from this source, so there is nothing to ingest."
        )

    logger.info(
        "Ingesting '%s' (%s): %d chunks extracted",
        doc_title,
        source_type,
        len(chunks),
    )

    # ------------------------------------------------------------------
    # 2. Generate embeddings for all chunks (single model: nomic)
    # ------------------------------------------------------------------
    embedding_tasks = [embedder.embed_chunk(c["text"]) for c in chunks]
    embeddings = await asyncio.gather(*embedding_tasks)

    # ------------------------------------------------------------------
    # 3. Insert into Supabase
    # ------------------------------------------------------------------
    document_id = str(uuid.uuid4())

    # Insert document
    supabase.table("documents").insert({
        "id": document_id,
        "title": doc_title,
        "source_type": source_type,
        "source_url": url if source_type == "web" else None,
        "content": full_text,
        "metadata": {"filename": getattr(file, "filename", None)},
    }).execute()

    # Insert chunks and embeddings (nomic only)
    nomic_rows = []

    for idx, (chunk_data, embedding) in enumerate(zip(chunks, embeddings)):
        chunk_id = str(uuid.uuid4())

        supabase.table("chunks").insert({
            "id": chunk_id,
            "document_id": document_id,
            "content": chunk_data["text"],
            "chunk_index": idx,
            "page_number": chunk_data["page_number"],
        }).execute()

        nomic_rows.append({"chunk_id": chunk_id, "embedding": embedding})

    # Batch insert embeddings
    supabase.table("embeddings_nomic").insert(nomic_rows).execute()

    logger.info(
        "Document '%s' ingested successfully: %d chunks, %d nomic embeddings",
        doc_title,
        len(chunks),
        len(nomic_rows),
    )

    return IngestResponse(
        document_id=document_id,
        title=doc_title,
        chunks_count=len(chunks),
        status="completed",
    )
