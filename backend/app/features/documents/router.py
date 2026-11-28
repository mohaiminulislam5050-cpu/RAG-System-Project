import logging

from fastapi import APIRouter, HTTPException, Request

from app.features.documents.schemas import ChunkInfo, DocumentInfo

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


@router.get("/documents", response_model=list[DocumentInfo])
async def list_documents(request: Request):
    """List all ingested documents with chunk counts."""
    supabase = request.app.state.supabase

    response = supabase.table("documents").select("*").order("created_at", desc=True).execute()

    documents = []
    for doc in response.data:
        # Count chunks for this document
        count_resp = (
            supabase.table("chunks")
            .select("id", count="exact")
            .eq("document_id", doc["id"])
            .execute()
        )
        chunks_count = count_resp.count if count_resp.count is not None else 0

        documents.append(
            DocumentInfo(
                id=doc["id"],
                title=doc["title"],
                source_type=doc["source_type"],
                source_url=doc.get("source_url"),
                metadata=doc.get("metadata"),
                created_at=doc["created_at"],
                chunks_count=chunks_count,
            )
        )

    return documents


@router.get("/documents/{document_id}/content")
async def get_document_content(document_id: str, request: Request):
    """Get a document and all its chunks."""
    supabase = request.app.state.supabase

    # Fetch document
    doc_resp = (
        supabase.table("documents")
        .select("*")
        .eq("id", document_id)
        .single()
        .execute()
    )

    if not doc_resp.data:
        raise HTTPException(status_code=404, detail="Document not found.")

    doc = doc_resp.data

    # Count chunks
    chunks_resp = (
        supabase.table("chunks")
        .select("*")
        .eq("document_id", document_id)
        .order("chunk_index")
        .execute()
    )

    document_info = DocumentInfo(
        id=doc["id"],
        title=doc["title"],
        source_type=doc["source_type"],
        source_url=doc.get("source_url"),
        metadata=doc.get("metadata"),
        created_at=doc["created_at"],
        chunks_count=len(chunks_resp.data),
    )

    chunk_infos = [
        ChunkInfo(
            id=c["id"],
            document_id=c["document_id"],
            content=c["content"],
            chunk_index=c["chunk_index"],
            page_number=c.get("page_number"),
        )
        for c in chunks_resp.data
    ]

    return {"document": document_info, "chunks": chunk_infos}


@router.delete("/documents/{document_id}", status_code=204)
async def delete_document(document_id: str, request: Request):
    """Delete a document and its related chunks and embeddings."""
    supabase = request.app.state.supabase
    response = (
        supabase.table("documents")
        .delete()
        .eq("id", document_id)
        .select("id")
        .execute()
    )
    if not response.data:
        raise HTTPException(status_code=404, detail="Document not found.")
