# GeoTrack AI – Deployment Guide

## Option 1: Docker Compose (PostgreSQL + PostGIS + Backend + Frontend + Test Peer)
```bash
docker compose up --build
```
- Frontend: `http://localhost:3000`
- Backend API: `http://localhost:8000`
- Development Test Peer Agent: `http://localhost:8002`

## Option 2: Render Blueprint (`render.yaml`)
1. Push this repository to GitHub.
2. In Render Dashboard, select **New → Blueprint** and point to `render.yaml`.
3. Render provisions:
   - `geotrack-postgres` (PostgreSQL database)
   - `geotrack-ai-backend` (FastAPI + Alembic migrations on boot)
   - `geotrack-ai-frontend` (Next.js production server)
   - `geotrack-test-peer-agent` (Independent test peer service)
4. Update `CORS_ORIGINS`, `BACKEND_PUBLIC_URL`, and `NEXT_PUBLIC_API_URL` / `NEXT_PUBLIC_WS_URL` to match your deployed Render URLs.
