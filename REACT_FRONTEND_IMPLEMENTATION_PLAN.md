# TechScape Architecture Refactor: Separate React Frontend & Existing FastAPI Backend

## 1. Overview & Goal

Refactor TechScape into a decoupled two-tier architecture:
- **Backend (`api/` + `python/`)**: Remains unchanged as a standalone FastAPI REST service exposing `/api/*` endpoints.
- **Frontend (`frontend/`)**: A new, standalone **React + Vite + TypeScript** single-page application (SPA) that replaces the vanilla HTML/CSS/JS dashboard currently served from `dashboard/`.

### Current State Summary
- **Backend**: `api/main.py` exposes all REST endpoints under `/api/*`, configures `CORSMiddleware` (`allow_origins=["*"]`), and currently mounts `dashboard/` as `StaticFiles` at `/`.
- **Current Frontend**: `dashboard/index.html`, `dashboard/app.js`, `dashboard/styles.css`, and `dashboard/data.js` form an 11-tab vanilla JS dashboard making relative `fetch('/api/...')` calls.
- **Containerization**: `Dockerfile` and `docker-compose.yml` currently run a single `techscape` container on port `8000`.
- **Tooling**: Node.js (`v24.12.0`) and npm (`11.6.2`) are available; `Makefile`, `make.ps1`, and `.github/workflows/ci.yml` orchestrate builds and tests.

---

## 2. Target Repository Structure

```text
TechScape/
├── api/                         # Existing FastAPI backend (unchanged)
├── python/                      # Existing services, DB, AI, pipelines (unchanged)
├── frontend/                    # NEW: Standalone React + Vite + TypeScript SPA
│   ├── public/
│   ├── src/
│   │   ├── api/                 # Typed API client & React Query hooks
│   │   ├── components/          # Shared UI (AppShell, Sidebar, Charts, Tables, Modals)
│   │   ├── context/             # Global DatasetLayer state & UI state
│   │   ├── pages/               # 11 feature views (1 per dashboard tab)
│   │   ├── styles/              # Migrated design tokens & global styles
│   │   ├── types/               # TypeScript interfaces for API responses
│   │   ├── App.tsx
│   │   └── main.tsx
│   ├── .env.example             # VITE_API_BASE_URL
│   ├── Dockerfile               # Multi-stage Node build -> Nginx
│   ├── nginx.conf               # SPA routing fallback + optional /api proxy
│   ├── package.json
│   ├── tsconfig.json
│   └── vite.config.ts           # Dev proxy (/api -> http://localhost:8000)
├── dashboard/                   # Legacy static HTML/JS (+ R Shiny) kept until cutover
├── docker-compose.yml           # Updated to orchestrate `backend` + `frontend`
├── Makefile                     # Added frontend targets
├── make.ps1                     # Added frontend targets (Windows)
└── .github/workflows/ci.yml     # Added frontend lint/build checks
```

---

## 3. Implementation Phases

### Phase 1: Backend Boundary Verification (No Logic Changes)
1. **Keep `api/` and `python/` untouched**:
   - All existing endpoints remain as-is:
     - `GET /api/health`
     - `GET /api/jobs`, `GET /api/jobs/{job_id}`, `GET /api/jobs/{job_id}/versions`, `GET /api/jobs/{job_id}/extractions`
     - `GET /api/skills/top`
     - `GET /api/macro`
     - `GET /api/pipeline/runs`, `GET /api/pipeline/quarantine`
     - `GET /api/intelligence/cooccurrence`, `GET /api/intelligence/trends`, `GET /api/intelligence/emerging`, `GET /api/intelligence/roles`
     - `POST /api/agent/query`
     - `GET /api/monitoring/metrics`, `GET /api/monitoring/benchmark`
2. **CORS & Static Mount**:
   - `CORSMiddleware` in `api/main.py` already permits cross-origin requests from a separate frontend dev server (e.g., `http://localhost:5173`).
   - Keep `app.mount("/", StaticFiles(directory=DASHBOARD_DIR, html=True), name="dashboard")` in `api/main.py` during migration so the legacy UI stays available until the React frontend reaches parity. Afterward, optionally remove or gate it behind an environment variable (e.g., `SERVE_LEGACY_DASHBOARD=false`).

---

### Phase 2: Scaffold the React Frontend (`frontend/`)
1. **Create Vite + React + TypeScript project**:
   ```bash
   npm create vite@latest frontend -- --template react-ts
   cd frontend
   npm install
   ```
2. **Install core dependencies**:
   - Routing: `react-router-dom`
   - Server state & caching: `@tanstack/react-query`
   - Data visualization: `recharts` (or `chart.js` + `react-chartjs-2`)
   - Icons: `lucide-react`
3. **Configure Vite dev proxy (`frontend/vite.config.ts`)**:
   - Proxy `/api` requests to `http://localhost:8000` during local development so relative `/api/...` calls work seamlessly without hardcoding hostnames.
4. **Configure environment variables (`frontend/.env.example`)**:
   - `VITE_API_BASE_URL` (defaults to `""` when using Vite proxy or same-origin Nginx reverse proxy; set to `http://localhost:8000` or production API URL when hosted on a separate origin).
