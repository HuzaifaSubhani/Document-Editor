/**
 * EditorToolbar – formatting toolbar for the TipTap editor.
 *
 * Groups: History | Format | Alignment | Color | Lists | Blocks | Table
 */

import './EditorToolbar.css'

// ── Icon helpers (Unicode fallbacks – zero external deps) ─────────────────────

const Icon = ({ ch, title }) => (
  <span title={title} aria-label={title} style={{ fontStyle: 'normal' }}>
    {ch}
  </span>
)

// ── Separator ─────────────────────────────────────────────────────────────────

const Sep = () => <span className="toolbar__sep" />

// ── Single toolbar button ─────────────────────────────────────────────────────

function Btn({ active, disabled, onClick, title, children }) {
  return (
    <button
      type="button"
      className={`toolbar__btn${active ? ' toolbar__btn--active' : ''}`}
      disabled={disabled}
      onClick={onClick}
      title={title}
      aria-pressed={active}
    >
      {children}
    </button>
  )
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function EditorToolbar({ editor }) {
  if (!editor) return null

  const can = editor.can()

  return (
    <div className="toolbar" role="toolbar" aria-label="Text formatting">

      {/* ── History ──────────────────────────────────────────────────────── */}
      <Btn
        title="Undo (Ctrl+Z)"
        disabled={!can.undo()}
        onClick={() => editor.chain().focus().undo().run()}
      >
        <Icon ch="↩" title="undo" />
      </Btn>
      <Btn
        title="Redo (Ctrl+Shift+Z)"
        disabled={!can.redo()}
        onClick={() => editor.chain().focus().redo().run()}
      >
        <Icon ch="↪" title="redo" />
      </Btn>

      <Sep />

      {/* ── Heading selector ─────────────────────────────────────────────── */}
      <select
        className="toolbar__select"
        title="Text style"
        value={
          editor.isActive('heading', { level: 1 }) ? 'h1'
          : editor.isActive('heading', { level: 2 }) ? 'h2'
          : editor.isActive('heading', { level: 3 }) ? 'h3'
          : editor.isActive('heading', { level: 4 }) ? 'h4'
          : 'p'
        }
        onChange={(e) => {
          const v = e.target.value
          if (v === 'p') editor.chain().focus().setParagraph().run()
          else editor.chain().focus().toggleHeading({ level: Number(v[1]) }).run()
        }}
      >
        <option value="p">Paragraph</option>
        <option value="h1">Heading 1</option>
        <option value="h2">Heading 2</option>
        <option value="h3">Heading 3</option>
        <option value="h4">Heading 4</option>
      </select>

      <Sep />

      {/* ── Inline formatting ─────────────────────────────────────────────── */}
      <Btn
        active={editor.isActive('bold')}
        title="Bold (Ctrl+B)"
        onClick={() => editor.chain().focus().toggleBold().run()}
      >
        <strong>B</strong>
      </Btn>
      <Btn
        active={editor.isActive('italic')}
        title="Italic (Ctrl+I)"
        onClick={() => editor.chain().focus().toggleItalic().run()}
      >
        <em>I</em>
      </Btn>
      <Btn
        active={editor.isActive('underline')}
        title="Underline (Ctrl+U)"
        onClick={() => editor.chain().focus().toggleUnderline().run()}
      >
        <span style={{ textDecoration: 'underline' }}>U</span>
      </Btn>
      <Btn
        active={editor.isActive('strike')}
        title="Strikethrough"
        onClick={() => editor.chain().focus().toggleStrike().run()}
      >
        <span style={{ textDecoration: 'line-through' }}>S</span>
      </Btn>
      <Btn
        active={editor.isActive('highlight')}
        title="Highlight"
        onClick={() => editor.chain().focus().toggleHighlight().run()}
      >
        <Icon ch="🖊" title="highlight" />
      </Btn>
      <Btn
        active={editor.isActive('code')}
        title="Inline code"
        onClick={() => editor.chain().focus().toggleCode().run()}
      >
        <Icon ch="&lt;/&gt;" title="code" />
      </Btn>

      <Sep />

      {/* ── Text alignment ────────────────────────────────────────────────── */}
      {['left', 'center', 'right', 'justify'].map((align) => (
        <Btn
          key={align}
          active={editor.isActive({ textAlign: align })}
          title={`Align ${align}`}
          onClick={() => editor.chain().focus().setTextAlign(align).run()}
        >
          <Icon ch={align === 'left' ? '⬅' : align === 'center' ? '↔' : align === 'right' ? '➡' : '≡'} title={align} />
        </Btn>
      ))}

      <Sep />

      {/* ── Lists ─────────────────────────────────────────────────────────── */}
      <Btn
        active={editor.isActive('bulletList')}
        title="Bullet list"
        onClick={() => editor.chain().focus().toggleBulletList().run()}
      >
        <Icon ch="• ≡" title="bullet list" />
      </Btn>
      <Btn
        active={editor.isActive('orderedList')}
        title="Numbered list"
        onClick={() => editor.chain().focus().toggleOrderedList().run()}
      >
        <Icon ch="1. ≡" title="ordered list" />
      </Btn>

      <Sep />

      {/* ── Blocks ────────────────────────────────────────────────────────── */}
      <Btn
        active={editor.isActive('blockquote')}
        title="Blockquote"
        onClick={() => editor.chain().focus().toggleBlockquote().run()}
      >
        <Icon ch="❝" title="blockquote" />
      </Btn>
      <Btn
        active={editor.isActive('codeBlock')}
        title="Code block"
        onClick={() => editor.chain().focus().toggleCodeBlock().run()}
      >
        <Icon ch="{ }" title="code block" />
      </Btn>
      <Btn
        title="Horizontal rule"
        onClick={() => editor.chain().focus().setHorizontalRule().run()}
      >
        <Icon ch="—" title="hr" />
      </Btn>

      <Sep />

      {/* ── Table ─────────────────────────────────────────────────────────── */}
      <Btn
        title="Insert table (3×3)"
        onClick={() =>
          editor.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run()
        }
      >
        <Icon ch="⊞" title="table" />
      </Btn>
      {editor.isActive('table') && (
        <>
          <Btn title="Add column after"  onClick={() => editor.chain().focus().addColumnAfter().run()}>+col</Btn>
          <Btn title="Delete column"     onClick={() => editor.chain().focus().deleteColumn().run()}>-col</Btn>
          <Btn title="Add row after"     onClick={() => editor.chain().focus().addRowAfter().run()}>+row</Btn>
          <Btn title="Delete row"        onClick={() => editor.chain().focus().deleteRow().run()}>-row</Btn>
          <Btn title="Delete table"      onClick={() => editor.chain().focus().deleteTable().run()}>del⊞</Btn>
        </>
      )}

      <Sep />

      {/* ── Font colour ───────────────────────────────────────────────────── */}
      <label className="toolbar__color-label" title="Text colour">
        <span style={{ borderBottom: '3px solid currentColor' }}>A</span>
        <input
          type="color"
          className="toolbar__color-input"
          defaultValue="#000000"
          onChange={(e) => editor.chain().focus().setColor(e.target.value).run()}
        />
      </label>

    </div>
  )
}
