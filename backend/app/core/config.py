from pydantic_settings import BaseSettings


class Settings(BaseSettings):
    """Application settings loaded from environment variables / .env file."""

    # Supabase
    SUPABASE_URL: str
    SUPABASE_SERVICE_KEY: str

    # Ollama
    OLLAMA_BASE_URL: str = "http://host.docker.internal:11434"

    # FastAPI server
    FASTAPI_HOST: str = "0.0.0.0"
    FASTAPI_PORT: int = 8000

    # CORS
    CORS_ORIGINS: str = "http://localhost:3000"

    # Chunking
    # Approximate tokenizer tokens (word/punctuation units), not characters.
    CHUNK_SIZE: int = 500
    CHUNK_OVERLAP: int = 100

    # Retrieval
    TOP_K_RESULTS: int = 5

    # Embedding model (single — nomic-embed-text only, ~270 MB)
    EMBEDDING_MODEL: str = "nomic-embed-text:latest"

    # LLM model (single — qwen2.5:3b)
    LLM_MODEL: str = "qwen2.5:3b"
    DEFAULT_LLM: str = "qwen2.5:3b"
    LLM_TEMPERATURE: float = 0.2

    model_config = {"env_file": ".env", "env_file_encoding": "utf-8"}

    @property
    def cors_origin_list(self) -> list[str]:
        """Parse comma-separated CORS origins into a list."""
        return [origin.strip() for origin in self.CORS_ORIGINS.split(",") if origin.strip()]
