# Document-Editor

Portable **PDF / DOCX → HTML** workspace: FastAPI + Postgres + React (TipTap), with PDF preview via Playwright.

Detailed setup lives in [`document_module/README.md`](document_module/README.md).

## Quick start (team / local)

**1. Database only (recommended for day-to-day dev)**

```bash
docker compose up -d
```

Then from `document_module/`, run the backend and frontend as described in the module README (`DATABASE_URL` should point at `localhost:5432`).

**2. Full stack in Docker (demo or shared host)**

First build downloads ML weights for PDF conversion — can take a long time and several GB of disk.

```bash
docker compose --profile full up -d --build
```

- App UI: [http://localhost:8080](http://localhost:8080)  
- API (direct): [http://localhost:8000](http://localhost:8000)  
- Set `ALLOWED_ORIGINS` on the API service if you use another host name.

## Environment

| Variable | Where | Purpose |
|----------|--------|---------|
| `DATABASE_URL` | Backend | Postgres connection string |
| `ALLOWED_ORIGINS` | Backend | Comma-separated CORS origins |
| `VITE_API_URL` | Frontend build | API base URL (Docker web image uses `/api`) |

Do not commit `.env` files; use `.env.example` files as templates.
