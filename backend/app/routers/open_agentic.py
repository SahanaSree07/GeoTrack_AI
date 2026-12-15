from datetime import datetime, timezone
from typing import Any, Dict, List
from urllib.parse import urljoin, urlparse
import httpx
from fastapi import APIRouter, Depends, HTTPException, Request, status
from fastapi.responses import JSONResponse
from sqlalchemy.orm import Session
from app.agents.base import log_agent_comm
from app.config import get_settings
from app.database import get_db
from app.models import AgentRegistry, User
from app.schemas import ExternalPeerInvokeRequest, ExternalPeerRegisterRequest
from app.security import get_current_user, record_audit_log

settings = get_settings()

public_oaw_router = APIRouter(tags=["Open Agentic Web Public Artifacts"])
api_oaw_router = APIRouter(prefix="/api/open-agentic", tags=["Open Agentic Web Discovery & Federation"])


def _cors_json(content: Any) -> JSONResponse:
    return JSONResponse(
        content=content,
        headers={
            "Access-Control-Allow-Origin": "*",
            "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
            "Access-Control-Allow-Headers": "Content-Type, Authorization",
        },
    )


def _build_manifest() -> Dict[str, Any]:
    return {
        "brand": "GeoTrack AI – Agentic Spatial Intelligence Network",
        "spec_profile": "worldwide-agentic-web-mvp-0.3",
        "networks": [
            {
                "name": "geotrack_spatial",
                "front_man": "geotrack_coordinator",
                "hocon": "./geotrack_spatial.network.json",
                "description": (
                    "Multi-agent spatial intelligence network with Location, Journey Analysis, "
                    "ETA Prediction, Route Recommendation, Travel Insights, and Sharing Permission agents."
                ),
                "tags": ["geospatial", "journey-analytics", "open-agentic-web", "privacy-first"],
                "sample_queries": [
                    "Where am I currently and what is my tracking status?",
                    "Predict my ETA to Chennai Central.",
                    "Compare this week's travel with last week.",
                    "Ask the external transit & weather peer for corridor conditions.",
                ],
            }
        ],
        "llm_router": {
            "base_url": "https://api.openai.com/v1",
            "mock": False,
            "byok_router": "https://api.otari.ai/api/v1",
        },
        "allowed_peers": [
            settings.DEFAULT_TEST_PEER_URL,
            "https://carbonpulse-oracle-262249810904.us-central1.run.app",
            "https://ngominhtam1998.github.io",
            "https://agent-atlas-phi.vercel.app",
        ],
        "peer_policy": {
            "mode": "consent-required",
            "deny_origins": [],
            "private_context_default": "deny",
            "note": "Requires explicit visitor approval before contacting any peer origin; sly_data is deny-by-default.",
        },
        "agent_mcp": {
            "protocol": "nsdeploy-agent-mcp/v1",
            "network": "geotrack_spatial",
            "front_man": "geotrack_coordinator",
            "available": True,
            "endpoint": f"{settings.BACKEND_PUBLIC_URL}/open-agentic/mcp",
        },
        "linking": {
            "protocol": "nsdeploy-link/v1",
            "exports": [
                {
                    "network": "geotrack_spatial",
                    "front_man": "geotrack_coordinator",
                    "aliases": ["geotrack_spatial", "geotrack_coordinator"],
                    "url": "geotrack_spatial",
                }
            ],
            "imports": ["transit_weather_peer"],
            "link_updates": {"mode": "browser-local"},
        },
        "deployment": {
            "mode": "hybrid-fullstack",
            "self_contained_runtime": True,
            "browser_mock": False,
            "direct_byok": True,
            "direct_mcp_requires_cors": True,
            "public_mcp_facade": True,
        },
        "actions": {
            "version": 1,
            "module": "/runtime/oaw-runtime.js",
            "bridge": "/bridge/action-bridge.html",
            "agentTools": [
                "geotrack_get_public_capabilities",
                "geotrack_estimate_corridor_eta",
                "geotrack_geocode_place",
            ],
        },
    }


