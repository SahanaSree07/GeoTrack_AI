import re
from typing import Any, Dict, List, Optional
import httpx
from app.agents.base import AgentContext, AgentResult, log_agent_comm
from app.agents.eta_prediction_agent import ETAPredictionAgent
from app.agents.journey_analysis_agent import JourneyAnalysisAgent
from app.agents.location_agent import LocationAgent
from app.agents.route_recommendation_agent import RouteRecommendationAgent
from app.agents.sharing_permission_agent import SharingPermissionAgent
from app.agents.travel_insights_agent import TravelInsightsAgent
from app.config import get_settings
from app.models import SavedPlace
from app.services.geo import geocode_place, search_nearby_places

settings = get_settings()


class CentralAgentCoordinator:
    """
    Central coordinator routing user queries across the 6 specialized GeoTrack agents,
    enforcing privacy boundaries and recording structured inter-agent communication logs.
    """

    def __init__(self) -> None:
        self.location_agent = LocationAgent()
        self.journey_agent = JourneyAnalysisAgent()
        self.eta_agent = ETAPredictionAgent()
        self.route_agent = RouteRecommendationAgent()
        self.insights_agent = TravelInsightsAgent()
        self.sharing_agent = SharingPermissionAgent()

    def _detect_intents(self, query: str) -> List[str]:
        q = query.lower()
        intents: List[str] = []

        if any(k in q for k in ["share", "permission", "who can see", "revoke", "access"]):
            intents.append("sharing")
        if any(k in q for k in ["where am i", "current location", "my location", "tracking status"]):
            intents.append("location")
        if any(k in q for k in ["eta", "reach", "on time", "arrival", "how long will", "how far is"]):
            intents.append("eta")
        if any(k in q for k in ["route", "navigate", "take me", "directions", "better route", "path"]):
            intents.append("route")
        if any(k in q for k in ["nearby", "nearest", "hospital", "petrol", "fuel", "pharmacy", "cafe", "find "]):
            intents.append("search_place")
        if any(k in q for k in ["last", "history", "previous", "unusual", "usually take", "college journey"]):
            intents.append("journey_analysis")
        if any(k in q for k in ["today", "week", "month", "frequent", "habit", "compare", "most visited", "how far have i"]):
            intents.append("insights")

        if not intents:
            intents = ["location", "insights"]
        return list(dict.fromkeys(intents))

    async def _maybe_resolve_destination(self, ctx: AgentContext, query: str) -> Optional[Dict[str, Any]]:
        """Resolve saved places (home/college/work) or geocode destination text from query."""
        if ctx.destination_lat is not None and ctx.destination_lng is not None:
            return {
                "name": ctx.destination_name or "Selected destination",
                "latitude": ctx.destination_lat,
                "longitude": ctx.destination_lng,
            }

        q_lower = query.lower()
        saved = ctx.db.query(SavedPlace).filter(SavedPlace.user_id == ctx.user.id).all()
        for sp in saved:
            if sp.name.lower() in q_lower or sp.category.lower() in q_lower:
                ctx.destination_lat = sp.latitude
                ctx.destination_lng = sp.longitude
                ctx.destination_name = sp.name
                return {"name": sp.name, "latitude": sp.latitude, "longitude": sp.longitude}

        match = re.search(r"(?:to|find|near|towards)\s+([a-zA-Z0-9 ,.-]{3,60})", query, re.IGNORECASE)
        if match:
            target = match.group(1).strip(" .?!")
            if target.lower() not in {"my destination", "on time", "hospital", "hospitals", "petrol station"}:
                geo = await geocode_place(target, limit=1)
                if geo.get("results"):
                    top = geo["results"][0]
                    ctx.destination_lat = top["latitude"]
                    ctx.destination_lng = top["longitude"]
                    ctx.destination_name = top["name"]
                    return top
        return None

    async def _synthesize_with_llm(
        self,
        query: str,
        agent_outputs: List[AgentResult],
        api_key: Optional[str],
        base_url: Optional[str],
        model: Optional[str],
    ) -> Optional[str]:
        effective_key = api_key or settings.LLM_API_KEY
        if not effective_key:
            return None

        effective_base = (base_url or settings.LLM_API_BASE_URL).rstrip("/")
        effective_model = model or settings.LLM_MODEL
        facts = "\n".join(f"- [{r.agent_name} | {r.status}]: {r.summary}" for r in agent_outputs)
        system_prompt = (
            "You are the GeoTrack AI Smart Journey Coordinator. "
            "Answer the user's question concisely using ONLY the verified facts returned by the specialized agents below. "
            "Never invent coordinates, journeys, durations, or permissions not present in the facts."
        )
        try:
            async with httpx.AsyncClient(timeout=12.0) as client:
                resp = await client.post(
                    f"{effective_base}/chat/completions",
                    headers={"Authorization": f"Bearer {effective_key}", "Content-Type": "application/json"},
                    json={
                        "model": effective_model,
                        "messages": [
                            {"role": "system", "content": system_prompt},
                            {"role": "user", "content": f"User query: {query}\n\nVerified Agent Outputs:\n{facts}"},
                        ],
                        "temperature": 0.2,
                        "max_tokens": 350,
                    },
                )
                resp.raise_for_status()
                data = resp.json()
                return data["choices"][0]["message"]["content"].strip()
        except Exception:
            return None

    async def handle_query(
        self,
        ctx: AgentContext,
        query: str,
        llm_api_key: Optional[str] = None,
        llm_base_url: Optional[str] = None,
        llm_model: Optional[str] = None,
    ) -> Dict[str, Any]:
        intents = self._detect_intents(query)
        results: List[AgentResult] = []
        dispatched_agents: List[str] = []

        # Step 1: LocationAgent if spatial context needed
        loc_result: Optional[AgentResult] = None
        if any(i in intents for i in ["location", "eta", "route", "search_place"]):
            loc_result = await self.location_agent.run_and_log(ctx, "resolve_location", {"query": query})
            results.append(loc_result)
            dispatched_agents.append(self.location_agent.name)
            log_agent_comm(
                ctx.db,
                ctx.user.id,
                "CentralCoordinator",
                self.location_agent.name,
                "resolve_location",
                f"Requested location context for query: {query}",
                loc_result.summary,
            )
            if loc_result.data.get("has_location"):
                ctx.current_lat = loc_result.data["latitude"]
                ctx.current_lng = loc_result.data["longitude"]
                active = loc_result.data.get("active_journey")
                if active and active.get("destination_lat") is not None and ctx.destination_lat is None:
                    ctx.destination_lat = active["destination_lat"]
                    ctx.destination_lng = active["destination_lng"]
                    ctx.destination_name = active["destination_name"]

        resolved_dest = await self._maybe_resolve_destination(ctx, query)

        # Nearby search if requested
        nearby_places = []
        if "search_place" in intents and ctx.current_lat is not None and ctx.current_lng is not None:
            q_lower = query.lower()
            poi_term = None
            for term in ["hospital", "petrol", "fuel", "gas station", "pharmacy", "college", "airport", "station", "restaurant"]:
                if term in q_lower:
                    poi_term = "fuel" if term in {"petrol", "gas station"} else term
                    break
            if poi_term:
                nb = await search_nearby_places(poi_term, ctx.current_lat, ctx.current_lng)
                nearby_places = nb.get("results", [])[:5]

        # Step 2: SharingPermissionAgent
        if "sharing" in intents:
            action = "request_share" if any(w in query.lower() for w in ["share my", "start sharing", "send my location"]) else "status"
            share_res = await self.sharing_agent.run_and_log(ctx, action, {"action": action, "query": query})
            results.append(share_res)
            dispatched_agents.append(self.sharing_agent.name)
            log_agent_comm(
                ctx.db,
                ctx.user.id,
                "CentralCoordinator",
                self.sharing_agent.name,
                action,
                f"Evaluated sharing policy for: {query}",
                share_res.summary,
            )

        # Step 3: JourneyAnalysisAgent
        if "journey_analysis" in intents:
            ja_res = await self.journey_agent.run_and_log(ctx, "analyse_history", {"limit": 5})
            results.append(ja_res)
            dispatched_agents.append(self.journey_agent.name)
            log_agent_comm(
                ctx.db,
                ctx.user.id,
                "CentralCoordinator",
                self.journey_agent.name,
                "analyse_history",
                "Analysed historical journeys & route patterns",
                ja_res.summary,
            )

        # Step 4: TravelInsightsAgent
        if "insights" in intents:
            ins_res = await self.insights_agent.run_and_log(ctx, "compute_insights", {"query": query})
            results.append(ins_res)
            dispatched_agents.append(self.insights_agent.name)
            log_agent_comm(
                ctx.db,
                ctx.user.id,
                "CentralCoordinator",
                self.insights_agent.name,
                "compute_insights",
                "Computed daily/weekly travel comparison and frequent places",
                ins_res.summary,
            )

        # Step 5: RouteRecommendationAgent
        if "route" in intents:
            rt_res = await self.route_agent.run_and_log(ctx, "recommend_routes", {"destination_name": ctx.destination_name})
            results.append(rt_res)
            dispatched_agents.append(self.route_agent.name)
            log_agent_comm(
                ctx.db,
                ctx.user.id,
                "CentralCoordinator",
                self.route_agent.name,
                "recommend_routes",
                f"Searched routes to {ctx.destination_name or 'destination'}",
                rt_res.summary,
            )

        # Step 6: ETAPredictionAgent
        if "eta" in intents or ("route" in intents and ctx.destination_lat is not None and ctx.current_lat is not None):
            eta_res = await self.eta_agent.run_and_log(ctx, "predict_eta", {"destination_name": ctx.destination_name})
            results.append(eta_res)
            dispatched_agents.append(self.eta_agent.name)
            log_agent_comm(
                ctx.db,
                ctx.user.id,
                "CentralCoordinator",
                self.eta_agent.name,
                "predict_eta",
                f"Predicted ETA to {ctx.destination_name or 'destination'}",
                eta_res.summary,
            )

        llm_reply = await self._synthesize_with_llm(query, results, llm_api_key, llm_base_url, llm_model)
        if llm_reply:
            answer = llm_reply
            synthesis_mode = "llm_grounded"
        else:
            parts = [r.summary for r in results]
            if nearby_places:
                top_nb = ", ".join(f"{p['name']} ({p['distance_km']} km)" for p in nearby_places[:3])
                parts.append(f"Nearby matches found: {top_nb}.")
            answer = " ".join(parts)
            synthesis_mode = "deterministic_grounded"

        ctx.db.commit()

        return {
            "query": query,
            "intents": intents,
            "agents_invoked": dispatched_agents,
            "synthesis_mode": synthesis_mode,
            "answer": answer,
            "resolved_destination": resolved_dest,
            "nearby_places": nearby_places,
            "agent_results": [
                {
                    "agent": r.agent_name,
                    "status": r.status,
                    "summary": r.summary,
                    "duration_ms": r.duration_ms,
                    "data": r.data,
                }
                for r in results
            ],
        }
