import time
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional
from sqlalchemy.orm import Session
from app.models import AgentCommunicationLog, AgentTask, User


@dataclass
class AgentContext:
    db: Session
    user: User
    current_lat: Optional[float] = None
    current_lng: Optional[float] = None
    destination_lat: Optional[float] = None
    destination_lng: Optional[float] = None
    destination_name: Optional[str] = None
    confirm_sensitive_action: bool = False
    extra: Dict[str, Any] = field(default_factory=dict)


@dataclass
class AgentResult:
    agent_name: str
    status: str  # ok, warning, denied, error
    summary: str
    data: Dict[str, Any] = field(default_factory=dict)
    duration_ms: int = 0


class BaseAgent:
    name: str = "BaseAgent"
    role: str = "Generic agent"
    capabilities: List[str] = []

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        raise NotImplementedError

    async def run_and_log(self, ctx: AgentContext, intent: str, payload: Dict[str, Any]) -> AgentResult:
        start = time.perf_counter()
        result = await self.execute(ctx, payload)
        elapsed_ms = int((time.perf_counter() - start) * 1000)
        result.duration_ms = elapsed_ms

        task = AgentTask(
            user_id=ctx.user.id,
            agent_name=self.name,
            intent=intent,
            input_payload=payload,
            output_payload={"status": result.status, "summary": result.summary, "data_keys": list(result.data.keys())},
            status=result.status,
            duration_ms=elapsed_ms,
        )
        ctx.db.add(task)
        return result


def log_agent_comm(
    db: Session,
    user_id: Optional[str],
    source_agent: str,
    target_agent: str,
    action: str,
    request_summary: str,
    response_summary: str,
    protocol: str = "internal-coordinator",
    target_origin: Optional[str] = None,
    consent_granted: bool = True,
    private_context_shared: bool = False,
    status: str = "success",
) -> AgentCommunicationLog:
    entry = AgentCommunicationLog(
        user_id=user_id,
        source_agent=source_agent,
        target_agent=target_agent,
        target_origin=target_origin,
        protocol=protocol,
        action=action,
        request_summary=request_summary[:500],
        response_summary=response_summary[:500],
        consent_granted=consent_granted,
        private_context_shared=private_context_shared,
        status=status,
    )
    db.add(entry)
    return entry
