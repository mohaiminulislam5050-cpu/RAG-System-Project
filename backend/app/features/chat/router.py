import json
import logging
import time
import uuid

from fastapi import APIRouter, Request
from sse_starlette.sse import EventSourceResponse

from app.features.chat.citations import build_source_map, parse_citations_from_response
from app.features.chat.schemas import ChatRequest, TraceLog

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api")


@router.post("/chat")
async def chat(request: Request, body: ChatRequest):
    """RAG chat endpoint with SSE streaming in OpenAI-compatible format."""
    config = request.app.state.config
    embedder = request.app.state.embedder
    retriever = request.app.state.retriever
    generator = request.app.state.generator

    # Resolve model
    model = body.model or config.DEFAULT_LLM
    top_k = body.top_k or config.TOP_K_RESULTS

    chat_id = f"chat-{uuid.uuid4().hex[:12]}"
    created = int(time.time())

    trace_logs: list[dict] = []

    def _trace(level: str, message: str):
        entry = TraceLog(
            timestamp=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
            level=level,
            message=message,
        )
        trace_logs.append(entry.model_dump())

    async def event_generator():
        try:
            # ----------------------------------------------------------
            # 1. Trace: starting
            # ----------------------------------------------------------
            _trace("INFO", "Starting RAG pipeline")

            # ----------------------------------------------------------
            # 2. Embed query (single model)
            # ----------------------------------------------------------
            query_embedding = await embedder.embed_query(body.query)
            _trace("INFO", "Query embedded with nomic-embed-text")

            # ----------------------------------------------------------
            # 3. Retrieve (single vector search)
            # ----------------------------------------------------------
            retrieved = await retriever.retrieve(query_embedding)
            _trace("Retrieval", f"Retrieved {len(retrieved)} chunks from vector search")

            if not retrieved:
                _trace("WARNING", "No relevant chunks found")
                # Send a no-context response
                no_ctx_chunk = {
                    "id": chat_id,
                    "object": "chat.completion.chunk",
                    "created": created,
                    "model": model,
                    "choices": [{
                        "index": 0,
                        "delta": {"role": "assistant", "content": ""},
                        "finish_reason": None,
                    }],
                }
                yield {"event": "data", "data": json.dumps(no_ctx_chunk)}

                msg_chunk = {
                    "id": chat_id,
                    "object": "chat.completion.chunk",
                    "created": created,
                    "model": model,
                    "choices": [{
                        "index": 0,
                        "delta": {"content": "I couldn't find any relevant information in the ingested documents to answer your question. Try ingesting some documents first or rephrasing your query."},
                        "finish_reason": None,
                    }],
                }
                yield {"event": "data", "data": json.dumps(msg_chunk)}

                stop_chunk = {
                    "id": chat_id,
                    "object": "chat.completion.chunk",
                    "created": created,
                    "model": model,
                    "choices": [{
                        "index": 0,
                        "delta": {},
                        "finish_reason": "stop",
                    }],
                }
                yield {"event": "data", "data": json.dumps(stop_chunk)}

                metadata = {
                    "type": "metadata",
                    "sources": [],
                    "trace_logs": trace_logs,
                    "citations": [],
                }
                yield {"event": "data", "data": json.dumps(metadata)}
                return

            # ----------------------------------------------------------
            # 4. Build source map
            # ----------------------------------------------------------
            source_map, source_documents = build_source_map(retrieved)
            _trace("Retrieval", f"Top {len(retrieved)} chunks selected")

            # ----------------------------------------------------------
            # 5. Build prompt and stream
            # ----------------------------------------------------------
            messages = generator.build_rag_prompt(body.query, retrieved, source_map)
            _trace("Generation", f"Generating response with {model}")

            # Send initial role chunk
            init_chunk = {
                "id": chat_id,
                "object": "chat.completion.chunk",
                "created": created,
                "model": model,
                "choices": [{
                    "index": 0,
                    "delta": {"role": "assistant", "content": ""},
                    "finish_reason": None,
                }],
            }
            yield {"event": "data", "data": json.dumps(init_chunk)}

            # Stream content
            full_response = ""
            async for delta in generator.generate_stream(model, messages):
                full_response += delta
                content_chunk = {
                    "id": chat_id,
                    "object": "chat.completion.chunk",
                    "created": created,
                    "model": model,
                    "choices": [{
                        "index": 0,
                        "delta": {"content": delta},
                        "finish_reason": None,
                    }],
                }
                yield {"event": "data", "data": json.dumps(content_chunk)}

            # Send stop chunk
            stop_chunk = {
                "id": chat_id,
                "object": "chat.completion.chunk",
                "created": created,
                "model": model,
                "choices": [{
                    "index": 0,
                    "delta": {},
                    "finish_reason": "stop",
                }],
            }
            yield {"event": "data", "data": json.dumps(stop_chunk)}

            # ----------------------------------------------------------
            # 6. Parse citations and send metadata
            # ----------------------------------------------------------
            citations = parse_citations_from_response(full_response, source_map)
            _trace("Citation", f"Parsed {len(citations)} citations from response")

            metadata = {
                "type": "metadata",
                "sources": source_documents,
                "trace_logs": trace_logs,
                "citations": citations,
            }
            yield {"event": "data", "data": json.dumps(metadata)}

        except Exception as e:
            logger.exception("Error during RAG chat")
            error_chunk = {
                "id": chat_id,
                "object": "chat.completion.chunk",
                "created": int(time.time()),
                "model": model,
                "choices": [{
                    "index": 0,
                    "delta": {"content": f"An error occurred: {str(e)}"},
                    "finish_reason": "stop",
                }],
            }
            yield {"event": "data", "data": json.dumps(error_chunk)}

    return EventSourceResponse(event_generator())
