import httpx
import logging

logger = logging.getLogger(__name__)


class Embedder:
    """Single-model embedder using Ollama's /api/embeddings endpoint.

    Uses nomic-embed-text (~270 MB) to keep RAM usage low.
    """

    def __init__(self, ollama_url: str, model: str):
        self.ollama_url = ollama_url.rstrip("/")
        self.model = model

    async def _embed(self, text: str) -> list[float]:
        """Call Ollama embedding API.

        Args:
            text: The text to embed.

        Returns:
            List of float embedding values.
        """
        async with httpx.AsyncClient(timeout=120.0) as client:
            response = await client.post(
                f"{self.ollama_url}/api/embeddings",
                json={"model": self.model, "prompt": text},
            )
            response.raise_for_status()
            data = response.json()
            return data["embedding"]

    async def embed_chunk(self, text: str) -> list[float]:
        """Embed a chunk of text.

        Args:
            text: The chunk text to embed.

        Returns:
            List of float embedding values.
        """
        return await self._embed(text)

    async def embed_query(self, text: str) -> list[float]:
        """Embed a query.

        Args:
            text: The query text to embed.

        Returns:
            List of float embedding values.
        """
        return await self._embed(text)
