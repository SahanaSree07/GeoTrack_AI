from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.agents.base import AgentContext, log_agent_comm
from app.agents.coordinator import CentralAgentCoordinator
from app.database import get_db
from app.models import AgentCommunicationLog, AgentTask, User
from app.schemas import AssistantQueryRequest, ETARequest, RouteRequest
from app.security import get_current_user

router = APIRouter(prefix="/api/agents", tags=["AI Agents & Assistant"])
coordinator = CentralAgentCoordinator()


INTERNAL_AGENT_CATALOG = [
    {
        "name": coordinator.location_agent.name,
        "title": "Location Agent",
        "type": "internal",
        "role": coordinator.location_agent.role,
        "capabilities": coordinator.location_agent.capabilities,
        "status": "online",
    },
    {
        "name": coordinator.journey_agent.name,
        "title": "Journey Analysis Agent",
        "type": "internal",
        "role": coordinator.journey_agent.role,
        "capabilities": coordinator.journey_agent.capabilities,
        "status": "online",
    },
    {
        "name": coordinator.eta_agent.name,
        "title": "ETA Prediction Agent",
        "type": "internal",
        "role": coordinator.eta_agent.role,
        "capabilities": coordinator.eta_agent.capabilities,
        "status": "online",
    },
    {
        "name": coordinator.route_agent.name,
        "title": "Route Recommendation Agent",
        "type": "internal",
        "role": coordinator.route_agent.role,
        "capabilities": coordinator.route_agent.capabilities,
        "status": "online",
    },
    {
        "name": coordinator.insights_agent.name,
        "title": "Travel Insights Agent",
        "type": "internal",
        "role": coordinator.insights_agent.role,
        "capabilities": coordinator.insights_agent.capabilities,
        "status": "online",
    },
    {
        "name": coordinator.sharing_agent.name,
        "title": "Sharing & Permission Agent",
        "type": "internal",
        "role": coordinator.sharing_agent.role,
        "capabilities": coordinator.sharing_agent.capabilities,
        "status": "online",
    },
]


@router.get("/network")
def get_agent_network(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    recent_tasks = (
        db.query(AgentTask)
        .filter(AgentTask.user_id == user.id)
        .order_by(AgentTask.created_at.desc())
        .limit(30)
        .all()
    )
    comm_logs = (
        db.query(AgentCommunicationLog)
        .filter(AgentCommunicationLog.user_id == user.id)
        .order_by(AgentCommunicationLog.created_at.desc())
        .limit(40)
        .all()
    )
    return {
        "coordinator": {
            "name": "CentralAgentCoordinator",
            "status": "online",
            "description": "Orchestrates intent detection, task routing, privacy enforcement, and grounded synthesis across all 6 internal agents.",
        },
        "agents": INTERNAL_AGENT_CATALOG,
        "recent_tasks": [
            {
                "id": t.id,
                "agent_name": t.agent_name,
                "intent": t.intent,
                "status": t.status,
                "duration_ms": t.duration_ms,
                "output_payload": t.output_payload,
                "created_at": t.created_at,
            }
            for t in recent_tasks
        ],
        "communication_history": [
            {
                "id": c.id,
                "source_agent": c.source_agent,
                "target_agent": c.target_agent,
                "target_origin": c.target_origin,
                "protocol": c.protocol,
                "action": c.action,
                "request_summary": c.request_summary,
                "response_summary": c.response_summary,
                "consent_granted": c.consent_granted,
                "private_context_shared": c.private_context_shared,
                "status": c.status,
                "created_at": c.created_at,
            }
            for c in comm_logs
        ],
    }


@router.post("/assistant/query")
async def query_assistant(
    payload: AssistantQueryRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if user.profile and not user.profile.allow_ai_analysis:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="AI journey analysis is disabled in your Privacy & Security settings.",
        )

    ctx = AgentContext(
        db=db,
        user=user,
        current_lat=payload.current_lat,
        current_lng=payload.current_lng,
        destination_lat=payload.destination_lat,
        destination_lng=payload.destination_lng,
        destination_name=payload.destination_name,
        confirm_sensitive_action=payload.confirm_sensitive_action,
    )
    return await coordinator.handle_query(
        ctx,
        payload.query,
        llm_api_key=payload.llm_api_key,
        llm_base_url=payload.llm_base_url,
        llm_model=payload.llm_model,
    )


@router.post("/eta/predict")
async def predict_eta(payload: ETARequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ctx = AgentContext(
        db=db,
        user=user,
        current_lat=payload.origin_lat,
        current_lng=payload.origin_lng,
        destination_lat=payload.dest_lat,
        destination_lng=payload.dest_lng,
        destination_name=payload.destination_name,
    )
    res = await coordinator.eta_agent.run_and_log(
        ctx,
        "predict_eta",
        {
            "origin_lat": payload.origin_lat,
            "origin_lng": payload.origin_lng,
            "dest_lat": payload.dest_lat,
            "dest_lng": payload.dest_lng,
            "destination_name": payload.destination_name,
            "transport_mode": payload.transport_mode,
        },
    )
    log_agent_comm(
        db,
        user.id,
        "API",
        coordinator.eta_agent.name,
        "predict_eta",
        f"Direct ETA request to {payload.destination_name or 'destination'}",
        res.summary,
    )
    db.commit()
    return {"agent": res.agent_name, "status": res.status, "summary": res.summary, "data": res.data}


@router.post("/routes/recommend")
async def recommend_routes(payload: RouteRequest, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    ctx = AgentContext(
        db=db,
        user=user,
        current_lat=payload.origin_lat,
        current_lng=payload.origin_lng,
        destination_lat=payload.dest_lat,
        destination_lng=payload.dest_lng,
    )
    res = await coordinator.route_agent.run_and_log(
        ctx,
        "recommend_routes",
        {
            "origin_lat": payload.origin_lat,
            "origin_lng": payload.origin_lng,
            "dest_lat": payload.dest_lat,
            "dest_lng": payload.dest_lng,
            "transport_mode": payload.mode,
        },
    )
    log_agent_comm(
        db,
        user.id,
        "API",
        coordinator.route_agent.name,
        "recommend_routes",
        f"Direct route recommendation ({payload.mode})",
        res.summary,
    )
    db.commit()
    return {"agent": res.agent_name, "status": res.status, "summary": res.summary, "data": res.data}
