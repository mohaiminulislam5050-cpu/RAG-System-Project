import json
import time
from typing import AsyncGenerator

import httpx


class Generator:
    """Streams LLM responses from Ollama's /api/chat endpoint."""

    def __init__(self, ollama_url: str):
        self.ollama_url = ollama_url.rstrip("/")

    async def generate_stream(
        self, model: str, messages: list[dict]
    ) -> AsyncGenerator[str, None]:
        """Stream chat completions from Ollama.

        Args:
            model: The Ollama model name.
            messages: OpenAI-style message list.

        Yields:
            Text delta strings from the model.
        """
        async with httpx.AsyncClient(timeout=300.0) as client:
            async with client.stream(
                "POST",
                f"{self.ollama_url}/api/chat",
                json={
                    "model": model,
                    "messages": messages,
                    "stream": True,
                },
            ) as response:
                response.raise_for_status()
                async for line in response.aiter_lines():
                    if not line.strip():
                        continue
                    try:
                        data = json.loads(line)
                    except json.JSONDecodeError:
                        continue
                    if "response" in data and data.get("done") is not True:
                        yield data["response"]

    def build_rag_prompt(
        self,
        query: str,
        context_chunks: list[dict],
        source_map: dict,
    ) -> list[dict]:
        """Build the RAG prompt with context and source references.

        Args:
            query: The user's question.
            context_chunks: List of retrieved chunk dicts from the retriever.
            source_map: Mapping from doc_ref ("Doc 1", etc.) to source info.

        Returns:
            List of message dicts for the LLM.
        """
        system_message = (
            "You are a helpful assistant for the Ask My Doc system. "
            "Answer the user's question based ONLY on the provided context. "
            "Cite your sources using [Doc N] format where N is the document reference number. "
            "If the context doesn't contain the answer, say so honestly."
        )

        # Build context section with doc references
        context_parts = []
        for i, chunk in enumerate(context_chunks):
            doc_id = chunk["document_id"]
            # Find the doc_ref for this document
            doc_ref = "Doc ?"
            for ref, info in source_map.items():
                if info["document_id"] == doc_id:
                    doc_ref = ref
                    break

            page_info = ""
            if chunk.get("page_number"):
                page_info = f" (Page {chunk['page_number']})"

            context_parts.append(
                f"[{doc_ref}]{page_info}\n{chunk['content']}"
            )

        context_block = "\n\n---\n\n".join(context_parts)

        user_message = (
            f"## Context\n\n{context_block}\n\n"
            f"## Question\n\n{query}\n\n"
            f"## Instructions\n\n"
            f"Answer the question using the context above. "
            f"Reference sources with [{doc_ref}] tags. "
            f"If the answer is not in the context, state that clearly."
        )

        return [
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_message},
        ]
