/**
 * useDocument – central state manager for the document workspace.
 *
 * Responsibilities
 * ────────────────
 * 1. Upload a PDF / Docx to the backend and receive the parsed HTML.
 * 2. Track the working HTML (updated as the user types in TipTap).
 * 3. Request a PDF preview from the backend and expose a blob URL.
 * 4. Save the HTML back to Postgres and trigger a file download.
 * 5. Manage loading / error states for every async operation.
 *
 * The hook intentionally owns all axios calls so components remain pure UI.
 */

import { useState, useCallback, useRef, useEffect } from 'react'
import axios from 'axios'

// Dev: hit the API directly so multipart boundaries are not mangled by some proxies.
// Prod (Docker/nginx): same-origin `/api` unless VITE_API_URL is set.
function apiBase() {
  const v = import.meta.env.VITE_API_URL
  if (v != null && String(v).trim() !== '') return String(v).replace(/\/$/, '')
  return import.meta.env.DEV ? 'http://localhost:8000/api' : '/api'
}
const API = apiBase()

// ── Debounce helper ───────────────────────────────────────────────────────────

function useDebounce(value, delay = 500) {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

// ── Hook ──────────────────────────────────────────────────────────────────────

export function useDocument() {
  // ── Core state ──────────────────────────────────────────────────────────────
  const [documentMeta, setDocumentMeta]   = useState(null)   // DocumentDetail
  const [html, setHtml]                   = useState('')      // live editor HTML
  const [previewBlobUrl, setPreviewBlobUrl] = useState(null)  // object URL

  // ── Loading flags ────────────────────────────────────────────────────────────
  const [uploading, setUploading]   = useState(false)
  const [previewing, setPreviewing] = useState(false)
  const [saving, setSaving]         = useState(false)

  // ── Toast / error state ──────────────────────────────────────────────────────
  const [toasts, setToasts] = useState([])  // [{ id, message, type }]

  // Revoke the previous blob URL when a new one is set (memory hygiene)
  const prevBlobRef = useRef(null)

  const addToast = useCallback((message, type = 'info') => {
    const id = Date.now()
    setToasts((t) => [...t, { id, message, type }])
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 4000)
  }, [])

  // ── Upload ────────────────────────────────────────────────────────────────────

  const uploadFile = useCallback(async (file) => {
    setUploading(true)
    try {
      const form = new FormData()
      form.append('file', file)
      form.append('doc_type', 'generic')

      const { data } = await axios.post(`${API}/upload`, form, {
        headers: { 'Content-Type': 'multipart/form-data' },
        timeout: 600_000,   // 10 min — first run downloads marker-pdf ML model weights
      })

      setDocumentMeta(data)
      setHtml(data.html)
      // Clear any stale preview when uploading a new document
      if (prevBlobRef.current) {
        URL.revokeObjectURL(prevBlobRef.current)
      }
      setPreviewBlobUrl(null)
      addToast(`"${file.name}" uploaded and converted successfully.`, 'success')
    } catch (err) {
      const detail = err.response?.data?.detail ?? err.message
      addToast(`Upload failed: ${detail}`, 'error')
    } finally {
      setUploading(false)
    }
  }, [addToast])

  // ── Preview ───────────────────────────────────────────────────────────────────

  const requestPreview = useCallback(async (currentHtml) => {
    if (!currentHtml) return
    setPreviewing(true)
    try {
      const response = await axios.post(
        `${API}/preview`,
        { html: currentHtml },
        { responseType: 'blob', timeout: 60_000 },
      )

      // Revoke the old URL before creating a new one
      if (prevBlobRef.current) {
        URL.revokeObjectURL(prevBlobRef.current)
      }
      const url = URL.createObjectURL(response.data)
      prevBlobRef.current = url
      setPreviewBlobUrl(url)
    } catch (err) {
      const detail = err.response?.data?.detail ?? err.message
      addToast(`Preview failed: ${detail}`, 'error')
    } finally {
      setPreviewing(false)
    }
  }, [addToast])

  // ── Save ──────────────────────────────────────────────────────────────────────

  const saveDocument = useCallback(async (currentHtml, outputFormat = 'pdf') => {
    if (!documentMeta) return
    setSaving(true)
    try {
      const response = await axios.post(
        `${API}/save`,
        {
          document_id: documentMeta.id,
          html: currentHtml,
          output_format: outputFormat,
        },
        { responseType: 'blob', timeout: 90_000 },
      )

      // Trigger browser download
      const ext  = outputFormat === 'pdf' ? 'pdf' : 'docx'
      const name = documentMeta.original_filename.replace(/\.\w+$/, '') + `.${ext}`
      const url  = URL.createObjectURL(response.data)
      const a    = document.createElement('a')
      a.href     = url
      a.download = name
      a.click()
      URL.revokeObjectURL(url)

      // Bump the version badge in the UI
      setDocumentMeta((m) => m ? { ...m, version: m.version + 1 } : m)
      addToast(`Saved and downloaded as ${name}`, 'success')
    } catch (err) {
      const detail = err.response?.data?.detail ?? err.message
      addToast(`Save failed: ${detail}`, 'error')
    } finally {
      setSaving(false)
    }
  }, [documentMeta, addToast])

  // ── Cleanup on unmount ────────────────────────────────────────────────────────

  useEffect(() => {
    return () => {
      if (prevBlobRef.current) URL.revokeObjectURL(prevBlobRef.current)
    }
  }, [])

  return {
    // state
    documentMeta,
    html,
    previewBlobUrl,
    toasts,
    // flags
    uploading,
    previewing,
    saving,
    // actions
    setHtml,
    uploadFile,
    requestPreview,
    saveDocument,
  }
}
