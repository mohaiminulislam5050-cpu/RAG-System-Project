from typing import Optional

from pydantic import BaseModel, Field


class ChatRequest(BaseModel):
    """Request body for the chat endpoint."""

    query: str = Field(..., description="The user's question")
    model: Optional[str] = Field(None, description="LLM model to use for generation")
    top_k: Optional[int] = Field(None, description="Number of chunks to retrieve")


class TraceLog(BaseModel):
    """A log entry tracing the RAG pipeline."""

    timestamp: str
    level: str
    message: str
