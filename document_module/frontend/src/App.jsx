/**
 * App – root component.
 *
 * Layout
 * ──────
 *  ┌──────────────────────────────────────────────────────────┐
 *  │  ControlBar (Upload / Preview / Save)                    │
 *  ├─────────────────────────┬────────────────────────────────┤
 *  │  Left pane              │  Right pane                    │
 *  │                         │                                │
 *  │  EDITOR                 │  PREVIEW                       │
 *  │  TipTap (A4 sheet)      │  Literal PDF via <iframe>      │
 *  │                         │                                │
 *  └─────────────────────────┴────────────────────────────────┘
 *
 * The two panes are separated by a draggable splitter (react-split).
 */

import { useRef, useCallback, useEffect } from 'react'
import Split from 'react-split'

import { useDocument } from './hooks/useDocument'
import ControlBar    from './components/ControlBar'
import EditorCanvas  from './components/EditorCanvas'
import PDFViewer     from './components/PDFViewer'

import './styles/app.css'

export default function App() {
  const {
    documentMeta,
    html,
    previewBlobUrl,
    toasts,
    uploading,
    previewing,
    saving,
    setHtml,
    uploadFile,
    requestPreview,
    saveDocument,
  } = useDocument()

  // Keep a stable ref to the latest html so the preview button always has it
  const htmlRef = useRef(html)
  useEffect(() => { htmlRef.current = html }, [html])

  const handlePreview = useCallback(() => {
    requestPreview(htmlRef.current)
  }, [requestPreview])

  const handleSave = useCallback((fmt) => {
    saveDocument(htmlRef.current, fmt)
  }, [saveDocument])

  return (
    <div className="workspace">

      {/* ── Top bar ─────────────────────────────────────────────────────── */}
      <ControlBar
        documentMeta={documentMeta}
        onUpload={uploadFile}
        onPreview={handlePreview}
        onSave={handleSave}
        uploading={uploading}
        previewing={previewing}
        saving={saving}
      />

      {/* ── Body: split editor + preview ────────────────────────────────── */}
      <div className="workspace__body">
        <Split
          className="split-wrapper"
          sizes={[50, 50]}
          minSize={320}
          gutterSize={4}
          direction="horizontal"
          style={{ display: 'flex', flex: 1, minHeight: 0 }}
        >
          {/* ── Left pane: Editor ──────────────────────────────────────── */}
          <div className="pane">
            <div className="pane__label">Editor</div>
            {documentMeta ? (
              <EditorCanvas
                content={html}
                onChange={setHtml}
              />
            ) : (
              <div className="pane__scroll">
                <div className="empty-state">
                  <div className="empty-state__icon">📝</div>
                  <p className="empty-state__title">No document open</p>
                  <p className="empty-state__desc">
                    Upload a PDF or DOCX file using the button above to begin
                    editing.
                  </p>
                </div>
              </div>
            )}
          </div>

          {/* ── Right pane: Preview ────────────────────────────────────── */}
          <div className="pane">
            <div className="pane__label">PDF Preview</div>
            <PDFViewer
              blobUrl={previewBlobUrl}
              loading={previewing}
            />
          </div>
        </Split>
      </div>

      {/* ── Toast notifications ─────────────────────────────────────────── */}
      <div className="toast-container" role="status" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast--${t.type}`}>
            {t.message}
          </div>
        ))}
      </div>

    </div>
  )
}
