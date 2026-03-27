"""
PDF → clean semantic HTML5 using marker-pdf 1.x.

marker-pdf v1 uses ML models to classify blocks (headers, paragraphs, lists,
tables) and exposes a converter pipeline.  We use the built-in HTMLRenderer so
we get real <h1>–<h3>, <ul>, <ol>, <table> etc. directly, then run a
sanitiser pass to strip anything TipTap wouldn't understand.

API changes from v0 → v1:
  OLD: convert_single_pdf(path, model_list)  +  load_all_models()
  NEW: PdfConverter(artifact_dict=create_model_dict(), ...)(path)
       rendered.html  ← HTMLOutput returned by HTMLRenderer
"""

from __future__ import annotations

import re
from functools import lru_cache

# ── Allowed HTML tags (strict whitelist → TipTap safe) ───────────────────────
_ALLOWED_TAGS = {
    "h1", "h2", "h3", "h4", "h5", "h6",
    "p", "br", "hr",
    "strong", "b", "em", "i", "u", "s", "strike", "del",
    "ul", "ol", "li",
    "table", "thead", "tbody", "tr", "th", "td",
    "blockquote", "pre", "code",
    "a", "img",
    "span", "div",
}

_TAG_PATTERN = re.compile(r"<(/?)(\w+)([^>]*)>", re.IGNORECASE)


def _strip_unsafe_tags(html: str) -> str:
    """Remove any HTML tag not in the allow-list (keeps textual content)."""
    def _replace(match: re.Match) -> str:
        return match.group(0) if match.group(2).lower() in _ALLOWED_TAGS else ""
    return _TAG_PATTERN.sub(_replace, html)


def _sanitise_attributes(html: str) -> str:
    """Strip all attributes except href / src / alt / colspan / rowspan."""
    allowed_attrs = {"href", "src", "alt", "colspan", "rowspan", "target"}
    attr_pattern = re.compile(
        r'\s+(\w[\w-]*)(?:\s*=\s*(?:"[^"]*"|\'[^\']*\'|[^\s>]*))?', re.IGNORECASE
    )

    def _clean_tag(match: re.Match) -> str:
        tag = match.group(2).lower()
        if tag not in _ALLOWED_TAGS:
            return ""
        kept = [
            m.group(0).strip()
            for m in attr_pattern.finditer(match.group(3))
            if m.group(1).lower() in allowed_attrs
        ]
        slash = match.group(1)
        rebuilt = f"<{slash}{tag}"
        if kept:
            rebuilt += " " + " ".join(kept)
        rebuilt += ">"
        return rebuilt

    return _TAG_PATTERN.sub(_clean_tag, html)


# ── Model cache (loaded once per process, reused for every upload) ────────────

@lru_cache(maxsize=1)
def _get_model_dict():
    """Load marker-pdf ML models once and cache them for the process lifetime."""
    from marker.models import create_model_dict  # type: ignore
    return create_model_dict()


# ── Public API ────────────────────────────────────────────────────────────────

def pdf_to_html(pdf_bytes: bytes) -> str:
    """
    Convert raw PDF bytes to sanitised semantic HTML5.

    Steps
    -----
    1. Load ML models (cached after first call via lru_cache).
    2. Run PdfConverter with HTMLRenderer (passed as dotted string).
       PdfConverter also accepts io.BytesIO directly — no temp file needed.
    3. Sanitise: strip unsafe tags, strip unsafe attributes.
    4. Return a clean HTML string.
    """
    try:
        from marker.converters.pdf import PdfConverter  # type: ignore
    except ImportError as exc:
        raise RuntimeError(
            "marker-pdf is not installed. Run: pip install marker-pdf"
        ) from exc

    import io

    model_dict = _get_model_dict()

    # renderer must be a fully-qualified dotted string — PdfConverter calls
    # strings_to_classes([renderer]) internally, which does item.rsplit('.', 1)
    converter = PdfConverter(
        artifact_dict=model_dict,
        renderer="marker.renderers.html.HTMLRenderer",
    )

    # PdfConverter accepts io.BytesIO directly (no temp file required)
    rendered = converter(io.BytesIO(pdf_bytes))
    raw_html: str = rendered.html

    html = _sanitise_attributes(raw_html)
    html = _strip_unsafe_tags(html)
    return html.strip()
