import httpx
from bs4 import BeautifulSoup


async def extract_text_from_url(url: str) -> dict:
    """Fetch a web page and extract its title and main text content.

    Args:
        url: The URL to fetch.

    Returns:
        Dict with 'title' and 'content' keys.

    Raises:
        httpx.HTTPStatusError: If the request returns a non-2xx status.
        ValueError: If no useful text content can be extracted.
    """
    async with httpx.AsyncClient(follow_redirects=True, timeout=30.0) as client:
        response = await client.get(url)
        response.raise_for_status()

    soup = BeautifulSoup(response.text, "html.parser")

    # Extract title
    title_tag = soup.find("title")
    title = title_tag.get_text(strip=True) if title_tag else url

    # Remove noise elements
    for tag in soup.find_all(["script", "style", "nav", "footer", "header", "aside"]):
        tag.decompose()

    # Try main content containers first
    main_content = (
        soup.find("main")
        or soup.find("article")
        or soup.find("div", class_="content")
        or soup.find("div", class_="post")
        or soup.find("div", class_="article")
        or soup.find("body")
    )

    if main_content:
        text = main_content.get_text(separator=" ", strip=True)
    else:
        text = soup.get_text(separator=" ", strip=True)

    if not text:
        raise ValueError(f"Could not extract text from {url}")

    return {"title": title, "content": text}
