/**
 * EditorCanvas – TipTap rich-text editor styled as an A4 sheet.
 *
 * Receives `content` (HTML string) and calls `onChange` whenever the document
 * changes.  The parent component is responsible for debouncing onChange before
 * sending it to the backend.
 */

import { useEffect } from 'react'
import { useEditor, EditorContent } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Underline from '@tiptap/extension-underline'
import TextAlign from '@tiptap/extension-text-align'
import TextStyle from '@tiptap/extension-text-style'
import Color from '@tiptap/extension-color'
import Highlight from '@tiptap/extension-highlight'
import Table from '@tiptap/extension-table'
import TableRow from '@tiptap/extension-table-row'
import TableCell from '@tiptap/extension-table-cell'
import TableHeader from '@tiptap/extension-table-header'

import '../styles/document.css'
import EditorToolbar from './EditorToolbar'

// ── TipTap extensions bundle ──────────────────────────────────────────────────

const EXTENSIONS = [
  StarterKit.configure({
    // StarterKit includes: Bold, Italic, Strike, Code, Heading (h1–h6),
    // Paragraph, BulletList, OrderedList, ListItem, Blockquote, HorizontalRule,
    // HardBreak, History (undo/redo)
    heading: { levels: [1, 2, 3, 4, 5, 6] },
  }),
  Underline,
  TextStyle,   // required peer for Color
  Color,
  Highlight.configure({ multicolor: true }),
  TextAlign.configure({ types: ['heading', 'paragraph'] }),
  Table.configure({ resizable: true }),
  TableRow,
  TableCell,
  TableHeader,
]

// ── Component ─────────────────────────────────────────────────────────────────

export default function EditorCanvas({ content, onChange, readOnly = false }) {
  const editor = useEditor({
    extensions: EXTENSIONS,
    content: content || '<p></p>',
    editable: !readOnly,
    editorProps: {
      attributes: {
        // Ensures the ProseMirror div is accessible for placeholder
        'data-placeholder': 'Start writing…',
        spellcheck: 'true',
      },
    },
    onUpdate: ({ editor }) => {
      if (onChange) {
        onChange(editor.getHTML())
      }
    },
  })

  // Sync external content changes (e.g. after uploading a new document)
  useEffect(() => {
    if (!editor) return
    const current = editor.getHTML()
    if (content && content !== current) {
      editor.commands.setContent(content, false /* don't emit onUpdate */)
    }
  }, [content, editor])

  return (
    <div className="editor-canvas-wrapper">
      {!readOnly && editor && <EditorToolbar editor={editor} />}
      <div className="pane__scroll">
        <div className="a4-sheet">
          <EditorContent editor={editor} />
        </div>
      </div>
    </div>
  )
}
