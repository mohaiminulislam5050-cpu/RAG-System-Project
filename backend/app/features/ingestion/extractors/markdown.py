import markdown
from bs4 import BeautifulSoup


def extract_text_from_markdown(content: str) -> str:
    """Convert markdown content to plain text.

    Args:
        content: Raw markdown string.

    Returns:
        Cleaned plain text extracted from the markdown.
    """
    html = markdown.markdown(content)
    soup = BeautifulSoup(html, "html.parser")
    return soup.get_text(separator=" ", strip=True)
