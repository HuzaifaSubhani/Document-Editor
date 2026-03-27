# Document Workspace Module

A portable, self-contained **PDF / Docx editing module** built on:

| Layer | Stack |
|---|---|
| Backend | FastAPI · SQLAlchemy · Postgres · Playwright |
| Conversion | marker-pdf (PDF→HTML) · mammoth (Docx→HTML) |
| Frontend | React 18 · Vite · TipTap (headless editor) |
| Export | Playwright print-to-PDF · html2docx |

---

## Project Structure

```
document_module/
├── backend/
│   ├── __init__.py
│   ├── main.py               # FastAPI app factory + lifespan
│   ├── database.py           # SQLAlchemy engine + session
│   ├── requirements.txt
│   ├── models/
│   │   ├── __init__.py
│   │   └── document.py       # Document table (UUID PK, JSONB content)
│   ├── converters/
│   │   ├── __init__.py
│   │   ├── pdf_converter.py  # marker-pdf → sanitised HTML5
│   │   └── docx_converter.py # mammoth → sanitised HTML5
│   └── routes/
│       ├── __init__.py
│       └── documents.py      # /upload /preview /save + CRUD
└── frontend/
    ├── package.json
    ├── vite.config.js
    ├── index.html
    └── src/
        ├── main.jsx
        ├── App.jsx            # Root: Split-pane layout
        ├── components/
        │   ├── EditorCanvas.jsx   # TipTap A4 editor
        │   ├── EditorToolbar.jsx  # Formatting toolbar
        │   ├── EditorToolbar.css
        │   ├── PDFViewer.jsx      # iframe PDF preview
        │   ├── PDFViewer.css
        │   ├── ControlBar.jsx     # Upload / Preview / Save bar
        │   └── ControlBar.css
        ├── hooks/
        │   └── useDocument.js     # All API calls + state
        └── styles/
            ├── app.css            # Shell layout
            └── document.css       # A4 sheet typography
```

---

## Prerequisites

- **Python 3.11 or 3.12** (**required** – Python 3.13+ breaks several ML/imaging transitive deps including Pillow; 3.14 is unsupported)
- **Node.js 20+**
- **PostgreSQL 15+** running locally (or via Docker)
- **Google Chrome / Chromium** (installed by Playwright)

---

## Backend Setup

```bash
# 1. Navigate to the backend folder
cd document_module/backend

# 2. Create and activate a virtual environment
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS / Linux:
source .venv/bin/activate

# 3. Install Python dependencies
pip install -r requirements.txt

# 4. Install Playwright's Chromium browser
playwright install chromium

# 5. Create the Postgres database
createdb document_workspace
# (or use psql: CREATE DATABASE document_workspace;)

# 6. Configure the connection string (optional – defaults to localhost)
#    Create a .env file at document_module/backend/.env:
echo DATABASE_URL=postgresql://postgres:postgres@localhost:5432/document_workspace > .env

# 7. Start the API server (auto-creates tables on first run)
cd ..   # go up to document_module/
uvicorn backend.main:app --reload --host 0.0.0.0 --port 8000
```

The API will be available at **http://localhost:8000**.  
Interactive docs: **http://localhost:8000/docs**

---

## Frontend Setup

```bash
# 1. Navigate to the frontend folder
cd document_module/frontend

# 2. Install Node dependencies
npm install

# 3. Start the Vite dev server
npm run dev
```

Open **http://localhost:5173** in your browser.

> Vite proxies all `/api/*` requests to `http://localhost:8000` automatically.

### Docker (repository root)

- **Postgres only:** `docker compose up -d` — then run backend + frontend locally against `localhost:5432`.
- **Full stack:** `docker compose --profile full up -d --build` — UI at `http://localhost:8080` (nginx proxies `/api` to the API). First API image build is slow and large (marker-pdf / Playwright).

---

## Usage Workflow

1. **Upload** – Click *Upload* and choose a `.pdf` or `.docx` file.
   The backend converts it to semantic HTML5 and stores it in Postgres.

2. **Edit** – The left pane shows a TipTap editor styled as an A4 sheet.
   Use the toolbar to format text, insert tables, change headings, etc.

3. **Preview** – Click *Preview*.
   The backend sends the current HTML to a headless Chromium instance which
   "prints" it to PDF. The result streams back and appears in the right pane
   inside a native `<iframe>` — an exact pixel-perfect rendering.

4. **Save** – Click *Save PDF* or *.docx*.
   The HTML is persisted to Postgres (with version history) and the compiled
   file is downloaded to your machine.

---

## API Reference

| Method | Endpoint | Description |
|--------|----------|-------------|
| `POST` | `/api/upload` | Upload PDF/Docx → returns HTML + metadata |
| `POST` | `/api/preview` | HTML → streaming PDF blob |
| `POST` | `/api/save` | Persist HTML, download PDF or Docx |
| `GET`  | `/api/documents` | List all documents |
| `GET`  | `/api/documents/{id}` | Get one document |
| `DELETE` | `/api/documents/{id}` | Delete a document |
| `GET`  | `/health` | Health check |

---

## Database Schema

The `documents` table uses a **JSONB `content` column** for maximum flexibility:

```json
{
  "html":     "<h1>My Document</h1><p>…</p>",
  "version":  3,
  "doc_type": "resume",
  "history": [
    { "version": 1, "html": "…", "saved_at": "2026-02-23T10:00:00Z" },
    { "version": 2, "html": "…", "saved_at": "2026-02-23T11:30:00Z" }
  ]
}
```

This allows storing **full version history** and adding arbitrary metadata
(tags, document type, collaborators) without schema migrations.

---

## Production Notes

### Backend
- Replace `uvicorn --reload` with Gunicorn + Uvicorn workers:
  ```bash
  gunicorn backend.main:app -k uvicorn.workers.UvicornWorker \
      --workers 4 --bind 0.0.0.0:8000
  ```
- Set `CORS` origins in `main.py` to your actual frontend domain.
- Use a connection pooler (PgBouncer) in front of Postgres for high load.

### Frontend
```bash
npm run build      # outputs to frontend/dist/
```
Serve `dist/` with Nginx, Caddy, or any static host.

---

## Troubleshooting

| Problem | Fix |
|---------|-----|
| `marker-pdf` slow on first run | It downloads ML model weights (~1 GB). Subsequent runs are fast. |
| `playwright install` fails | Run with `--with-deps` flag: `playwright install chromium --with-deps` |
| Postgres connection refused | Check `DATABASE_URL` and that `pg_hba.conf` allows local connections. |
| Large PDF times out | Increase `timeout` in `documents.py → _html_to_pdf()` and in the axios call inside `useDocument.js`. |
