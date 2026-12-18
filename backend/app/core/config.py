from pydantic_settings import BaseSettings, SettingsConfigDict
from typing import List


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=("..\\.env", ".env"), env_file_encoding="utf-8", extra="ignore")

    app_name: str = "ChaosBrain AI"
    database_url: str = "sqlite:///./chaosbrain.db"
    cors_origins: str = "http://localhost:5173,http://127.0.0.1:5173,http://localhost:5174,http://127.0.0.1:5174"
    llm_provider: str = ""
    llm_api_key: str = ""
    llm_model: str = ""
    frontend_url: str = "http://localhost:5173"
    backend_url: str = "http://localhost:8000"
    session_secret: str = "change-this-session-secret-in-production"
    session_ttl_hours: int = 168
    google_client_id: str = ""
    google_client_secret: str = ""
    google_redirect_uri: str = "http://localhost:8000/api/auth/google/callback"
    smtp_host: str = ""
    smtp_port: int = 587
    smtp_username: str = ""
    smtp_password: str = ""
    smtp_from_email: str = "noreply@chaosbrain.local"
    smtp_use_tls: bool = True
    cookie_secure: bool = False
    cookie_samesite: str = "lax"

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