def _build_network_json() -> Dict[str, Any]:
    return {
        "metadata": {
            "name": "geotrack_spatial",
            "description": "GeoTrack AI six-agent spatial intelligence network (Open Agentic Web MVP Profile 0.3).",
            "version": "1.0.0",
        },
        "llm_config": {"model_name": "gpt-4o-mini"},
        "max_steps": 10,
        "sly_data_policy": {
            "default": "deny",
            "allowed_upstream": [],
            "allowed_downstream_peers": [],
        },
        "tools": [
            {
                "name": "geotrack_coordinator",
                "function": {
                    "description": "Front entry coordinator routing spatial queries to 6 specialized agents and approved peers.",
                    "parameters": {
                        "type": "object",
                        "properties": {"request": {"type": "string", "description": "Spatial or journey query."}},
                        "required": ["request"],
                    },
                },
                "instructions": (
                    "Coordinate LocationAgent, JourneyAnalysisAgent, ETAPredictionAgent, "
                    "RouteRecommendationAgent, TravelInsightsAgent, and SharingPermissionAgent. "
                    "Never leak private GPS coordinates or user credentials across origins without explicit consent."
                ),
                "tools": [
                    "location_agent",
                    "journey_analysis_agent",
                    "eta_prediction_agent",
                    "route_recommendation_agent",
                    "travel_insights_agent",
                    "sharing_permission_agent",
                    "geotrack_get_public_capabilities",
                    "geotrack_estimate_corridor_eta",
                    f"{settings.DEFAULT_TEST_PEER_URL}/transit_weather_peer",
                ],
            },
            {
                "name": "location_agent",
                "function": {"description": "Processes authorised GPS coordinates and active journey state."},
                "instructions": "Verify location authorization before disclosing coordinates.",
            },
            {
                "name": "journey_analysis_agent",
                "function": {"description": "Analyses previous journeys, frequent routes, and travel anomalies."},
                "instructions": "Compute metrics strictly from saved journey records.",
            },
            {
                "name": "eta_prediction_agent",
                "function": {"description": "Estimates arrival time using routing data and historical ML regression."},
                "instructions": "Report insufficient-data warnings honestly when fewer than 5 completed journeys exist.",
            },
            {
                "name": "route_recommendation_agent",
                "function": {"description": "Compares primary and alternative routes via OSRM."},
                "instructions": "Present route distance and duration trade-offs clearly.",
            },
            {
                "name": "travel_insights_agent",
                "function": {"description": "Summarizes daily, weekly, and monthly travel habits and top destinations."},
                "instructions": "Summarize actual recorded trends.",
            },
            {
                "name": "sharing_permission_agent",
                "function": {"description": "Enforces location-sharing permissions, expiration, and revocation."},
                "instructions": "Require explicit confirmation before creating or modifying sharing permissions.",
            },
            {"name": "geotrack_get_public_capabilities", "toolbox": "geotrack_get_public_capabilities"},
            {"name": "geotrack_estimate_corridor_eta", "toolbox": "geotrack_estimate_corridor_eta"},
        ],
    }


@public_oaw_router.get("/open-agentic/agent-manifest.json")
def get_public_manifest():
    return _cors_json(_build_manifest())


@public_oaw_router.get("/open-agentic/geotrack_spatial.network.json")
def get_public_network():
    return _cors_json(_build_network_json())


@public_oaw_router.get("/open-agentic/links.json")
def get_public_links():
    return _cors_json(
        {
            "version": 1,
            "networks": {
                "geotrack_spatial": {
                    "transit_weather_peer": f"{settings.DEFAULT_TEST_PEER_URL}/transit_weather_peer"
                }
            },
        }
    )


