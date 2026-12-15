from datetime import datetime, timezone
from typing import Any, Dict, List, Optional
import numpy as np
from sklearn.linear_model import Ridge
from app.agents.base import AgentContext, AgentResult, BaseAgent
from app.models import Journey
from app.services.geo import get_routes


class ETAPredictionAgent(BaseAgent):
    name = "ETAPredictionAgent"
    role = "Predicts arrival times using routing telemetry, historical journey durations, and Scikit-learn regression when sufficient data exists."
    capabilities = [
        "predict_eta",
        "compare_with_historical_eta",
        "explain_eta_factors",
    ]

    async def execute(self, ctx: AgentContext, payload: Dict[str, Any]) -> AgentResult:
        olat = payload.get("origin_lat", ctx.current_lat)
        olng = payload.get("origin_lng", ctx.current_lng)
        dlat = payload.get("dest_lat", ctx.destination_lat)
        dlng = payload.get("dest_lng", ctx.destination_lng)
        mode = payload.get("transport_mode", "driving")
        dest_name = payload.get("destination_name", ctx.destination_name)

        if olat is None or olng is None or dlat is None or dlng is None:
            return AgentResult(
                agent_name=self.name,
                status="warning",
                summary="Both current origin coordinates and destination coordinates are required to compute an ETA.",
                data={"confidence": "none", "eta_available": False},
            )

        route_res = await get_routes(olat, olng, dlat, dlng, mode=mode)
        primary_route = route_res["routes"][0]
        route_dist_km = primary_route["distance_km"]
        route_base_min = primary_route["duration_minutes"]

        completed: List[Journey] = (
            ctx.db.query(Journey)
            .filter(
                Journey.user_id == ctx.user.id,
                Journey.status == "completed",
                Journey.distance_km > 0.1,
                Journey.duration_seconds > 30,
            )
            .all()
        )

        # Historical matching for same destination name
        matching_dest = []
        if dest_name:
            needle = dest_name.lower().split(",")[0].strip()
            matching_dest = [
                j for j in completed
                if j.destination_name and needle in j.destination_name.lower()
            ]
        hist_avg_min: Optional[float] = (
            round(float(np.mean([j.duration_seconds / 60.0 for j in matching_dest])), 1)
            if matching_dest
            else None
        )

        # Train Scikit-learn Ridge model if >= 5 valid completed journeys exist
        now_hour = datetime.now(timezone.utc).hour
        is_peak = 1.0 if (7 <= now_hour <= 10 or 17 <= now_hour <= 20) else 0.0
        mode_map = {"walking": 0.0, "cycling": 1.0, "transit": 2.0, "driving": 3.0}

        if len(completed) >= 5:
            X = []
            y = []
            for j in completed:
                h = j.started_at.hour if j.started_at else 12
                pk = 1.0 if (7 <= h <= 10 or 17 <= h <= 20) else 0.0
                X.append([j.distance_km, pk, mode_map.get(j.transport_mode, 3.0)])
                y.append(j.duration_seconds / 60.0)

            model = Ridge(alpha=1.0)
            model.fit(np.array(X), np.array(y))
            ml_pred = float(model.predict(np.array([[route_dist_km, is_peak, mode_map.get(mode, 3.0)]]))[0])
            ml_pred = max(1.0, ml_pred)

            # Blend routing engine baseline (60%) + personalized ML regression (40%)
            predicted_min = round(0.6 * route_base_min + 0.4 * ml_pred, 1)
            model_tier = "personalized_ml_hybrid"
            confidence = "high" if len(completed) >= 12 else "moderate"
            data_note = f"Personalized with Scikit-learn Ridge regression trained on {len(completed)} of your completed journeys."
        else:
            predicted_min = round(route_base_min * (1.12 if is_peak and mode == "driving" else 1.0), 1)
            model_tier = "baseline_routing"
            confidence = "low_insufficient_history"
            data_note = (
                f"Insufficient personal training data ({len(completed)}/5 completed journeys). "
                "Using baseline routing estimate with peak-hour factor rather than claiming historical accuracy."
            )

        factors = [
            f"Route distance: {route_dist_km} km ({route_res['provider']})",
            f"Transport mode: {mode}",
            f"Time-of-day factor: {'peak traffic window' if is_peak else 'off-peak window'}",
        ]
        if hist_avg_min is not None:
            factors.append(f"Your historical average to '{dest_name}': {hist_avg_min} min across {len(matching_dest)} trip(s)")

        eta_timestamp = datetime.now(timezone.utc).timestamp() + predicted_min * 60
        eta_iso = datetime.fromtimestamp(eta_timestamp, tz=timezone.utc).isoformat()

        summary = (
            f"Estimated arrival to {dest_name or 'destination'} in ~{predicted_min} min "
            f"({route_dist_km} km via {mode}). {data_note}"
        )

        return AgentResult(
            agent_name=self.name,
            status="ok",
            summary=summary,
            data={
                "eta_available": True,
                "predicted_minutes": predicted_min,
                "baseline_route_minutes": route_base_min,
                "distance_km": route_dist_km,
                "historical_average_minutes": hist_avg_min,
                "historical_sample_count": len(matching_dest),
                "total_training_journeys": len(completed),
                "model_tier": model_tier,
                "confidence": confidence,
                "estimated_arrival_iso": eta_iso,
                "factors": factors,
            },
        )
