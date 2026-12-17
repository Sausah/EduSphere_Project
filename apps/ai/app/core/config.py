from functools import lru_cache
from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    node_env: str = "development"
    ai_port: int = 8000
    ai_store_mode: str = "memory"
    database_url: str = "postgresql://edusphere:edusphere_dev_pw@localhost:5432/edusphere"
    internal_service_secret: str = "dev-only-internal-service-secret-32chars"
    llm_provider: str = "mock"
    embedding_provider: str = "mock"
    openai_api_key: str = ""
    gemini_api_key: str = ""


@lru_cache
def get_settings() -> Settings:
    return Settings()
