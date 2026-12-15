# GeoTrack AI – Agentic Spatial Intelligence Network

GeoTrack AI is a full-stack, multi-agent spatial intelligence, live GPS journey tracking, travel analytics, privacy-first location sharing, and **Open Agentic Web (MVP Profile 0.3)** platform built for the Open Agentic Web Challenge.

## Key Capabilities

1. **Live Browser GPS Tracking (`/tracking`)**
   - Uses the browser Geolocation API (`watchPosition`) with explicit permission prompts and honest handling of denied/unavailable/low-accuracy states.
   - Start, Pause, Resume, and End journeys; computes Haversine distance, active duration, speed, and live route polylines synced over WebSockets (`/ws/tracking/{journey_id}`).
2. **Voice Search & Spatial Assistant (`VoiceSearchBar` + `/assistant`)**
   - Uses the Web Speech API with visual microphone states (`Ready`, `Listening`, `Processing`, `Result found`, `Error`) plus text fallback.
   - Classifies spoken commands into destination search, nearby POI search, navigation request, journey query, or sensitive sharing request (which always requires explicit confirmation).
3. **Six Specialised AI Agents + Central Agent Coordinator**
   - `LocationAgent`
   - `JourneyAnalysisAgent`
   - `ETAPredictionAgent` (Baseline routing + Scikit-learn Ridge regression trained on completed journeys when $\ge 5$ trips exist; explicitly reports low-confidence / insufficient data when $< 5$ trips exist)
   - `RouteRecommendationAgent` (OSRM multi-route comparison with offline Haversine fallback)
   - `TravelInsightsAgent`
   - `SharingPermissionAgent`
4. **Live Location Sharing & Journey History Sharing Filter (`/sharing`)**
   - Share live location with registered users or via revocable, time-limited share tokens (`/share/{token}`).
   - Filter historical journeys by **Today**, **This Week**, **This Month**, or **Individually Selected**, preview exact matches, confirm sharing, and revoke immediately.
5. **Travel Analytics Dashboard (`/analytics`)**
   - Interactive Recharts visualizations (daily distance, weekly activity, monthly distance, duration comparison, transport mix, frequent destinations & routes) computed strictly from saved journey records.
6. **Open Agentic Web MVP Profile 0.3 Interoperability (`/agents`)**
   - Publishes CORS-enabled `/agent-manifest.json`, `/geotrack_spatial.network.json`, `/links.json`, `/.well-known/agent-card.json`, `/runtime/oaw-runtime.js`, `/bridge/action-bridge.html`, and read-only JSON-RPC 2.0 `/open-agentic/mcp`.
   - Includes a browser-executable Open Agentic Web runtime (`GeoTrackOAWRuntime`), visitor BYOK AI router settings, deny-by-default `sly_data` privacy filtering, explicit origin consent modal, and an independently hosted Development Test Agent (`peer_agent_service/` on port `8002`).

---

## Local Development Setup

### Prerequisites
- Python 3.11+
- Node.js 22+ & npm
- (Optional) Docker & PostgreSQL/PostGIS (`docker-compose.yml` provided; SQLite fallback works immediately for local testing)

### 1. Backend (FastAPI + SQLAlchemy)
```bash
cd backend
python -m venv .venv
# Windows:
.venv\Scripts\activate
# macOS/Linux:
# source .venv/bin/activate

pip install -r requirements.txt
alembic upgrade head

# Optional: load realistic demo data (creates demo@geotrack.ai & family@geotrack.ai)
python -m app.services.seed

uvicorn app.main:app --reload --port 8000
```
- API Docs (Swagger): `http://localhost:8000/docs`
- Demo credentials (only if seed script was run):
  - `demo@geotrack.ai` / `GeoTrackDemo123!`
  - `family@geotrack.ai` / `GeoTrackDemo123!`

### 2. Independent Development Test Peer Service (Port 8002)
```bash
cd peer_agent_service
# Uses backend venv or any Python env with fastapi + uvicorn + httpx
..\backend\.venv\Scripts\uvicorn.exe main:app --reload --port 8002
```
> **Note:** `peer_agent_service` is explicitly labeled as a `development_test_agent` for local cross-origin discovery & MCP testing.

### 3. Frontend (Next.js + React + TypeScript + Tailwind)
```bash
cd frontend
npm install
npm run dev
```
Open `http://localhost:3000`.

---

## Running Tests

### Backend Integration Tests (Pytest)
```bash
cd backend
.venv\Scripts\pytest.exe -v tests\test_geotrack.py
```

### Frontend Production Build Check
```bash
cd frontend
npm run build
```

---

## Documentation
- [API Reference](docs/API.md)
- [Multi-Agent & Open Agentic Web Architecture](docs/AGENT_ARCHITECTURE.md)
- [Deployment Guide (Docker & Render)](docs/DEPLOYMENT.md)
