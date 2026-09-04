import fitz  # PyMuPDF


def extract_text_from_pdf(file_bytes: bytes) -> list[dict]:
    """Extract text from a PDF file.

    Args:
        file_bytes: Raw bytes of the PDF file.

    Returns:
        List of dicts with 'page_number' (int) and 'text' (str).
        Empty pages are skipped.
    """
    pages = []
    doc = fitz.open(stream=file_bytes, filetype="pdf")

    for page_num in range(len(doc)):
        page = doc.load_page(page_num)
        text = page.get_text().strip()
        if text:
            pages.append({
                "page_number": page_num + 1,
                "text": text,
            })

    doc.close()
    return pages
