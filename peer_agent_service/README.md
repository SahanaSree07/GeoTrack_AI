# GeoTrack Test Peer Agent Service (Development Test Agent)

This service runs independently on port `8002` to verify genuine cross-origin **Open Agentic Web (MVP Profile 0.3)** discovery, manifest validation, and consent-gated MCP communication.

> **Important:** This is explicitly labeled as a `development_test_agent` for local integration testing and is not presented as an independent production third-party service.

## Run locally
```bash
uvicorn main:app --host 0.0.0.0 --port 8002
```
