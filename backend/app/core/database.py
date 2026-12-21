from typing import Generator
from sqlalchemy import create_engine, text
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

from app.core.config import settings


class Base(DeclarativeBase):
    pass


def _build_engine():
    mode = settings.DB_MODE.strip().lower()
    url = settings.active_database_url

    if mode == "sqlite":
        return create_engine(
            url,
            connect_args={"check_same_thread": False},
            pool_pre_ping=True,
        )

    if mode in ("mysql", "postgresql", "postgres"):
        if "YOUR_PASSWORD" in url:
            raise RuntimeError(
                f"DB_MODE is set to '{mode}', but DATABASE_URL still contains 'YOUR_PASSWORD'. "
                "Update backend/.env with your database password or explicitly set DB_MODE=sqlite for local development."
            )
        return create_engine(
            url,
            pool_pre_ping=True,
            pool_recycle=1800,
        )

    raise ValueError(f"Invalid DB_MODE: {settings.DB_MODE}")


engine = _build_engine()
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def get_db() -> Generator[Session, None, None]:
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def init_db() -> dict:
    # Import all 16 models so SQLAlchemy registers metadata before create_all
    from app.models import (  # noqa: F401
        ai_analysis_result,
        audit_log,
        complaint,
        complaint_assignment,
        complaint_comment,
        complaint_escalation,
        complaint_flag,
        complaint_media,
        complaint_support,
        complaint_verification,
        department,
        department_member,
        notification,
        status_history,
        system_setting,
        user,
    )
    from app.migrations.runner import apply_migrations

    Base.metadata.create_all(bind=engine)
    return apply_migrations(engine)


def check_db_connection() -> dict:
    try:
        with engine.connect() as conn:
            conn.execute(text("SELECT 1"))
        return {
            "connected": True,
            "mode": settings.DB_MODE.strip().lower(),
            "dialect": engine.dialect.name,
            "is_fallback": settings.DB_MODE.strip().lower() == "sqlite",
        }
    except Exception as exc:
        return {
            "connected": False,
            "mode": settings.DB_MODE.strip().lower(),
            "dialect": engine.dialect.name,
            "is_fallback": settings.DB_MODE.strip().lower() == "sqlite",
            "error": str(exc),
        }