5. **Port design tokens**:
   - Migrate color palette, typography (`Inter`, `JetBrains Mono`), spacing, and responsive breakpoints from `dashboard/styles.css` into `frontend/src/styles/`.

---

### Phase 3: Typed API Client & Global State
1. **API Client (`frontend/src/api/client.ts`)**:
   - Create a shared `apiFetch<T>(path, options)` wrapper using `import.meta.env.VITE_API_BASE_URL ?? ""` with consistent error handling.
2. **Endpoint Modules & Types (`frontend/src/api/`, `frontend/src/types/`)**:
   - `jobs.ts`: list jobs (with `dataset_tier`, `career_category`, `seniority_level`, `work_mode`, `search`, `limit`, `offset`), job detail, versions, and extractions.
   - `skills.ts`: top skills by tier and career category.
   - `macro.ts`: DCS/CBSL macroeconomic indicators.
   - `intelligence.ts`: skill co-occurrence, time demand trends, emerging technologies, and role/experience trends.
   - `agent.ts`: `POST /api/agent/query`.
   - `monitoring.ts`: system monitoring metrics, empirical benchmark evaluation, pipeline runs, and quarantined records.
3. **Global Context (`frontend/src/context/DatasetContext.tsx`)**:
   - Manage the 3-way Data Layer switcher (`empirical_baseline`, `live_feed`, `combined`) from the top header so all active views reactively refetch/filter when the user switches datasets.
4. **Application Shell (`frontend/src/components/AppShell.tsx`)**:
   - Responsive sidebar navigation + mobile top bar and drawer matching the navigation structure in `dashboard/index.html`.

---

### Phase 4: Incremental Migration of the 11 Dashboard Views
Migrate each `data-tab` from `dashboard/index.html` and its rendering logic from `dashboard/app.js` into dedicated React pages:

| # | Legacy Tab (`data-tab`) | React Route / Page | Primary API Endpoints Used |
|---|---|---|---|
| 1 | `overview` | `/overview` (`OverviewPage`) | `/api/jobs`, `/api/skills/top`, `/api/macro` |
| 2 | `careers` | `/careers` (`CareersPage`) | `/api/jobs`, `/api/intelligence/roles` |
| 3 | `skills` | `/skills` (`SkillsPage`) | `/api/skills/top`, `/api/intelligence/cooccurrence` |
| 4 | `salary` | `/salary` (`SalaryPage`) | `/api/jobs` |
| 5 | `experience` | `/experience` (`ExperiencePage`) | `/api/jobs`, `/api/intelligence/roles` |
| 6 | `macro` | `/macro` (`MacroPage`) | `/api/macro` |
| 7 | `advisory` | `/advisory` (`AdvisoryPage`) | `/api/jobs`, `/api/skills/top` |
| 8 | `explorer` | `/explorer` (`ExplorerPage`) | `/api/jobs`, `/api/jobs/{job_id}/extractions`, `/api/jobs/{job_id}/versions` |
| 9 | `intelligence` | `/intelligence` (`IntelligencePage`) | `/api/intelligence/cooccurrence`, `trends`, `emerging`, `roles` |
| 10 | `agent` | `/agent` (`AgentPage`) | `POST /api/agent/query` |
| 11 | `monitoring` | `/monitoring` (`MonitoringPage`) | `/api/monitoring/metrics`, `/api/monitoring/benchmark`, `/api/pipeline/*` |

---

### Phase 5: Containerization, Scripts & CI
1. **Frontend Dockerfile (`frontend/Dockerfile`)**:
   - Stage 1 (`node:22-alpine`): `npm ci && npm run build`.
   - Stage 2 (`nginx:alpine`): Copy `dist/` to `/usr/share/nginx/html` and configure `frontend/nginx.conf` with SPA fallback (`try_files $uri /index.html;`) and `/api` proxy pass to `http://backend:8000` (if serving behind one origin).
2. **Update `docker-compose.yml`**:
   - Rename/keep existing service as `backend` (port `8000`, existing `Dockerfile`, `./data:/app/data`, `./outputs:/app/outputs`).
   - Add `frontend` service (port `3000:80` or `5173:80`, `depends_on: [backend]`).
3. **Update `Makefile` & `make.ps1`**:
   - Add `run-frontend` (`npm --prefix frontend run dev`), `build-frontend` (`npm --prefix frontend run build`), and `lint-frontend` (`npm --prefix frontend run lint`).
4. **Update `.github/workflows/ci.yml`**:
   - Add a `frontend` CI job running `npm ci`, `npm run lint`, and `npm run build` in `frontend/`.

---

## 4. Verification & Cutover Checklist
- [ ] Run backend test suite (`pytest tests/`) to confirm zero regressions.
- [ ] Start backend (`uvicorn api.main:app --reload --port 8000`) and frontend (`npm run dev` in `frontend/`) concurrently.
- [ ] Verify all 11 routes, dataset layer switching (`baseline` / `live` / `combined`), job extraction drill-downs, and `POST /api/agent/query`.
- [ ] Verify production build via `docker compose up --build` with separate `backend` and `frontend` containers.
- [ ] Once parity is confirmed, archive or remove static HTML/JS files in `dashboard/` (retaining `dashboard/app.R` and `dashboard/generate_dashboard_data.R` if R Shiny remains in use).
