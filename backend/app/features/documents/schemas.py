from typing import Any, Optional

from pydantic import BaseModel


class DocumentInfo(BaseModel):
    """Information about an ingested document."""

    id: str
    title: str
    source_type: str
    source_url: Optional[str] = None
    metadata: Optional[dict[str, Any]] = None
    created_at: str
    chunks_count: int = 0


class ChunkInfo(BaseModel):
    """Information about a text chunk."""

    id: str
    document_id: str
    content: str
    chunk_index: int
    page_number: Optional[int] = None
