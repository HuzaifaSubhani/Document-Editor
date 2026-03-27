"""
Document management routes.

POST /upload  – ingest a PDF or Docx, convert to HTML, persist to Postgres.
POST /preview – render HTML to PDF via Playwright and stream back to the client.
POST /save    – update HTML in Postgres and return a compiled PDF or Docx file.
GET  /documents         – list all documents (id, filename, type, timestamps).
GET  /documents/{id}    – fetch a single document's HTML.
DELETE /documents/{id}  – remove a document record.
"""

from __future__ import annotations

import asyncio
import io
import uuid
from datetime import datetime, timezone
from typing import Literal

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy.orm import Session

from ..database import get_db
from ..models.document import Document
from ..converters import docx_to_html, pdf_to_html

router = APIRouter(prefix="/api", tags=["documents"])

# ── Constants ─────────────────────────────────────────────────────────────────

ALLOWED_TYPES = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document": "docx",
    "application/msword": "docx",
}

MAX_UPLOAD_BYTES = 50 * 1024 * 1024  # 50 MB


# ── Pydantic schemas ──────────────────────────────────────────────────────────

class DocumentMeta(BaseModel):
    id: str
    original_filename: str
    file_type: str
    file_size_bytes: int | None
    version: int
    doc_type: str
    created_at: datetime
    updated_at: datetime

    model_config = {"from_attributes": True}


class DocumentDetail(DocumentMeta):
    html: str


class PreviewRequest(BaseModel):
    html: str


class SaveRequest(BaseModel):
    document_id: str
    html: str
    output_format: Literal["pdf", "docx"] = "pdf"


# ── Upload ────────────────────────────────────────────────────────────────────

@router.post("/upload", response_model=DocumentDetail, status_code=status.HTTP_201_CREATED)
async def upload_document(
    file: UploadFile = File(...),
    doc_type: str = Form("generic"),
    db: Session = Depends(get_db),
):
    """
    Accepts a .pdf or .docx, converts it to HTML, and persists it.
    Returns the document metadata + initial HTML.
    """
    raw_bytes = await file.read()

    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail=f"File exceeds maximum size of {MAX_UPLOAD_BYTES // (1024*1024)} MB.",
        )

    content_type = file.content_type or ""
    file_type = ALLOWED_TYPES.get(content_type)

    # Fallback: infer from extension if content-type is missing/wrong
    if file_type is None:
        filename_lower = (file.filename or "").lower()
        if filename_lower.endswith(".pdf"):
            file_type = "pdf"
        elif filename_lower.endswith(".docx"):
            file_type = "docx"

    if file_type is None:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF and DOCX files are supported.",
        )

    # Run conversion in a thread pool so the event loop is not blocked
    loop = asyncio.get_running_loop()
    if file_type == "pdf":
        converter = pdf_to_html
    else:
        converter = docx_to_html

    try:
        html: str = await loop.run_in_executor(None, converter, raw_bytes)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=f"Conversion failed: {exc}",
        ) from exc

    doc = Document(
        original_filename=file.filename or "untitled",
        file_type=file_type,
        file_size_bytes=len(raw_bytes),
        original_bytes=raw_bytes,
        content={
            "html": html,
            "version": 1,
            "doc_type": doc_type,
            "history": [],
        },
    )
    db.add(doc)
    db.commit()
    db.refresh(doc)

    return _to_detail(doc)


# ── Preview ───────────────────────────────────────────────────────────────────

@router.post("/preview")
async def preview_document(body: PreviewRequest):
    """
    Receives raw HTML, renders it using Playwright, and streams back a PDF blob.
    The frontend embeds this blob in an <iframe> for a pixel-perfect preview.
    """
    pdf_bytes = await _html_to_pdf(body.html)
    return StreamingResponse(
        io.BytesIO(pdf_bytes),
        media_type="application/pdf",
        headers={"Content-Disposition": "inline; filename=preview.pdf"},
    )


# ── Save ──────────────────────────────────────────────────────────────────────

