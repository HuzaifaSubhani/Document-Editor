/**
 * PDFViewer – renders a PDF blob URL inside a native <iframe>.
 *
 * The browser's built-in PDF viewer is used so we get real zoom,
 * text selection and page navigation for free with zero dependencies.
 *
 * Props
 * ─────
 * blobUrl   : string | null   – object URL returned by URL.createObjectURL()
 * loading   : boolean         – shows a spinner while the preview renders
 */

import './PDFViewer.css'

export default function PDFViewer({ blobUrl, loading }) {
  if (loading) {
    return (
      <div className="pdf-viewer pdf-viewer--loading">
        <div className="pdf-spinner" aria-label="Generating preview…" />
        <p className="pdf-viewer__status">Rendering PDF preview…</p>
      </div>
    )
  }

  if (!blobUrl) {
    return (
      <div className="pdf-viewer pdf-viewer--empty">
        <div className="empty-state">
          <div className="empty-state__icon">📄</div>
          <p className="empty-state__title">No preview yet</p>
          <p className="empty-state__desc">
            Click <strong>Preview</strong> to render a pixel-perfect PDF of your
            document using the browser's print engine.
          </p>
        </div>
      </div>
    )
  }

  return (
    <div className="pdf-viewer">
      {/* Append #toolbar=1&view=FitH to request browser's built-in PDF toolbar.
          Some browsers ignore these params – graceful degradation applies. */}
      <iframe
        src={`${blobUrl}#toolbar=1&view=FitH`}
        title="Document PDF Preview"
        className="pdf-viewer__frame"
      />
    </div>
  )
}
