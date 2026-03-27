"""
Docx → clean semantic HTML5 using mammoth.

mammoth maps Word's built-in paragraph styles to standard HTML elements via
an explicit style map.  We then run the same sanitiser pass used by the PDF
converter so TipTap always receives predictable markup.

Why mammoth?
    python-docx gives you the raw XML and forces you to re-implement the whole
    rendering pipeline. mammoth is purpose-built for "Word → readable HTML" and
    its style_map system lets us control the output down to the tag level.
"""

from __future__ import annotations

import io
import re

import mammoth  # pip: mammoth

# ── Reuse the sanitiser logic from the PDF converter ─────────────────────────
from .pdf_converter import _sanitise_attributes, _strip_unsafe_tags  # type: ignore


# ── Explicit mammoth style map ────────────────────────────────────────────────
# Only built-in Word styles are mapped; custom styles fall through to
# mammoth's defaults (usually <p>).

_STYLE_MAP = """
p[style-name='Title']         => h1:fresh
p[style-name='Heading 1']     => h1:fresh
p[style-name='Heading 2']     => h2:fresh
p[style-name='Heading 3']     => h3:fresh
p[style-name='Heading 4']     => h4:fresh
p[style-name='Heading 5']     => h5:fresh
p[style-name='Heading 6']     => h6:fresh
p[style-name='List Paragraph'] => li:fresh
p[style-name='Quote']          => blockquote:fresh
r[style-name='Strong']         => strong
r[style-name='Emphasis']       => em
table                          => table
"""


def docx_to_html(docx_bytes: bytes) -> str:
    """
    Convert raw .docx bytes to sanitised semantic HTML5.

    Parameters
    ----------
    docx_bytes : bytes
        Raw binary content of the .docx file.

    Returns
    -------
    str
        Clean, TipTap-compatible HTML5 string.
    """
    result = mammoth.convert_to_html(
        io.BytesIO(docx_bytes),
        style_map=_STYLE_MAP,
        convert_image=mammoth.images.img_element(
            lambda image: {"src": _encode_image(image)}
        ),
    )

    raw_html: str = result.value  # mammoth's HTML output

    # Run through the same safety pipeline as the PDF converter
    html = _sanitise_attributes(raw_html)
    html = _strip_unsafe_tags(html)

    # Collapse runs of blank lines introduced by mammoth
    html = re.sub(r"(\s*<p>\s*</p>\s*){2,}", "<p></p>", html)

    return html.strip()


# ── Helpers ───────────────────────────────────────────────────────────────────

def _encode_image(image) -> str:
    """
    Embed images as base64 data-URIs so the HTML is self-contained.
    Mammoth calls this for every image found in the docx.
    """
    import base64

    with image.open() as img_file:
        raw = img_file.read()
    content_type = image.content_type or "image/png"
    b64 = base64.b64encode(raw).decode("ascii")
    return f"data:{content_type};base64,{b64}"
