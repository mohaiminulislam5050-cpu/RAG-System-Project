from pydantic import BaseModel


class IngestResponse(BaseModel):
    """Response after successful document ingestion."""

    document_id: str
    title: str
    chunks_count: int
    status: str
