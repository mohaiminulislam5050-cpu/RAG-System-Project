import logging
import os
import re

import pymupdf

logger = logging.getLogger(__name__)

# A small set of common English words is enough to flag obviously corrupted
# text layers without requiring a heavyweight language package.
_COMMON_WORDS = frozenset(
    """a about above after again against all also am an and any are as at be because
    been before being between both but by can could did do does doing down during
    each few for from further had has have having he her here hers herself him
    himself his how i if in into is it its itself just me more most my myself no
    nor not of off on once only or other our ours ourselves out over own same she
    should so some such than that the their theirs them themselves then there
    these they this those through to too under until up very was we were what when
    where which while who whom why will with would you your yours yourself""".split()
)
_WORD_PATTERN = re.compile(r"[A-Za-z]+")


def _readability_score(text: str) -> float:
    """Estimate whether extracted text resembles readable English prose."""
    words = [word.lower() for word in _WORD_PATTERN.findall(text)]
    if not words:
        return 0.0

    common_ratio = sum(word in _COMMON_WORDS for word in words) / len(words)
    content_words = [word for word in words if len(word) >= 3]
    if not content_words:
        return common_ratio

    plausible_ratio = sum(
        0.15 <= sum(char in "aeiouy" for char in word) / len(word) <= 0.65
        and not re.search(r"[^aeiouy]{5,}", word)
        for word in content_words
    ) / len(content_words)
    return common_ratio + 0.10 * plausible_ratio


def _needs_ocr(text: str) -> bool:
    """Return true for empty or long text layers that look badly corrupted."""
    words = _WORD_PATTERN.findall(text)
    if not words:
        return True
    # Avoid making a decision based on a short heading or a few technical terms.
    if len(words) < 30:
        return False
    return _readability_score(text) < 0.22


def _ocr_page(page) -> str:
    """Render and OCR a page using Tesseract through PyMuPDF."""
    text_page = page.get_textpage_ocr(
        language="eng",
        dpi=300,
        full=True,
        tessdata=os.environ.get("TESSDATA_PREFIX"),
    )
    return page.get_text(textpage=text_page).strip()


def extract_text_from_pdf(file_bytes: bytes) -> list[dict]:
    """Extract readable text from a PDF, OCRing pages with missing or poor text.

    Each result contains ``page_number`` and ``text``. When a PDF has a
    selectable but corrupted text layer, OCR is tried and its result is used
    only when it scores better than the embedded text.
    """
    pages = []
    doc = pymupdf.open(stream=file_bytes, filetype="pdf")
    try:
        for page_num in range(len(doc)):
            page = doc.load_page(page_num)
            native_text = page.get_text().strip()
            text = native_text

            if _needs_ocr(native_text):
                try:
                    ocr_text = _ocr_page(page)
                    native_score = _readability_score(native_text)
                    ocr_score = _readability_score(ocr_text)
                    if ocr_text and (not native_text or ocr_score > native_score + 0.02):
                        text = ocr_text
                        logger.info(
                            "Using OCR text for PDF page %d (native score %.3f, OCR score %.3f)",
                            page_num + 1,
                            native_score,
                            ocr_score,
                        )
                    elif native_text:
                        logger.info(
                            "Kept embedded text for PDF page %d (native score %.3f, OCR score %.3f)",
                            page_num + 1,
                            native_score,
                            ocr_score,
                        )
                except Exception:
                    # Preserve any embedded text if OCR is unavailable or fails.
                    logger.exception("OCR failed for PDF page %d", page_num + 1)

            if text:
                pages.append({"page_number": page_num + 1, "text": text})
    finally:
        doc.close()

    return pages
