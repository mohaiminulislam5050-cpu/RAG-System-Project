import logging


logger = logging.getLogger(__name__)


class Retriever:
    """Retrieves relevant chunks via single-vector search (nomic-embed-text)."""

    def __init__(self, supabase_client, top_k: int):
        self.supabase = supabase_client
        self.top_k = top_k

    async def retrieve(self, query_embedding: list[float]) -> list[dict]:
        """Retrieve chunks using nomic embedding via RPC function.

        Args:
            query_embedding: Query embedding from nomic-embed-text.

        Returns:
            Top-K results sorted by similarity descending.
        """
        response = self.supabase.rpc(
            "match_documents_nomic",
            {
                "query_embedding": query_embedding,
                "match_count": self.top_k,
            },
        ).execute()

        results = []
        for row in response.data:
            results.append({
                "chunk_id": row["chunk_id"],
                "document_id": row["document_id"],
                "content": row["content"],
                "chunk_index": row["chunk_index"],
                "page_number": row["page_number"],
                "title": row["title"],
                "source_type": row["source_type"],
                "similarity": float(row["similarity"]),
                "source": "nomic",
            })

        logger.info("Retrieved %d chunks from nomic vector search", len(results))
        return results
