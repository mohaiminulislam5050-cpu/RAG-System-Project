import logging
import sys

from dotenv import load_dotenv
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
import httpx
from supabase import create_client

from app.core.config import Settings
from app.features.chat.router import router as chat_router
from app.features.chat.service import Generator
from app.features.documents.router import router as documents_router
from app.features.ingestion.router import router as ingestion_router
from app.features.retrieval.service import Retriever
from app.integrations.ollama.embedder import Embedder

# Load .env file
load_dotenv()

# Configure logging
logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s %(levelname)-8s [%(name)s] %(message)s",
    datefmt="%Y-%m-%d %H:%M:%S",
    stream=sys.stdout,
)
logger = logging.getLogger(__name__)

# ---------------------------------------------------------------------------
# Load configuration
# ---------------------------------------------------------------------------
config = Settings()

logger.info("Initializing Ask My Doc backend...")
logger.info("Ollama URL: %s", config.OLLAMA_BASE_URL)
logger.info("Supabase URL: %s", config.SUPABASE_URL)
logger.info("Embedding model: %s", config.EMBEDDING_MODEL)
logger.info("Default LLM: %s", config.DEFAULT_LLM)

# ---------------------------------------------------------------------------
# Initialize services
# ---------------------------------------------------------------------------
supabase = create_client(config.SUPABASE_URL, config.SUPABASE_SERVICE_KEY)

embedder = Embedder(
    ollama_url=config.OLLAMA_BASE_URL,
    model=config.EMBEDDING_MODEL,
)

retriever = Retriever(
    supabase_client=supabase,
    top_k=config.TOP_K_RESULTS,
)

generator = Generator(
    ollama_url=config.OLLAMA_BASE_URL,
    temperature=config.LLM_TEMPERATURE,
)

# ---------------------------------------------------------------------------
# Create FastAPI app
# ---------------------------------------------------------------------------
app = FastAPI(
    title="Ask My Doc API",
    description="RAG backend for document Q&A with single-embedding vector search",
    version="0.2.0",
)

# Store singletons in app.state for router access
app.state.config = config
app.state.supabase = supabase
app.state.embedder = embedder
app.state.retriever = retriever
app.state.generator = generator

# CORS
app.add_middleware(
    CORSMiddleware,
    allow_origins=config.cors_origin_list,
    allow_origin_regex=r"https?://(localhost|127\.0\.0\.1)(:\d+)?",
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Include routers
app.include_router(chat_router)
app.include_router(ingestion_router)
app.include_router(documents_router)


@app.get("/health")
async def health_check():
    """Health check endpoint that also verifies Ollama connectivity."""
    ollama_ok = False
    ollama_models = []
    try:
        async with httpx.AsyncClient(timeout=5.0) as client:
            resp = await client.get(f"{config.OLLAMA_BASE_URL}/api/tags")
            if resp.status_code == 200:
                ollama_ok = True
                ollama_models = [m["name"] for m in resp.json().get("models", [])]
    except Exception:
        pass
    return {
        "status": "ok",
        "service": "ask-my-doc-backend",
        "ollama_connected": ollama_ok,
        "ollama_models": ollama_models,
    }


if __name__ == "__main__":
    import uvicorn
    uvicorn.run(
        "app.main:app",
        host=config.FASTAPI_HOST,
        port=config.FASTAPI_PORT,
        reload=True,
    )
