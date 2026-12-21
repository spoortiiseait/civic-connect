from pathlib import Path
from typing import List
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent


class Settings(BaseSettings):
    APP_NAME: str = "Civic Connect API"
    APP_ENV: str = "development"
    DEBUG: bool = True

    # Explicit DB selection: "mysql" (intended), "postgresql" (cloud managed DB), or "sqlite" (local dev)
    DB_MODE: str = "mysql"
    DATABASE_URL: str = "mysql+pymysql://root:YOUR_PASSWORD@localhost:3306/civic_connect"
    SQLITE_DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'civic_connect_demo.db').as_posix()}"

    SECRET_KEY: str = "change-this-secret-key"
    ALGORITHM: str = "HS256"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 1440

    CORS_ORIGINS: str = (
        "http://localhost:5173,http://127.0.0.1:5173,https://spoortiiseait.github.io,https://sportiiseait.github.io"
    )

    UPLOAD_DIR: str = "uploads"
    MAX_UPLOAD_SIZE_MB: int = 5

    # Optional Google Gemini API (kept strictly on backend; falls back gracefully if blank)
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.0-flash"

    # SLA Background Worker interval (seconds)
    SLA_CHECK_INTERVAL_SECONDS: int = 300

    # Optional Email SMTP (blank = disabled, in-app notifications remain active)
    SMTP_HOST: str = ""
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASSWORD: str = ""
    SMTP_FROM: str = "noreply@civicconnect.local"

    model_config = SettingsConfigDict(
        env_file=str(BASE_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def cors_origins_list(self) -> List[str]:
        return [
            origin.strip().rstrip("/")
            for origin in self.CORS_ORIGINS.split(",")
            if origin.strip()
        ]

    @property
    def upload_path(self) -> Path:
        raw = Path(self.UPLOAD_DIR)
        path = raw if raw.is_absolute() else (BASE_DIR / raw)
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def effective_db_mode(self) -> str:
        mode = self.DB_MODE.strip().lower()
        raw_url = self.DATABASE_URL.strip().lower()
        if mode != "sqlite" and "your_password" not in raw_url:
            if raw_url.startswith(("postgres://", "postgresql://", "postgresql+")):
                return "postgresql"
            if raw_url.startswith("mysql"):
                return "mysql"
        return mode

    @property
    def active_database_url(self) -> str:
        mode = self.effective_db_mode
        if mode in ("mysql", "postgresql", "postgres"):
            url = self.DATABASE_URL.strip()
            if url.startswith("postgres://"):
                url = "postgresql+psycopg://" + url[len("postgres://") :]
            elif url.startswith("postgresql://"):
                url = "postgresql+psycopg://" + url[len("postgresql://") :]
            return url
        if mode == "sqlite":
            return self.SQLITE_DATABASE_URL
        raise ValueError(
            f"Unsupported DB_MODE '{self.DB_MODE}'. Must be 'mysql', 'postgresql', or 'sqlite'."
        )


settings = Settings()
