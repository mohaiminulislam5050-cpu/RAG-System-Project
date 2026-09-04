import re
from collections import OrderedDict


def build_source_map(chunks: list[dict]) -> tuple[dict, list]:
    """Build a source map and source_documents list from retrieved chunks.

    Groups chunks by document_id, assigns sequential doc references,
    and prepares structured data for the frontend.

    Args:
        chunks: List of chunk dicts from the retriever.

    Returns:
        Tuple of:
        - source_map: {"Doc 1": {"title": ..., "document_id": ..., "snippet": ...}, ...}
        - source_documents: list of dicts for the frontend response.
    """
    # Group chunks by document_id, keeping best (highest rrf_score or similarity) snippet
    doc_best: dict[str, dict] = {}  # document_id -> {title, source_type, score, snippet}
    doc_order: list[str] = []  # preserve first-seen order

    for chunk in chunks:
        doc_id = chunk["document_id"]
        score = chunk.get("rrf_score", chunk.get("similarity", 0.0))

        if doc_id not in doc_best:
            doc_best[doc_id] = {
                "title": chunk["title"],
                "source_type": chunk["source_type"],
                "score": score,
                "snippet": chunk["content"][:300],
            }
            doc_order.append(doc_id)
        else:
            if score > doc_best[doc_id]["score"]:
                doc_best[doc_id]["score"] = score
                doc_best[doc_id]["snippet"] = chunk["content"][:300]

    # Build source_map and source_documents
    source_map = {}
    source_documents = []

    for idx, doc_id in enumerate(doc_order):
        doc_ref = f"Doc {idx + 1}"
        info = doc_best[doc_id]

        source_map[doc_ref] = {
            "title": info["title"],
            "document_id": doc_id,
            "snippet": info["snippet"],
        }

        source_documents.append({
            "doc_ref": doc_ref,
            "document_id": doc_id,
            "title": info["title"],
            "source_type": info["source_type"],
            "relevance_score": info["score"],
            "snippet": info["snippet"],
        })

    return source_map, source_documents


def parse_citations_from_response(response: str, source_map: dict) -> list[dict]:
    """Extract [Doc N] citations from LLM response and map to real documents.

    Args:
        response: The full text response from the LLM.
        source_map: The source_map dict from build_source_map().

    Returns:
        List of {ref, title, document_id} for each unique citation found.
    """
    pattern = r"\[Doc\s+(\d+)\]"
    matches = re.findall(pattern, response)

    seen = set()
    citations = []
    for num in matches:
        ref = f"Doc {num}"
        if ref in seen:
            continue
        seen.add(ref)

        if ref in source_map:
            citations.append({
                "ref": ref,
                "title": source_map[ref]["title"],
                "document_id": source_map[ref]["document_id"],
            })

    return citations
