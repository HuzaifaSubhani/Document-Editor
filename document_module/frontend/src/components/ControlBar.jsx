/**
 * ControlBar – top application bar.
 *
 * Slots
 * ─────
 * Upload   – opens a file picker for PDF / Docx
 * Preview  – triggers HTML-to-PDF render via backend
 * Save PDF – persists + downloads as PDF
 * Save Docx– persists + downloads as Docx
 * Doc info – filename + version badge (when a document is loaded)
 */

import './ControlBar.css'

export default function ControlBar({
  documentMeta,
  onUpload,
  onPreview,
  onSave,
  uploading,
  previewing,
  saving,
}) {
  const busy = uploading || previewing || saving

  return (
    <header className="control-bar" role="banner">
      {/* ── Brand ─────────────────────────────────────────────────────────── */}
      <div className="control-bar__brand">
        <span className="control-bar__logo" aria-hidden="true">✦</span>
        <span className="control-bar__title">Document Workspace</span>
      </div>

      {/* ── Document info ─────────────────────────────────────────────────── */}
      {documentMeta && (
        <div className="control-bar__doc-info">
          <span className="doc-info__filename" title={documentMeta.original_filename}>
            {documentMeta.original_filename}
          </span>
          <span className="doc-info__badge doc-info__badge--type">
            {documentMeta.file_type.toUpperCase()}
          </span>
          <span className="doc-info__badge doc-info__badge--version">
            v{documentMeta.version}
          </span>
        </div>
      )}

      {/* ── Spacer ────────────────────────────────────────────────────────── */}
      <div className="control-bar__spacer" />

      {/* ── Actions ───────────────────────────────────────────────────────── */}
      <div className="control-bar__actions">

        {/* Upload */}
        <label
          className={`cb-btn cb-btn--secondary${uploading ? ' cb-btn--busy' : ''}`}
          title="Upload a PDF or DOCX file"
        >
          {uploading ? <Spinner /> : <Icon ch="⬆" />}
          Upload
          <input
            type="file"
            accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
            className="cb-btn__file-input"
            onChange={(e) => {
              const file = e.target.files?.[0]
              if (file) onUpload(file)
              e.target.value = ''  // reset so same file can be re-uploaded
            }}
            disabled={busy}
          />
        </label>

        {/* Preview */}
        <button
          type="button"
          className={`cb-btn cb-btn--primary${previewing ? ' cb-btn--busy' : ''}`}
          onClick={onPreview}
          disabled={busy || !documentMeta}
          title="Render a pixel-perfect PDF preview (Playwright)"
        >
          {previewing ? <Spinner /> : <Icon ch="👁" />}
          Preview
        </button>

        {/* Save */}
        <div className="cb-btn-group">
          <button
            type="button"
            className={`cb-btn cb-btn--success${saving ? ' cb-btn--busy' : ''}`}
            onClick={() => onSave('pdf')}
            disabled={busy || !documentMeta}
            title="Save changes and download as PDF"
          >
            {saving ? <Spinner /> : <Icon ch="💾" />}
            Save PDF
          </button>
          <button
            type="button"
            className="cb-btn cb-btn--success cb-btn--docx"
            onClick={() => onSave('docx')}
            disabled={busy || !documentMeta}
            title="Save changes and download as DOCX"
          >
            .docx
          </button>
        </div>

      </div>
    </header>
  )
}

// ── Micro-components ──────────────────────────────────────────────────────────

const Icon = ({ ch }) => <span className="cb-icon" aria-hidden="true">{ch}</span>

const Spinner = () => (
  <svg className="cb-spinner" viewBox="0 0 24 24" fill="none" aria-hidden="true">
    <circle cx="12" cy="12" r="10" stroke="currentColor" strokeWidth="3" strokeOpacity="0.25" />
    <path d="M22 12a10 10 0 0 0-10-10" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
  </svg>
)
