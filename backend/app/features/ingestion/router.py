import asyncio
import logging
import uuid

from fastapi import APIRouter, HTTPException, Request, UploadFile, File, Form

from app.features.ingestion.extractors.markdown import extract_text_from_markdown
from app.features.ingestion.extractors.pdf import extract_text_from_pdf
from app.features.ingestion.extractors.web import extract_text_from_url
from app.features.ingestion.schemas import IngestResponse

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


# ---------------------------------------------------------------------------
# Recursive text splitter (no langchain dependency)
# ---------------------------------------------------------------------------

def _recursive_split(
    text: str,
    chunk_size: int,
    chunk_overlap: int,
    separators: list[str] | None = None,
) -> list[str]:
    """Split text recursively by separators until chunks fit within chunk_size.

    Strategy: try splitting by each separator in order. If a resulting chunk
    still exceeds chunk_size, recurse with the next separator. Overlap is
    prepended from the tail of the previous chunk.
    """
    if separators is None:
        separators = ["\n\n", "\n", ". ", " ", ""]

    if not text or len(text) <= chunk_size:
        return [text] if text.strip() else []

    final_chunks: list[str] = []
    current_sep = separators[0]
    remaining_seps = separators[1:] if len(separators) > 1 else [""]

    # Split by the current separator
    if current_sep:
        parts = text.split(current_sep)
    else:
        # Last resort: split by individual characters
        parts = list(text)

    current_chunk = ""

    for part in parts:
        # Add the separator back (except for the empty-string fallback)
        candidate = current_chunk + (current_sep if current_sep else "") + part
        candidate = candidate.strip()

        if len(candidate) <= chunk_size:
            current_chunk = current_chunk + (current_sep if current_sep else "") + part
        else:
            # Flush current chunk
            if current_chunk.strip():
                final_chunks.append(current_chunk.strip())

            if len(part) > chunk_size:
                # Recurse with remaining separators
                sub_chunks = _recursive_split(part, chunk_size, 0, remaining_seps)
                final_chunks.extend(sub_chunks)
                current_chunk = ""
            else:
                current_chunk = part

    if current_chunk.strip():
        final_chunks.append(current_chunk.strip())

    # Apply overlap
    if chunk_overlap > 0 and len(final_chunks) > 1:
        overlapped = [final_chunks[0]]
        for i in range(1, len(final_chunks)):
            prev = overlapped[-1]
            overlap_text = prev[-chunk_overlap:] if len(prev) > chunk_overlap else prev
            overlapped.append(overlap_text + " " + final_chunks[i])
        final_chunks = overlapped

    return final_chunks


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
        raise HTTPException(
            status_code=400,
            detail=f"Invalid source_type '{source_type}'. Must be pdf, markdown, or web.",
        )

    config = request.app.state.config
    embedder = request.app.state.embedder
    supabase = request.app.state.supabase

    # ------------------------------------------------------------------
    # 1. Extract text from source
    # ------------------------------------------------------------------
    if source_type == "pdf":
        if not file:
            raise HTTPException(status_code=400, detail="File is required for PDF ingestion.")
        file_bytes = await file.read()
        pages = extract_text_from_pdf(file_bytes)
        if not pages:
            raise HTTPException(status_code=400, detail="No text could be extracted from the PDF.")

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
            raise HTTPException(
                status_code=400,
                detail="Content or file is required for Markdown ingestion.",
            )
        plain_text = extract_text_from_markdown(content)
        doc_title = title or (file.filename or "Untitled Markdown")
        full_text = plain_text
        chunks = _split_plain_text(plain_text, config.CHUNK_SIZE, config.CHUNK_OVERLAP)

    elif source_type == "web":
        if not url:
            raise HTTPException(status_code=400, detail="URL is required for web ingestion.")
        result = await extract_text_from_url(url)
        doc_title = title or result["title"]
        full_text = result["content"]
        chunks = _split_plain_text(full_text, config.CHUNK_SIZE, config.CHUNK_OVERLAP)

    else:
        raise HTTPException(status_code=400, detail="Unsupported source type.")

    if not chunks:
        raise HTTPException(status_code=400, detail="Text extraction produced no chunks.")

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
