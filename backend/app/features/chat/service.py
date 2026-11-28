import json
import time
from typing import AsyncGenerator

import httpx


class Generator:
    """Streams LLM responses from Ollama's /api/chat endpoint."""

    def __init__(self, ollama_url: str, temperature: float = 0.2):
        self.ollama_url = ollama_url.rstrip("/")
        self.temperature = temperature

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
                    "options": {"temperature": self.temperature},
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
                    # Ollama's /api/chat endpoint streams text under
                    # message.content. Keep response as a fallback for
                    # compatible servers that use the /api/generate shape.
                    message = data.get("message") or {}
                    content = message.get("content") if isinstance(message, dict) else None
                    if content is None:
                        content = data.get("response")
                    if isinstance(content, str) and content:
                        yield content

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
            "Write a useful answer in clear, complete sentences. Never answer with a citation alone. "
            "Cite supporting facts using [Doc N] format, where N is a document reference number. "
            "If the context is missing, irrelevant, or too corrupted to understand, say that plainly "
            "instead of guessing."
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
        available_refs = ", ".join(source_map.keys())

        user_message = (
            f"## Context\n\n{context_block}\n\n"
            f"## Question\n\n{query}\n\n"
            f"## Instructions\n\n"
            f"Answer directly in clear, complete sentences using only the context above. "
            f"Do not return only a citation; explain the answer, then cite the supporting source. "
            f"Use these citation references when relevant: {available_refs}. "
            f"If the context does not contain readable evidence for the answer, say so clearly."
        )

        return [
            {"role": "system", "content": system_message},
            {"role": "user", "content": user_message},
        ]
