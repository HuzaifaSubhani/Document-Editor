"""
Database engine and session factory.
Configure DATABASE_URL via environment variable or .env file.
"""

import os
from pathlib import Path
from dotenv import load_dotenv
from sqlalchemy import create_engine

# Load .env from the backend directory (works regardless of cwd)
load_dotenv(dotenv_path=Path(__file__).parent / ".env")
from sqlalchemy.orm import sessionmaker, declarative_base

DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql://postgres:postgres@localhost:5432/document_workspace"
)

engine = create_engine(
    DATABASE_URL,
    pool_pre_ping=True,       # reconnects on stale connections
    pool_size=10,
    max_overflow=20,
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)

Base = declarative_base()


def get_db():
    """FastAPI dependency that yields a database session."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()