@public_oaw_router.get("/.well-known/agent-card.json")
def get_a2a_agent_card():
    return _cors_json(
        {
            "name": "GeoTrack AI Spatial Network",
            "description": "Six-agent geospatial intelligence, ETA forecasting, and privacy-first journey platform.",
            "url": settings.BACKEND_PUBLIC_URL,
            "version": "1.0.0",
            "capabilities": {"streaming": True, "pushNotifications": False, "openAgenticWebProfile": "0.3"},
            "skills": [
                {"id": "spatial-eta", "name": "ETA & Route Prediction"},
                {"id": "travel-insights", "name": "Travel Habit Analytics"},
                {"id": "consent-sharing", "name": "Privacy-First Location Sharing"},
            ],
        }
    )


@public_oaw_router.post("/open-agentic/mcp")
async def geotrack_public_mcp(request: Request):
    """Public read-only JSON-RPC 2.0 MCP facade exposing non-sensitive GeoTrack capabilities."""
    body = await request.json()
    rpc_id = body.get("id", 1)
    method = body.get("method", "")

    if method == "tools/list":
        return _cors_json(
            {
                "jsonrpc": "2.0",
                "id": rpc_id,
                "result": {
                    "tools": [
                        {
                            "name": "geotrack_get_public_capabilities",
                            "description": "Returns public GeoTrack AI agent network capabilities (no private user data).",
                            "inputSchema": {"type": "object", "properties": {}},
                        },
                        {
                            "name": "geotrack_estimate_corridor_eta",
                            "description": "Estimates road distance and baseline travel time between two public coordinates.",
                            "inputSchema": {
                                "type": "object",
                                "properties": {
                                    "origin_lat": {"type": "number"},
                                    "origin_lng": {"type": "number"},
                                    "dest_lat": {"type": "number"},
                                    "dest_lng": {"type": "number"},
                                },
                                "required": ["origin_lat", "origin_lng", "dest_lat", "dest_lng"],
                            },
                        },
                    ]
                },
            }
        )

    if method == "tools/call":
        params = body.get("params", {})
        name = params.get("name")
        args = params.get("arguments", {})
        if name == "geotrack_get_public_capabilities":
            return _cors_json(
                {
                    "jsonrpc": "2.0",
                    "id": rpc_id,
                    "result": {
                        "content": [
                            {
                                "type": "text",
                                "text": "GeoTrack AI exposes 6 internal spatial agents and read-only corridor routing. User journeys remain private.",
                            }
                        ]
                    },
                }
            )
        if name == "geotrack_estimate_corridor_eta":
            from app.services.geo import get_routes

            res = await get_routes(
                float(args["origin_lat"]),
                float(args["origin_lng"]),
                float(args["dest_lat"]),
                float(args["dest_lng"]),
            )
            r0 = res["routes"][0]
            return _cors_json(
                {
                    "jsonrpc": "2.0",
                    "id": rpc_id,
                    "result": {
                        "distance_km": r0["distance_km"],
                        "duration_minutes": r0["duration_minutes"],
                        "provider": res["provider"],
                    },
                }
            )

    return _cors_json({"jsonrpc": "2.0", "id": rpc_id, "error": {"code": -32601, "message": "Method not found"}})


def _validate_peer_url(raw_url: str) -> str:
    parsed = urlparse(raw_url.strip())
    if parsed.scheme not in {"http", "https"} or not parsed.netloc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid peer URL.")
    if not settings.ALLOW_PRIVATE_PEER_FETCH and parsed.hostname in {"localhost", "127.0.0.1"}:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Private peer fetch disabled.")
    return raw_url.strip().rstrip("/")


