# TechScape AI – Deployment Guide

## 1. Local Development Server (FastAPI + Dashboard)
```powershell
pip install -r requirements.txt
python -m python.db.seed
python -m uvicorn api.main:app --reload --port 8000
```
- Dashboard: `http://127.0.0.1:8000/`
- Swagger API Docs: `http://127.0.0.1:8000/docs`
- Monitoring Telemetry: `http://127.0.0.1:8000/api/monitoring/metrics`

## 2. Optional Cloud LLM Configuration
Set environment variables (or copy `.env.example` to `.env`):
- `TECHSCAPE_LLM_PROVIDER=openai`
- `TECHSCAPE_LLM_API_KEY=<your-key>`
- `TECHSCAPE_LLM_MODEL=gpt-4o-mini`

Without these variables, TechScape runs in offline deterministic mode with zero external API calls.

## 3. Docker Deployment
```powershell
docker compose up --build -d
```
`./data` and `./outputs` are mounted as persistent volumes so `data/techscape.db` (SQLite + WAL) is preserved across container restarts.

## 4. Offline Static Fallback
Opening `dashboard/index.html` directly via `file://` automatically falls back to `dashboard/data.js` (`window.TECHSCAPE_DATA`).
