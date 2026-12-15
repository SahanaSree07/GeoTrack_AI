# GeoTrack AI – Multi-Agent & Open Agentic Web Architecture

## 1. Internal Six-Agent Architecture

All six specialized agents inherit from `BaseAgent` (`backend/app/agents/base.py`), log execution latency and outputs to `agent_tasks`, and record inter-agent messages in `agent_communication_logs`:

1. **LocationAgent** (`location_agent.py`): Reads authorised GPS coordinates, checks active journey state, matches nearby saved places, and reverse-geocodes via Nominatim.
2. **JourneyAnalysisAgent** (`journey_analysis_agent.py`): Computes historical totals, identifies frequent routes, and flags duration anomalies ($\mu + 1.8\sigma$).
3. **ETAPredictionAgent** (`eta_prediction_agent.py`): Combines OSRM route duration with a Scikit-learn `Ridge` regression model trained on completed journeys when $\ge 5$ records exist. When $< 5$ completed journeys exist, it explicitly reports `baseline_routing` and `low_insufficient_history`.
4. **RouteRecommendationAgent** (`route_recommendation_agent.py`): Compares primary and alternative routes via OSRM with heuristic road-factor fallback if offline.
5. **TravelInsightsAgent** (`travel_insights_agent.py`): Computes daily totals, 7-day vs prior 7-day comparisons, and top destinations.
6. **SharingPermissionAgent** (`sharing_permission_agent.py`): Enforces explicit user confirmation before any sharing permission change, audits active shares, and clears expired permissions.

### CentralAgentCoordinator (`coordinator.py`)
Detects multi-intent queries, dispatches the required agents in dependency order, logs every handoff, and synthesizes a grounded answer (via user-provided/configured OpenAI-compatible LLM or deterministic grounded synthesis).

## 2. Open Agentic Web (MVP Profile 0.3)

GeoTrack AI implements the Worldwide Agentic Web MVP 0.3 specification:
- **Public Portable Artifacts** (served with `Access-Control-Allow-Origin: *` on both frontend origin and backend `/open-agentic/`):
  - `agent-manifest.json`
  - `geotrack_spatial.network.json`
  - `links.json`
  - `.well-known/agent-card.json`
  - `bridge/action-bridge.html`
- **Browser Runtime (`frontend/public/runtime/oaw-runtime.js`)**:
  - Validates network schemas and `front_man` declarations before execution.
  - Enforces `sly_data` deny-by-default isolation across origins.
  - Supports visitor **BYOK** (Bring Your Own Key) stored solely in browser `localStorage` and never sent to peer origins.
- **Consent Gate & Minimization**:
  - Every cross-origin peer request shows `ConsentModal` with destination origin, purpose, and 140-character request preview.
  - Precise coordinates and private journey history are never sent to external peers; only optional ~1 km rounded coarse coordinates are sent if explicitly checked.