async def _fetch_and_verify_peer(base_url: str, requested_network: str = None) -> Dict[str, Any]:
    clean_url = _validate_peer_url(base_url)
    checks: List[Dict[str, Any]] = []

    async with httpx.AsyncClient(timeout=10.0, follow_redirects=True) as client:
        # Support either direct .network.json URL or site base with agent-manifest.json
        manifest = None
        network_def = None
        manifest_url = None
        network_url = None

        if clean_url.endswith(".network.json"):
            network_url = clean_url
            resp = await client.get(network_url)
            resp.raise_for_status()
            network_def = resp.json()
            checks.append({"check": "network_json_fetch", "passed": True, "detail": f"Fetched {network_url}"})
            base_dir = clean_url.rsplit("/", 1)[0]
            try:
                m_resp = await client.get(f"{base_dir}/agent-manifest.json")
                if m_resp.status_code == 200:
                    manifest = m_resp.json()
                    manifest_url = f"{base_dir}/agent-manifest.json"
                    checks.append({"check": "manifest_fetch", "passed": True, "detail": "Found sibling agent-manifest.json"})
            except Exception:
                pass
        else:
            manifest_url = f"{clean_url}/agent-manifest.json"
            m_resp = await client.get(manifest_url)
            m_resp.raise_for_status()
            manifest = m_resp.json()
            checks.append({"check": "manifest_fetch", "passed": True, "detail": f"Fetched {manifest_url}"})

            networks = manifest.get("networks", [])
            if not networks:
                raise ValueError("Manifest contains no published networks.")
            chosen = networks[0]
            if requested_network:
                matches = [n for n in networks if n.get("name") == requested_network]
                if not matches:
                    raise ValueError(f"Requested network '{requested_network}' not found in manifest.")
                chosen = matches[0]

            hocon_ref = chosen.get("hocon")
            if not hocon_ref:
                raise ValueError("Network entry missing 'hocon' definition path.")
            network_url = urljoin(f"{clean_url}/", hocon_ref)
            n_resp = await client.get(network_url)
            n_resp.raise_for_status()
            network_def = n_resp.json()
            checks.append({"check": "network_json_fetch", "passed": True, "detail": f"Fetched {network_url}"})

        # Validate MVP Profile structure
        tools = network_def.get("tools", [])
        if not isinstance(tools, list) or len(tools) == 0:
            raise ValueError("Network definition must declare at least one tool/agent in 'tools'.")
        checks.append({"check": "tools_schema_valid", "passed": True, "detail": f"{len(tools)} tool/agent node(s) declared"})

        front_man = None
        if manifest and manifest.get("networks"):
            front_man = manifest["networks"][0].get("front_man")
        if not front_man:
            front_man = tools[0].get("name")
        agent_names = {t.get("name") for t in tools if isinstance(t, dict) and t.get("name")}
        if front_man not in agent_names:
            raise ValueError(f"Front agent '{front_man}' missing from network tools.")
        checks.append({"check": "front_agent_verified", "passed": True, "detail": f"Front agent: {front_man}"})

        mcp_info = manifest.get("agent_mcp") if manifest else None
        is_dev_test = bool(manifest and manifest.get("deployment", {}).get("environment") == "development_test_agent")
        peer_label = "dev_test_peer" if is_dev_test else "external_peer"

        return {
            "verified": True,
            "peer_classification": peer_label,
            "is_development_test_agent": is_dev_test,
            "brand": (manifest or {}).get("brand") or network_def.get("metadata", {}).get("description", clean_url),
            "manifest_url": manifest_url,
            "network_url": network_url,
            "network_name": (manifest.get("networks", [{}])[0].get("name") if manifest else None) or front_man,
            "front_man": front_man,
            "description": (manifest.get("networks", [{}])[0].get("description") if manifest else None)
            or network_def.get("metadata", {}).get("description", ""),
            "capabilities": list(agent_names),
            "mcp_endpoint": mcp_info.get("endpoint") if isinstance(mcp_info, dict) and mcp_info.get("available") else None,
            "peer_policy": (manifest or {}).get("peer_policy", {}),
            "checks": checks,
            "manifest": manifest,
            "network_definition": network_def,
        }


@api_oaw_router.post("/discover")
async def discover_external_peer(
    payload: ExternalPeerRegisterRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        info = await _fetch_and_verify_peer(payload.base_url, payload.network_name)
        log_agent_comm(
            db,
            user.id,
            "OpenAgenticDiscovery",
            info["network_name"],
            "discover_and_verify",
            f"Discovered {payload.base_url}",
            f"Verified {info['front_man']} ({info['peer_classification']})",
            protocol="open-agentic-web-0.3",
            target_origin=payload.base_url,
        )
        db.commit()
        return info
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Failed to discover or verify external Open Agentic Web peer: {str(exc)}",
        )


