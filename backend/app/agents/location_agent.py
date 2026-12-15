from typing import Any, Dict
from app.agents.base import AgentContext, AgentResult, BaseAgent
from app.models import Journey, SavedPlace, UserProfile
from app.services.geo import haversine_km, reverse_geocode


class LocationAgent(BaseAgent):
    name = "LocationAgent"
    role = "Processes authorised GPS coordinates, identifies current journey state, and resolves location context."
    capabilities = [
        "get_current_location",
        "identify_active_journey_state",
        "match_saved_places",
        "reverse_geocode_authorised",
    ]

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        profile = ctx.db.query(UserProfile).filter(UserProfile.user_id == ctx.user.id).first()
        active_journey = (
            ctx.db.query(Journey)
            .filter(Journey.user_id == ctx.user.id, Journey.status.in_(["active", "paused"]))
            .order_by(Journey.started_at.desc())
            .first()
        )

        lat = ctx.current_lat if ctx.current_lat is not None else (profile.last_known_lat if profile else None)
        lng = ctx.current_lng if ctx.current_lng is not None else (profile.last_known_lng if profile else None)

        if lat is None or lng is None:
            journey_state = active_journey.status if active_journey else "not_tracking"
            return AgentResult(
                agent_name=self.name,
                status="warning",
                summary="No authorised live GPS coordinates are currently available. Please grant browser location permission or start tracking.",
                data={
                    "has_location": False,
                    "journey_state": journey_state,
                    "active_journey_id": active_journey.id if active_journey else None,
                },
            )

        rev = await reverse_geocode(lat, lng)
        saved_places = ctx.db.query(SavedPlace).filter(SavedPlace.user_id == ctx.user.id).all()
        nearest_saved = None
        min_dist = 999999.0
        for sp in saved_places:
            d = haversine_km(lat, lng, sp.latitude, sp.longitude)
            if d < min_dist:
                min_dist = d
                nearest_saved = {
                    "id": sp.id,
                    "name": sp.name,
                    "category": sp.category,
                    "distance_km": round(d, 2),
                    "latitude": sp.latitude,
                    "longitude": sp.longitude,
                }

        journey_state = active_journey.status if active_journey else "not_tracking"
        summary = f"Current coordinates ({lat:.5f}, {lng:.5f}) near {rev.get('display_name', 'unknown address')}. Tracking state: {journey_state}."
        if nearest_saved and nearest_saved["distance_km"] <= 1.0:
            summary += f" Near saved place '{nearest_saved['name']}' ({nearest_saved['distance_km']} km)."

        return AgentResult(
            agent_name=self.name,
            status="ok",
            summary=summary,
            data={
                "has_location": True,
                "latitude": lat,
                "longitude": lng,
                "address": rev.get("display_name"),
                "journey_state": journey_state,
                "active_journey": {
                    "id": active_journey.id,
                    "title": active_journey.title,
                    "status": active_journey.status,
                    "distance_km": round(active_journey.distance_km, 2),
                    "duration_seconds": active_journey.duration_seconds,
                    "destination_name": active_journey.destination_name,
                    "destination_lat": active_journey.destination_lat,
                    "destination_lng": active_journey.destination_lng,
                }
                if active_journey
                else None,
                "nearest_saved_place": nearest_saved,
            },
        )
