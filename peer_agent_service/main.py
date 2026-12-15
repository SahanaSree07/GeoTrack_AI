"""
Independently Hosted Development Test Peer Agent Service (Port 8002).
Implements the Open Agentic Web MVP Profile 0.3 specification so GeoTrack AI
can perform genuine cross-origin discovery, manifest validation, consent-gated
MCP invocation, and browser-runtime execution.

Clearly labeled as a Development Test Agent (not an independent production third-party service).
"""
import os
import httpx
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

app = FastAPI(
    title="Transit & Weather Advisory Peer (Development Test Agent)",
    version="0.3.0",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST", "OPTIONS"],
    allow_headers=["*"],
)

PEER_BASE_URL = os.getenv("PEER_PUBLIC_URL", "http://localhost:8002").rstrip("/")


def _cors(data):
    return JSONResponse(
        content=data,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
        },
    )


@app.get("/health")
def health():
    return {"status": "healthy", "role": "development_test_agent", "spec": "open-agentic-web-mvp-0.3"}


@app.get("/agent-manifest.json")
def manifest():
    return _cors(
        {
            "brand": "Transit & Weather Peer (Development Test Agent)",
            "spec_profile": "worldwide-agentic-web-mvp-0.3",
            "networks": [
                {
                    "name": "transit_weather_peer",
                    "front_man": "corridor_weather_advisor",
                    "hocon": "./transit_weather_peer.network.json",
                    "description": (
                        "[Development Test Agent] Independent peer providing live Open-Meteo weather "
                        "and corridor transit advisory for coarse coordinates."
                    ),
                    "tags": ["development-test-agent", "weather", "transit", "open-agentic-web"],
                    "sample_queries": [
                        "Check weather and transit conditions near coarse lat 13.01, lng 80.24.",
                    ],
                }
            ],
            "llm_router": {"base_url": "https://api.openai.com/v1", "mock": False},
            "allowed_peers": [],
            "peer_policy": {"mode": "open", "note": "Accepts read-only coarse coordinate queries."},
            "agent_mcp": {
                "protocol": "nsdeploy-agent-mcp/v1",
                "network": "transit_weather_peer",
                "front_man": "corridor_weather_advisor",
                "available": True,
                "endpoint": f"{PEER_BASE_URL}/mcp",
            },
            "deployment": {
                "mode": "independent-service",
                "environment": "development_test_agent",
                "direct_byok": True,
                "public_mcp_facade": True,
            },
        }
    )


@app.get("/transit_weather_peer.network.json")
def network_definition():
    return _cors(
        {
            "metadata": {
                "name": "transit_weather_peer",
                "description": "[Development Test Agent] Corridor weather and transit advisory network.",
            },
            "llm_config": {"model_name": "gpt-4o-mini"},
            "max_steps": 6,
            "sly_data_policy": {"default": "deny", "allowed_upstream": []},
            "tools": [
                {
                    "name": "corridor_weather_advisor",
                    "function": {
                        "description": "Evaluates coarse-cell weather and transit advisories for commuters.",
                        "parameters": {
                            "type": "object",
                            "properties": {"request": {"type": "string"}},
                            "required": ["request"],
                        },
                    },
                    "instructions": (
                        "You are an independent Development Test Agent providing weather and transit corridor advice. "
                        "Never request precise home addresses or user credentials."
                    ),
                    "tools": ["get_corridor_weather_advisory"],
                },
                {"name": "get_corridor_weather_advisory", "toolbox": "get_corridor_weather_advisory"},
            ],
        }
    )


@app.get("/links.json")
def links():
    return _cors({"version": 1, "networks": {"transit_weather_peer": {}}})


@app.get("/.well-known/agent-card.json")
def agent_card():
    return _cors(
        {
            "name": "Transit & Weather Peer (Development Test Agent)",
            "description": "Independently hosted Open Agentic Web MVP 0.3 test peer.",
            "url": PEER_BASE_URL,
            "version": "0.3.0",
            "environment": "development_test_agent",
        }
    )


@app.post("/mcp")
async def mcp_endpoint(request: Request):
    body = await request.json()
    rpc_id = body.get("id", 1)
    method = body.get("method", "")

    if method == "tools/list":
        return _cors(
            {
                "jsonrpc": "2.0",
                "id": rpc_id,
                "result": {
                    "tools": [
                        {
                            "name": "get_corridor_weather_advisory",
                            "description": "Returns live Open-Meteo weather & commuter advisory for coarse coordinates (no PII).",
                            "inputSchema": {
                                "type": "object",
                                "properties": {
                                    "query": {"type": "string"},
                                    "coarse_lat": {"type": "number"},
                                    "coarse_lng": {"type": "number"},
                                },
                            },
                        }
                    ]
                },
            }
        )

    if method == "tools/call":
        params = body.get("params", {})
        args = params.get("arguments", {})
        lat = round(float(args.get("coarse_lat", 13.08)), 2)
        lng = round(float(args.get("coarse_lng", 80.27)), 2)

        weather_data = None
        source = "open-meteo-live"
        try:
            async with httpx.AsyncClient(timeout=6.0) as client:
                r = await client.get(
                    "https://api.open-meteo.com/v1/forecast",
                    params={
                        "latitude": lat,
                        "longitude": lng,
                        "current": "temperature_2m,precipitation,wind_speed_10m,weather_code",
                    },
                )
                r.raise_for_status()
                weather_data = r.json().get("current", {})
        except Exception:
            source = "development-test-fallback"
            weather_data = {"temperature_2m": 29.4, "precipitation": 0.0, "wind_speed_10m": 11.2, "weather_code": 1}

        precip = float(weather_data.get("precipitation", 0.0) or 0.0)
        wind = float(weather_data.get("wind_speed_10m", 0.0) or 0.0)
        advisory = (
            "Light/heavy precipitation detected; allow +15% travel buffer."
            if precip > 0.2
            else "Clear corridor conditions; normal transit speed expected."
        )
        return _cors(
            {
                "jsonrpc": "2.0",
                "id": rpc_id,
                "result": {
                    "label": "DEVELOPMENT_TEST_AGENT",
                    "weather_source": source,
                    "coarse_cell": {"lat": lat, "lng": lng},
                    "current_weather": weather_data,
                    "wind_kmh": wind,
                    "advisory": advisory,
                    "query_echo": args.get("query", ""),
                },
            }
        )

    return _cors({"jsonrpc": "2.0", "id": rpc_id, "error": {"code": -32601, "message": "Method not found"}})
