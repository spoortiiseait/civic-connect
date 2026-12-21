import asyncio
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.api.routes import admin, ai, auth, chatbot, complaints, departments, health, notifications
from app.core.config import settings
from app.core.database import SessionLocal, check_db_connection, init_db
from app.utils.seed import seed_demo_data
from app.workers.sla_scheduler import sla_scheduler_loop

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s | %(levelname)s | %(name)s | %(message)s",
)
logger = logging.getLogger("civic_connect")


@asynccontextmanager
async def lifespan(_: FastAPI):
    settings.upload_path.mkdir(parents=True, exist_ok=True)
    mig_status = init_db()
    logger.info("Migrations status: %s", mig_status)
    db_status = check_db_connection()
    logger.info("Database status on startup: %s", db_status)

    db = SessionLocal()
    try:
        seed_demo_data(db)
    finally:
        db.close()

    sla_task = asyncio.create_task(
        sla_scheduler_loop(interval_seconds=settings.SLA_CHECK_INTERVAL_SECONDS)
    )
    try:
        yield
    finally:
        sla_task.cancel()
        try:
            await sla_task
        except asyncio.CancelledError:
            pass


app = FastAPI(
    title=settings.APP_NAME,
    description="AI-Based Smart Civic Issue Reporting and Management System (Chikkamagaluru Pilot)",
    version="2.1.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type", "Accept", "Origin", "X-Requested-With"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers["X-Content-Type-Options"] = "nosniff"
    response.headers["X-Frame-Options"] = "DENY"
    response.headers["Referrer-Policy"] = "strict-origin-when-cross-origin"
    return response


app.mount("/uploads", StaticFiles(directory=str(settings.upload_path)), name="uploads")

app.include_router(health.router, prefix="/api")
app.include_router(auth.router, prefix="/api")
app.include_router(ai.router, prefix="/api")
app.include_router(complaints.router, prefix="/api")
app.include_router(departments.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(notifications.router, prefix="/api")
app.include_router(chatbot.router, prefix="/api")


@app.get("/")
def root():
    return {
        "name": settings.APP_NAME,
        "version": "2.1.0",
        "docs": "/docs",
        "health": "/api/health",
    }
