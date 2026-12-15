from typing import Any, Dict
from app.agents.base import AgentContext, AgentResult, BaseAgent
from app.services.geo import get_routes


class RouteRecommendationAgent(BaseAgent):
    name = "RouteRecommendationAgent"
    role = "Searches routes between locations, compares primary and alternative paths, and recommends optimal travel options."
    capabilities = [
        "search_routes",
        "compare_alternatives",
        "recommend_best_route",
    ]

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        olat = payload.get("origin_lat", ctx.current_lat)
        olng = payload.get("origin_lng", ctx.current_lng)
        dlat = payload.get("dest_lat", ctx.destination_lat)
        dlng = payload.get("dest_lng", ctx.destination_lng)
        mode = payload.get("transport_mode", "driving")

        if olat is None or olng is None or dlat is None or dlng is None:
            return AgentResult(
                agent_name=self.name,
                status="warning",
                summary="Need both origin and destination coordinates to compare and recommend routes.",
                data={"routes": []},
            )

        res = await get_routes(olat, olng, dlat, dlng, mode=mode)
        routes = res.get("routes", [])
        if not routes:
            return AgentResult(
                agent_name=self.name,
                status="error",
                summary="Could not find any route between the selected coordinates.",
                data={"routes": []},
            )

        best = min(routes, key=lambda r: (r["duration_minutes"], r["distance_km"]))
        alt_count = len(routes) - 1
        summary = (
            f"Found {len(routes)} route option(s) via {res['provider']} ({mode}). "
            f"Recommended: {best['distance_km']} km, ~{best['duration_minutes']} min."
        )
        if alt_count > 0:
            alts = [f"{r['label']}: {r['distance_km']} km ({r['duration_minutes']} min)" for r in routes[1:]]
            summary += " Alternatives: " + "; ".join(alts) + "."
        if res.get("warning"):
            summary += f" Note: {res['warning']}"

        return AgentResult(
            agent_name=self.name,
            status="ok",
            summary=summary,
            data={
                "provider": res["provider"],
                "mode": mode,
                "routes": routes,
                "recommended_route_index": best["index"],
                "warning": res.get("warning"),
            },
        )
