from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    app_name: str = "ChaosBrain AI"
    database_url: str = "sqlite:///./chaosbrain.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
    llm_provider: str = ""
    llm_api_key: str = ""
    llm_model: str = ""

    @property
    def cors_origin_list(self) -> List[str]:
        # Vite silently falls back to 5174 when 5173 is already in use, so both
        # local dev origins are allowed by default.
        defaults = [
            "http://localhost:5173", "http://127.0.0.1:5173",
            "http://localhost:5174", "http://127.0.0.1:5174",
        ]
        items = [o.strip().rstrip("/") for o in self.cors_origins.split(",") if o.strip()]
        for d in defaults:
            if d not in items:
                items.append(d)
        return items


settings = Settings()
