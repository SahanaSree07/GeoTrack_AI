from collections import Counter
from datetime import datetime, timedelta, timezone
from typing import Any, Dict, List
from app.agents.base import AgentContext, AgentResult, BaseAgent
from app.models import Journey


class TravelInsightsAgent(BaseAgent):
    name = "TravelInsightsAgent"
    role = "Analyses travel habits, calculates daily/weekly totals, identifies frequent destinations, and compares periods."
    capabilities = [
        "weekly_travel_comparison",
        "frequent_destinations",
        "daily_distance_breakdown",
        "habit_summary",
    ]

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        now = datetime.now(timezone.utc)
        today_start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        week_start = today_start - timedelta(days=6)
        prev_week_start = week_start - timedelta(days=7)

        journeys: List[Journey] = (
            ctx.db.query(Journey)
            .filter(Journey.user_id == ctx.user.id)
            .order_by(Journey.started_at.desc())
            .all()
        )

        if not journeys:
            return AgentResult(
                agent_name=self.name,
                status="ok",
                summary="No travel history recorded yet to generate habit insights.",
                data={"today_km": 0.0, "this_week_km": 0.0, "last_week_km": 0.0, "top_destinations": []},
            )

        def _aware(dt: datetime) -> datetime:
            return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)

        today_km = round(sum(j.distance_km for j in journeys if _aware(j.started_at) >= today_start), 2)
        this_week = [j for j in journeys if _aware(j.started_at) >= week_start]
        last_week = [j for j in journeys if prev_week_start <= _aware(j.started_at) < week_start]

        this_week_km = round(sum(j.distance_km for j in this_week), 2)
        last_week_km = round(sum(j.distance_km for j in last_week), 2)

        dest_counter = Counter()
        for j in journeys:
            name = (j.destination_name or j.title or "").strip()
            if name:
                dest_counter[name.split(",")[0]] += 1

        top_dests = [{"destination": k, "visits": v} for k, v in dest_counter.most_common(5)]

        delta_km = round(this_week_km - last_week_km, 2)
        delta_dir = "more" if delta_km >= 0 else "less"
        summary = (
            f"Today you travelled {today_km} km. Over the last 7 days you covered {this_week_km} km "
            f"across {len(this_week)} trip(s) ({abs(delta_km)} km {delta_dir} than the prior 7-day window: {last_week_km} km)."
        )
        if top_dests:
            summary += f" Most visited destination: {top_dests[0]['destination']} ({top_dests[0]['visits']} visits)."

        return AgentResult(
            agent_name=self.name,
            status="ok",
            summary=summary,
            data={
                "today_km": today_km,
                "this_week_km": this_week_km,
                "this_week_trips": len(this_week),
                "last_week_km": last_week_km,
                "last_week_trips": len(last_week),
                "delta_km": delta_km,
                "top_destinations": top_dests,
            },
        )
