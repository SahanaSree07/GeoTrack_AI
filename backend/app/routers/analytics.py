from collections import Counter, defaultdict
from datetime import datetime, timedelta, timezone
from typing import Dict, List, Optional
from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Journey, User
from app.security import get_current_user

router = APIRouter(prefix="/api/analytics", tags=["Travel Analytics"])


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


@router.get("/overview")
def get_analytics_overview(
    period: str = Query("30d", pattern="^(today|7d|30d|month|custom|all)$"),
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    now = datetime.now(timezone.utc)
    start_dt: Optional[datetime] = None
    end_dt: Optional[datetime] = None

    if period == "today":
        start_dt = now.replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "7d":
        start_dt = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "30d":
        start_dt = (now - timedelta(days=29)).replace(hour=0, minute=0, second=0, microsecond=0)
    elif period == "month":
        start_dt = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
    elif period == "custom":
        start_dt = _aware(date_from) if date_from else None
        end_dt = _aware(date_to) if date_to else None

    all_journeys: List[Journey] = (
        db.query(Journey)
        .filter(Journey.user_id == user.id)
        .order_by(Journey.started_at.asc())
        .all()
    )

    filtered: List[Journey] = []
    for j in all_journeys:
        st = _aware(j.started_at)
        if start_dt and st < start_dt:
            continue
        if end_dt and st > end_dt:
            continue
        filtered.append(j)

    total_distance = round(sum(j.distance_km for j in filtered), 2)
    total_journeys = len(filtered)
    completed = [j for j in filtered if j.status == "completed"]
    avg_duration_min = (
        round(sum(j.duration_seconds for j in completed) / len(completed) / 60.0, 1)
        if completed
        else 0.0
    )

    # Distinct active days in range for avg daily distance
    day_totals: Dict[str, float] = defaultdict(float)
    day_counts: Dict[str, int] = defaultdict(int)
    week_totals: Dict[str, float] = defaultdict(float)
    week_counts: Dict[str, int] = defaultdict(int)
    month_totals: Dict[str, float] = defaultdict(float)
    mode_totals: Dict[str, int] = defaultdict(int)
    dest_counter: Counter = Counter()
    route_counter: Counter = Counter()
    route_dur_map: Dict[str, List[float]] = defaultdict(list)

    for j in filtered:
        st = _aware(j.started_at)
        d_key = st.strftime("%Y-%m-%d")
        w_key = st.strftime("%Y-W%W")
        m_key = st.strftime("%Y-%m")
        day_totals[d_key] += j.distance_km
        day_counts[d_key] += 1
        week_totals[w_key] += j.distance_km
        week_counts[w_key] += 1
        month_totals[m_key] += j.distance_km
        mode_totals[j.transport_mode] += 1

        dest = (j.destination_name or j.title or "").split(",")[0].strip()
        if dest:
            dest_counter[dest] += 1
        orig = (j.origin_name or "Origin").split(",")[0].strip()
        if dest:
            r_key = f"{orig} -> {dest}"
            route_counter[r_key] += 1
            if j.duration_seconds > 0:
                route_dur_map[r_key].append(j.duration_seconds / 60.0)

    span_days = max(len(day_totals), 1)
    avg_daily_distance_km = round(total_distance / span_days, 2)

    daily_series = [
        {"date": k, "distance_km": round(day_totals[k], 2), "journeys": day_counts[k]}
        for k in sorted(day_totals.keys())[-30:]
    ]
    weekly_series = [
        {"week": k, "distance_km": round(week_totals[k], 2), "journeys": week_counts[k]}
        for k in sorted(week_totals.keys())[-12:]
    ]
    monthly_series = [
        {"month": k, "distance_km": round(month_totals[k], 2)}
        for k in sorted(month_totals.keys())[-12:]
    ]
    duration_comparison = [
        {
            "name": j.title[:22],
            "duration_min": round(j.duration_seconds / 60.0, 1),
            "distance_km": round(j.distance_km, 2),
            "avg_speed_kmh": round(j.avg_speed_kmh, 1),
        }
        for j in completed[-10:]
    ]
    frequent_destinations = [
        {"name": k, "visits": v} for k, v in dest_counter.most_common(6)
    ]
    frequent_routes = [
        {
            "route": k,
            "trips": v,
            "avg_duration_min": round(sum(route_dur_map[k]) / len(route_dur_map[k]), 1) if route_dur_map[k] else 0.0,
        }
        for k, v in route_counter.most_common(6)
    ]
    transport_breakdown = [{"mode": k, "count": v} for k, v in mode_totals.items()]

    return {
        "period": period,
        "summary": {
            "total_distance_km": total_distance,
            "total_journeys": total_journeys,
            "completed_journeys": len(completed),
            "avg_duration_min": avg_duration_min,
            "avg_daily_distance_km": avg_daily_distance_km,
        },
        "charts": {
            "daily_distance": daily_series,
            "weekly_activity": weekly_series,
            "monthly_distance": monthly_series,
            "duration_comparison": duration_comparison,
            "frequent_destinations": frequent_destinations,
            "frequent_routes": frequent_routes,
            "transport_breakdown": transport_breakdown,
        },
    }