@api_oaw_router.get("/peers")
def list_peers(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    peers = (
        db.query(AgentRegistry)
        .filter((AgentRegistry.owner_user_id == user.id) | (AgentRegistry.owner_user_id == None))  # noqa: E711
        .order_by(AgentRegistry.created_at.desc())
        .all()
    )
    return {
        "registered_peers": [
            {
                "id": p.id,
                "name": p.name,
                "agent_type": p.agent_type,
                "endpoint_url": p.endpoint_url,
                "manifest_url": p.manifest_url,
                "network_name": p.network_name,
                "front_man": p.front_man,
                "description": p.description,
                "capabilities": p.capabilities,
                "status": p.status,
                "is_approved": p.is_approved,
                "last_verified_at": p.last_verified_at,
            }
            for p in peers
        ],
        "recommended_directory": [
            {
                "name": "Transit & Weather Development Test Peer (Local Service)",
                "base_url": settings.DEFAULT_TEST_PEER_URL,
                "agent_type": "dev_test_peer",
                "note": "Development test agent running on an independent local endpoint for live discovery & MCP communication testing.",
            },
            {
                "name": "CarbonPulse Oracle (Live Open Agentic Web Peer)",
                "base_url": "https://carbonpulse-oracle-262249810904.us-central1.run.app",
                "agent_type": "external_peer",
                "note": "Independent Open Agentic Web peer providing 48h Open-Meteo wind/solar & carbon intensity data.",
            },
            {
                "name": "Agent Atlas (Open Agentic Web Directory)",
                "base_url": "https://agent-atlas-phi.vercel.app",
                "agent_type": "external_peer",
                "note": "Independent Open Agentic Web directory & conformance verifier.",
            },
        ],
    }


@api_oaw_router.post("/peers", status_code=status.HTTP_201_CREATED)
async def register_peer(
    payload: ExternalPeerRegisterRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    try:
        verified = await _fetch_and_verify_peer(payload.base_url, payload.network_name)
    except Exception as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=f"Peer verification failed: {str(exc)}")

    existing = db.query(AgentRegistry).filter(AgentRegistry.name == payload.name.strip()).first()
    if existing:
        existing.endpoint_url = payload.base_url.rstrip("/")
        existing.manifest_url = verified["manifest_url"]
        existing.network_name = verified["network_name"]
        existing.front_man = verified["front_man"]
        existing.description = verified["description"]
        existing.capabilities = verified["capabilities"]
        existing.agent_type = verified["peer_classification"]
        existing.is_approved = True
        existing.status = "online"
        existing.last_verified_at = datetime.now(timezone.utc)
        peer = existing
    else:
        peer = AgentRegistry(
            name=payload.name.strip(),
            agent_type=verified["peer_classification"],
            endpoint_url=payload.base_url.rstrip("/"),
            manifest_url=verified["manifest_url"],
            network_name=verified["network_name"],
            front_man=verified["front_man"],
            description=verified["description"],
            capabilities=verified["capabilities"],
            status="online",
            is_approved=True,
            owner_user_id=user.id,
            last_verified_at=datetime.now(timezone.utc),
        )
        db.add(peer)

    record_audit_log(
        db,
        user.id,
        "external_peer_registered",
        "agent_registry",
        peer.name,
        {"base_url": payload.base_url, "classification": verified["peer_classification"]},
        request,
    )
    db.commit()
    db.refresh(peer)
    return {"peer": {"id": peer.id, "name": peer.name, "agent_type": peer.agent_type, "front_man": peer.front_man}, "verification": verified}


@api_oaw_router.delete("/peers/{peer_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_peer(peer_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    peer = db.query(AgentRegistry).filter(AgentRegistry.id == peer_id, AgentRegistry.owner_user_id == user.id).first()
    if not peer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Peer not found.")
    db.delete(peer)
    db.commit()
    return None


@api_oaw_router.post("/invoke")
async def invoke_external_peer(
    payload: ExternalPeerInvokeRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.profile and not user.profile.allow_external_agents:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="External agent communication is disabled in your Privacy & Security settings.",
        )
    if not payload.consent_granted:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Explicit per-request user consent is required before contacting an external peer origin.",
        )

    peer = db.query(AgentRegistry).filter(AgentRegistry.id == payload.peer_id).first()
    if not peer or not peer.endpoint_url:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Registered peer not found.")

    # Privacy minimization: deny-by-default sly_data, coarsen location to ~1km (2 decimal places) if permitted
    disclosed_context: Dict[str, Any] = {}
    if payload.share_coarse_location and payload.coarse_lat is not None and payload.coarse_lng is not None:
        disclosed_context["coarse_lat"] = round(payload.coarse_lat, 2)
        disclosed_context["coarse_lng"] = round(payload.coarse_lng, 2)

    try:
        info = await _fetch_and_verify_peer(peer.endpoint_url, peer.network_name)
    except Exception as exc:
        log_agent_comm(
            db,
            user.id,
            "GeoTrackCoordinator",
            peer.name,
            "invoke_peer",
            payload.query,
            f"Verification failed: {str(exc)}",
            protocol="open-agentic-web-0.3",
            target_origin=peer.endpoint_url,
            consent_granted=True,
            status="error",
        )
        db.commit()
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=f"Peer unreachable: {str(exc)}")

    mcp_endpoint = info.get("mcp_endpoint")
    peer_response: Dict[str, Any]
    if mcp_endpoint:
        try:
            async with httpx.AsyncClient(timeout=10.0) as client:
                list_resp = await client.post(
                    mcp_endpoint,
                    json={"jsonrpc": "2.0", "id": 1, "method": "tools/list", "params": {}},
                )
                list_data = list_resp.json()
                tools = list_data.get("result", {}).get("tools", [])
                tool_name = tools[0]["name"] if tools else None
                tool_result = None
                if tool_name:
                    call_args = {"query": payload.query, **disclosed_context}
                    call_resp = await client.post(
                        mcp_endpoint,
                        json={
                            "jsonrpc": "2.0",
                            "id": 2,
                            "method": "tools/call",
                            "params": {"name": tool_name, "arguments": call_args},
                        },
                    )
                    tool_result = call_resp.json()
                peer_response = {
                    "mode": "mcp_jsonrpc",
                    "mcp_endpoint": mcp_endpoint,
                    "tools_discovered": [t.get("name") for t in tools],
                    "tool_invoked": tool_name,
                    "result": tool_result,
                }
        except Exception as exc:
            peer_response = {"mode": "mcp_error", "error": str(exc)}
    else:
        peer_response = {
            "mode": "declarative_network_loaded",
            "note": (
                "Peer publishes a declarative Open Agentic Web network without a server-side MCP facade. "
                "Use the in-browser Open Agentic Web Runtime on the AI Agent Network page to run its graph locally with your BYOK key."
            ),
            "front_man": info["front_man"],
            "capabilities": info["capabilities"],
        }

    log_agent_comm(
        db,
        user.id,
        "GeoTrackCoordinator",
        peer.name,
        "invoke_peer",
        f"Query: {payload.query} | Disclosed: {list(disclosed_context.keys()) or ['none']}",
        str(peer_response)[:450],
        protocol="open-agentic-web-0.3",
        target_origin=peer.endpoint_url,
        consent_granted=True,
        private_context_shared=False,
        status="success",
    )
    record_audit_log(
        db,
        user.id,
        "external_peer_invoked",
        "agent_registry",
        peer.id,
        {"origin": peer.endpoint_url, "shared_coarse_location": payload.share_coarse_location},
        request,
    )
    db.commit()

    return {
        "peer": {"id": peer.id, "name": peer.name, "agent_type": peer.agent_type, "origin": peer.endpoint_url},
        "disclosed_context": disclosed_context,
        "sly_data_blocked": True,
        "response": peer_response,
    }
