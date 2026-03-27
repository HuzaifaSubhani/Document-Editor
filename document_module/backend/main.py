"""
FastAPI application entry point.

Run in development:
    uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000

Run in production (Gunicorn + Uvicorn workers):
    gunicorn backend.main:app -k uvicorn.workers.UvicornWorker \
        --workers 4 --bind 0.0.0.0:8000
"""

import os
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .database import Base, engine
from .routes import router


# ── Lifespan: create tables + pre-warm ML models on startup ──────────────────

@asynccontextmanager
async def lifespan(app: FastAPI):
    # Create all tables that don't yet exist (idempotent for production too)
    Base.metadata.create_all(bind=engine)

    # Pre-load marker-pdf ML models in a thread so the first PDF upload
    # doesn't time out waiting for model weights to download/load.
    import asyncio
    import logging
    logger = logging.getLogger("uvicorn.error")
    async def _prewarm():
        try:
            loop = asyncio.get_running_loop()
            logger.info("[startup] Loading marker-pdf ML models (first run may download weights)...")
            await loop.run_in_executor(None, _load_models)
            logger.info("[startup] marker-pdf models ready.")
        except Exception as exc:
            logger.warning(f"[startup] marker-pdf model pre-warm failed: {exc} — models will load on first upload.")
    asyncio.create_task(_prewarm())
    yield


def _load_models():
    """Trigger the lru_cache so models are loaded once at startup."""
    from .converters.pdf_converter import _get_model_dict
    _get_model_dict()


# ── Application factory ───────────────────────────────────────────────────────

app = FastAPI(
    title="Document Workspace API",
    description=(
        "Upload, convert, edit, preview and save PDF/Docx documents. "
        "Uses marker-pdf and mammoth for ingestion, Playwright for rendering."
    ),
    version="1.0.0",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
# Set ALLOWED_ORIGINS="http://localhost:8080,https://app.example.com" for deployment.
_default_origins = [
    "http://localhost:5173",
    "http://localhost:5174",
    "http://localhost:5175",
    "http://localhost:3000",
    "http://localhost:8080",
    "http://127.0.0.1:8080",
]
_env_origins = os.getenv("ALLOWED_ORIGINS", "").strip()
_cors_origins = (
    [o.strip() for o in _env_origins.split(",") if o.strip()]
    if _env_origins
    else _default_origins
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routes ────────────────────────────────────────────────────────────────────
app.include_router(router)


# ── Health check ─────────────────────────────────────────────────────────────

@app.get("/health", tags=["health"])
async def health():
    return {"status": "ok"}
