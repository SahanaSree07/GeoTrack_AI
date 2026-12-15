# GeoTrack AI – REST & WebSocket API Reference

Interactive OpenAPI/Swagger documentation is automatically served at `/docs` when running the FastAPI backend.

## Authentication (`/api/auth`)
- `POST /api/auth/register` — Register a new user, creates profile & notification preferences, returns access + refresh JWTs.
- `POST /api/auth/login` — Authenticate by email or username + password.
- `POST /api/auth/refresh` — Exchange refresh token for fresh tokens.
- `POST /api/auth/logout` — Records logout audit entry.
- `GET /api/auth/me` — Current authenticated user & profile.
- `PUT /api/auth/profile` — Update profile, preferred transport, units, retention days, AI/external agent flags.
- `POST /api/auth/change-password` — Change password with current password check.
- `POST /api/auth/password-reset/request` — Generate time-limited reset token.
- `POST /api/auth/password-reset/confirm` — Confirm reset token and update password.
- `GET /api/auth/audit-logs` — Retrieve user's security audit log.
- `POST /api/auth/retention/purge-old-journeys` — Delete journeys older than `location_retention_days`.

## Journeys & Live GPS (`/api/journeys`)
- `GET /api/journeys` — List user's journeys with search, status, transport mode, date range, and sorting.
- `GET /api/journeys/active` — Return currently active or paused journey.
- `POST /api/journeys/start` — Start a new journey.
- `POST /api/journeys/{journey_id}/points` — Record GPS point, update Haversine distance, speed, duration, and broadcast via WebSocket.
- `POST /api/journeys/{journey_id}/pause` — Pause active journey.
- `POST /api/journeys/{journey_id}/resume` — Resume paused journey.
- `POST /api/journeys/{journey_id}/end` — Complete journey and generate completion notification.
- `GET /api/journeys/{journey_id}` — Detailed journey with GPS points.
- `DELETE /api/journeys/{journey_id}` — Delete journey.

## Places, Geocoding & Routing (`/api/places`)
- `GET /api/places/saved` / `POST /api/places/saved` / `DELETE /api/places/saved/{id}`
- `GET /api/places/geocode?q=...` — Nominatim geocoding (cached & rate-limited).
- `GET /api/places/reverse-geocode?lat=...&lng=...`
- `GET /api/places/nearby?category=...&lat=...&lng=...` — Nearby POI search.
- `POST /api/places/routes` — OSRM primary + alternative routes (with Haversine fallback).

## Travel Analytics (`/api/analytics`)
- `GET /api/analytics/overview?period=today|7d|30d|month|custom` — Real DB-computed KPIs and chart series.

## Sharing & Permissions (`/api/sharing`)
- `POST /api/sharing/live` — Activate live location sharing + revocable token.
- `POST /api/sharing/history/preview` — Preview journeys matching `today`, `week`, `month`, or `selected`.
- `POST /api/sharing/history` — Confirm and create scoped `SharedJourneyRecord` share.
- `GET /api/sharing/outgoing` — List outgoing permissions.
- `GET /api/sharing/incoming` — List active incoming shares shared with current user.
- `POST /api/sharing/{permission_id}/revoke` — Immediate revocation.
- `GET /api/sharing/token/{share_token}` — Validated viewer endpoint enforcing expiration, revocation, and recipient authorization.

## AI Agents & Open Agentic Web
- `GET /api/agents/network` — 6 agents, recent tasks, and communication history.
- `POST /api/agents/assistant/query` — Multi-agent coordinator conversational endpoint.
- `POST /api/agents/eta/predict` — Hybrid routing + Scikit-learn Ridge ETA predictor.
- `POST /api/agents/routes/recommend` — Multi-route comparison.
- `GET /open-agentic/agent-manifest.json`, `/open-agentic/geotrack_spatial.network.json`, `/open-agentic/links.json`, `/.well-known/agent-card.json`
- `POST /open-agentic/mcp` — Public read-only JSON-RPC 2.0 MCP facade.
- `POST /api/open-agentic/discover`, `GET/POST/DELETE /api/open-agentic/peers`, `POST /api/open-agentic/invoke`

## WebSockets
- `WS /ws/tracking/{journey_id}` — Live GPS point stream.
- `WS /ws/share/{share_token}` — Live shared-location viewer stream.
