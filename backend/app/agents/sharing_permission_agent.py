from datetime import datetime, timezone
from typing import Any, Dict
from app.agents.base import AgentContext, AgentResult, BaseAgent
from app.models import SharingPermission


class SharingPermissionAgent(BaseAgent):
    name = "SharingPermissionAgent"
    role = "Enforces backend location-sharing authorization, checks expirations, manages revocations, and guards sensitive sharing actions."
    capabilities = [
        "audit_active_shares",
        "enforce_explicit_consent",
        "verify_recipient_access",
        "revoke_sharing_permission",
    ]

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        action = payload.get("action", "status")
        now = datetime.now(timezone.utc)

        if action == "request_share" and not ctx.confirm_sensitive_action:
            return AgentResult(
                agent_name=self.name,
                status="denied",
                summary="Explicit user confirmation is required before activating or modifying location-sharing permissions.",
                data={"requires_confirmation": True, "action": "request_share"},
            )

        active_perms = (
            ctx.db.query(SharingPermission)
            .filter(SharingPermission.owner_id == ctx.user.id, SharingPermission.is_active == True)  # noqa: E712
            .all()
        )
        valid_active = []
        for p in active_perms:
            exp = p.expires_at.replace(tzinfo=timezone.utc) if p.expires_at and p.expires_at.tzinfo is None else p.expires_at
            if exp and exp < now:
                p.is_active = False
                continue
            valid_active.append(
                {
                    "permission_id": p.id,
                    "scope": p.scope,
                    "recipient_email": p.recipient_email,
                    "history_filter_type": p.history_filter_type,
                    "expires_at": exp.isoformat() if exp else None,
                }
            )

        if not valid_active:
            summary = "Your location and journey history are currently private. No active sharing permissions exist."
        else:
            summary = f"You have {len(valid_active)} active sharing permission(s). You can revoke any of them immediately from Journey Sharing."

        return AgentResult(
            agent_name=self.name,
            status="ok",
            summary=summary,
            data={"active_permissions": valid_active, "count": len(valid_active)},
        )
