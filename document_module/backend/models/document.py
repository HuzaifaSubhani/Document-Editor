"""
SQLAlchemy model for a Document record.

content_html  – stores the editable HTML in a JSONB column so version
                history and extra metadata (doc_type, tags, etc.) can
                live alongside the HTML without a schema change.

                Shape stored:
                {
                  "html": "<p>...</p>",
                  "version": 1,
                  "doc_type": "resume" | "report" | "generic",
                  "history": [
                    {"version": 0, "html": "...", "saved_at": "ISO-8601"}
                  ]
                }
"""

import uuid
from datetime import datetime, timezone

from sqlalchemy import Column, String, LargeBinary, DateTime, Integer
from sqlalchemy.dialects.postgresql import JSONB, UUID

from ..database import Base


class Document(Base):
    __tablename__ = "documents"

    # ── Primary key ──────────────────────────────────────────────────────────
    id = Column(
        UUID(as_uuid=True),
        primary_key=True,
        default=uuid.uuid4,
        index=True,
    )

    # ── File metadata ────────────────────────────────────────────────────────
    original_filename = Column(String(512), nullable=False)
    file_type = Column(String(16), nullable=False)          # "pdf" | "docx"
    file_size_bytes = Column(Integer, nullable=True)

    # ── Original binary so users can always re-download it untouched ─────────
    original_bytes = Column(LargeBinary, nullable=False)

    # ── Editable content + version history in a single JSONB column ──────────
    # Shape:  {"html": str, "version": int, "doc_type": str, "history": list}
    content = Column(JSONB, nullable=False, default=dict)

    # ── Timestamps ───────────────────────────────────────────────────────────
    created_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        nullable=False,
    )
    updated_at = Column(
        DateTime(timezone=True),
        default=lambda: datetime.now(timezone.utc),
        onupdate=lambda: datetime.now(timezone.utc),
        nullable=False,
    )

    def current_html(self) -> str:
        return (self.content or {}).get("html", "")

    def version(self) -> int:
        return (self.content or {}).get("version", 0)

    def snapshot_history(self) -> list:
        return (self.content or {}).get("history", [])