@router.post("/save")
async def save_document(body: SaveRequest, db: Session = Depends(get_db)):
    """
    Saves updated HTML back to Postgres (with history snapshot) and returns
    the compiled file as a download.
    """
    doc = _get_document_or_404(db, body.document_id)

    # Snapshot current version into history before overwriting
    history = doc.snapshot_history()
    history.append({
        "version": doc.version(),
        "html": doc.current_html(),
        "saved_at": datetime.now(timezone.utc).isoformat(),
    })

    doc.content = {
        **doc.content,
        "html": body.html,
        "version": doc.version() + 1,
        "history": history,
    }
    db.commit()
    db.refresh(doc)

    if body.output_format == "pdf":
        file_bytes = await _html_to_pdf(body.html)
        media_type = "application/pdf"
        download_name = "document.pdf"
    else:
        file_bytes = await _html_to_docx(body.html, doc.original_filename)
        media_type = (
            "application/vnd.openxmlformats-officedocument"
            ".wordprocessingml.document"
        )
        download_name = "document.docx"

    return StreamingResponse(
        io.BytesIO(file_bytes),
        media_type=media_type,
        headers={"Content-Disposition": f'attachment; filename="{download_name}"'},
    )


# ── List / Detail / Delete ────────────────────────────────────────────────────

@router.get("/documents", response_model=list[DocumentMeta])
def list_documents(db: Session = Depends(get_db)):
    docs = db.query(Document).order_by(Document.created_at.desc()).all()
    return [_to_meta(d) for d in docs]


@router.get("/documents/{document_id}", response_model=DocumentDetail)
def get_document(document_id: str, db: Session = Depends(get_db)):
    doc = _get_document_or_404(db, document_id)
    return _to_detail(doc)


@router.delete("/documents/{document_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document(document_id: str, db: Session = Depends(get_db)):
    doc = _get_document_or_404(db, document_id)
    db.delete(doc)
    db.commit()


# ── Internal helpers ──────────────────────────────────────────────────────────

def _get_document_or_404(db: Session, document_id: str) -> Document:
    try:
        uid = uuid.UUID(document_id)
    except ValueError:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid UUID.")

    doc = db.query(Document).filter(Document.id == uid).first()
    if not doc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Document not found.")
    return doc


def _to_meta(doc: Document) -> dict:
    return {
        "id": str(doc.id),
        "original_filename": doc.original_filename,
        "file_type": doc.file_type,
        "file_size_bytes": doc.file_size_bytes,
        "version": doc.version(),
        "doc_type": (doc.content or {}).get("doc_type", "generic"),
        "created_at": doc.created_at,
        "updated_at": doc.updated_at,
    }


def _to_detail(doc: Document) -> dict:
    return {**_to_meta(doc), "html": doc.current_html()}


# ── Playwright helpers ────────────────────────────────────────────────────────

_A4_CSS = """
  @page { size: A4; margin: 20mm; }
  body {
    font-family: 'Times New Roman', Times, serif;
    font-size: 12pt;
    line-height: 1.5;
    color: #000;
  }
  h1 { font-size: 22pt; margin: 0 0 12pt; }
  h2 { font-size: 18pt; margin: 10pt 0 8pt; }
  h3 { font-size: 14pt; margin: 8pt 0 6pt; }
  p  { margin: 0 0 8pt; }
  ul, ol { margin: 0 0 8pt 20pt; }
  table { border-collapse: collapse; width: 100%; }
  td, th { border: 1px solid #555; padding: 4pt 6pt; }
"""


async def _html_to_pdf(html: str) -> bytes:
    """
    Renders the HTML string to a PDF using Playwright's print-to-PDF.
    This guarantees a pixel-perfect, CSS-faithful output because the browser
    actually renders and prints the page — no manual drawing required.
    """
    try:
        from playwright.async_api import async_playwright  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "playwright is not installed. "
            "Run: pip install playwright && playwright install chromium"
        ) from exc

    full_html = f"""<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <style>{_A4_CSS}</style>
</head>
<body>{html}</body>
</html>"""

    async with async_playwright() as pw:
        browser = await pw.chromium.launch(args=["--no-sandbox"])
        page = await browser.new_page()
        await page.set_content(full_html, wait_until="networkidle")
        pdf_bytes = await page.pdf(
            format="A4",
            print_background=True,
            margin={"top": "20mm", "bottom": "20mm", "left": "20mm", "right": "20mm"},
        )
        await browser.close()

    return pdf_bytes


async def _html_to_docx(html: str, original_filename: str) -> bytes:
    """
    Converts HTML → Docx using html2docx (pure Python, no headless browser).
    This is used only for the "Save as Docx" path.
    """
    try:
        from html2docx import html2docx  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "html2docx is not installed. Run: pip install html2docx"
        ) from exc

    buffer = html2docx(html, title=original_filename)
    return buffer.getvalue()
