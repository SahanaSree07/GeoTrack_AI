from collections import Counter
from typing import Any, Dict, List
import numpy as np
from app.agents.base import AgentContext, AgentResult, BaseAgent
from app.models import Journey


class JourneyAnalysisAgent(BaseAgent):
    name = "JourneyAnalysisAgent"
    role = "Analyses previous journeys, calculates route metrics, compares historical runs, and detects unusual patterns."
    capabilities = [
        "analyse_journey_history",
        "identify_frequent_routes",
        "detect_unusual_patterns",
        "compare_active_to_history",
    ]

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        limit = int(payload.get("limit", 5))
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
                summary="You have no recorded journeys yet. Start a live journey to begin building your travel history.",
                data={"total_journeys": 0, "recent_journeys": [], "frequent_routes": [], "anomalies": []},
            )

        completed = [j for j in journeys if j.status == "completed"]
        route_counter = Counter()
        route_durations: Dict[str, List[float]] = {}
        for j in completed:
            origin = (j.origin_name or "Origin").split(",")[0].strip()
            dest = (j.destination_name or j.title or "Destination").split(",")[0].strip()
            key = f"{origin} -> {dest}"
            route_counter[key] += 1
            route_durations.setdefault(key, []).append(j.duration_seconds / 60.0)

        frequent_routes = []
        for route_name, count in route_counter.most_common(5):
            durs = route_durations[route_name]
            frequent_routes.append(
                {
                    "route": route_name,
                    "trips": count,
                    "avg_duration_min": round(float(np.mean(durs)), 1),
                }
            )

        # Detect unusual patterns (duration > 1.5x or speed anomaly on similar routes or overall)
        anomalies = []
        if len(completed) >= 3:
            durations = [j.duration_seconds / 60.0 for j in completed if j.duration_seconds > 0]
            if durations:
                mean_d = float(np.mean(durations))
                std_d = float(np.std(durations))
                for j in completed[:10]:
                    dur_min = j.duration_seconds / 60.0
                    if std_d > 1.0 and dur_min > mean_d + 1.8 * std_d:
                        anomalies.append(
                            {
                                "journey_id": j.id,
                                "title": j.title,
                                "duration_min": round(dur_min, 1),
                                "baseline_mean_min": round(mean_d, 1),
                                "reason": f"Duration ({dur_min:.1f} min) significantly exceeded your historical mean ({mean_d:.1f} min).",
                            }
                        )

        recent = [
            {
                "id": j.id,
                "title": j.title,
                "origin_name": j.origin_name,
                "destination_name": j.destination_name,
                "distance_km": round(j.distance_km, 2),
                "duration_min": round(j.duration_seconds / 60.0, 1),
                "avg_speed_kmh": round(j.avg_speed_kmh, 1),
                "status": j.status,
                "started_at": j.started_at.isoformat(),
            }
            for j in journeys[:limit]
        ]

        total_dist = round(sum(j.distance_km for j in journeys), 2)
        avg_dur = round(float(np.mean([j.duration_seconds / 60.0 for j in completed])), 1) if completed else 0.0
        top_route_txt = f" Top route: {frequent_routes[0]['route']} ({frequent_routes[0]['trips']} trips, avg {frequent_routes[0]['avg_duration_min']} min)." if frequent_routes else ""

        return AgentResult(
            agent_name=self.name,
            status="ok",
            summary=f"Analysed {len(journeys)} recorded journeys totaling {total_dist} km (avg completed duration {avg_dur} min).{top_route_txt}",
            data={
                "total_journeys": len(journeys),
                "completed_journeys": len(completed),
                "total_distance_km": total_dist,
                "avg_completed_duration_min": avg_dur,
                "recent_journeys": recent,
                "frequent_routes": frequent_routes,
                "anomalies": anomalies,
            },
        )
