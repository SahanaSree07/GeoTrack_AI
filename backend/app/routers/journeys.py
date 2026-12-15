from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Journey, JourneyLocationPoint, SharingPermission, User, UserProfile
from app.routers.ws import ws_manager
from app.schemas import (
    JourneyDetailOut,
    JourneyEndRequest,
    JourneyStartRequest,
    JourneySummaryOut,
    LocationPointCreate,
    LocationPointOut,
)
from app.security import get_current_user, record_audit_log
from app.services.geo import haversine_km
from app.services.notifications import create_notification_if_enabled

router = APIRouter(prefix="/api/journeys", tags=["Journeys"])


def _ensure_aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _compute_active_duration_seconds(journey: Journey, now: Optional[datetime] = None) -> int:
    ref = now or datetime.now(timezone.utc)
    if journey.status == "paused" and journey.paused_at:
        ref = _ensure_aware(journey.paused_at)
    elif journey.status == "completed" and journey.ended_at:
        ref = _ensure_aware(journey.ended_at)
    total = int((ref - _ensure_aware(journey.started_at)).total_seconds()) - journey.accumulated_pause_seconds
    return max(total, 0)


@router.get("", response_model=List[JourneySummaryOut])
def list_journeys(
    search: Optional[str] = None,
    status_filter: Optional[str] = Query(None, alias="status"),
    transport_mode: Optional[str] = None,
    date_from: Optional[datetime] = None,
    date_to: Optional[datetime] = None,
    sort_by: str = Query("started_at", pattern="^(started_at|distance_km|duration_seconds|avg_speed_kmh)$"),
    sort_order: str = Query("desc", pattern="^(asc|desc)$"),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    q = db.query(Journey).filter(Journey.user_id == user.id)
    if status_filter:
        q = q.filter(Journey.status == status_filter)
    if transport_mode:
        q = q.filter(Journey.transport_mode == transport_mode)
    if date_from:
        q = q.filter(Journey.started_at >= date_from)
    if date_to:
        q = q.filter(Journey.started_at <= date_to)
    if search:
        term = f"%{search.strip()}%"
        q = q.filter(
            (Journey.title.ilike(term))
            | (Journey.origin_name.ilike(term))
            | (Journey.destination_name.ilike(term))
        )

    col = getattr(Journey, sort_by)
    q = q.order_by(col.desc() if sort_order == "desc" else col.asc())
    return q.all()


@router.get("/active", response_model=Optional[JourneyDetailOut])
def get_active_journey(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    j = (
        db.query(Journey)
        .filter(Journey.user_id == user.id, Journey.status.in_(["active", "paused"]))
        .order_by(Journey.started_at.desc())
        .first()
    )
    if not j:
        return None
    j.duration_seconds = _compute_active_duration_seconds(j)
    return j


@router.post("/start", response_model=JourneyDetailOut, status_code=status.HTTP_201_CREATED)
def start_journey(
    payload: JourneyStartRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    existing_active = (
        db.query(Journey)
        .filter(Journey.user_id == user.id, Journey.status.in_(["active", "paused"]))
        .first()
    )
    if existing_active:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="You already have an active or paused journey. End it before starting a new one.",
        )

    now = datetime.now(timezone.utc)
    journey = Journey(
        user_id=user.id,
        title=payload.title.strip(),
        origin_name=payload.origin_name,
        origin_lat=payload.origin_lat,
        origin_lng=payload.origin_lng,
        destination_name=payload.destination_name,
        destination_lat=payload.destination_lat,
        destination_lng=payload.destination_lng,
        status="active",
        transport_mode=payload.transport_mode,
        started_at=now,
        notes=payload.notes,
    )
    db.add(journey)
    db.flush()

    if payload.origin_lat is not None and payload.origin_lng is not None:
        pt = JourneyLocationPoint(
            journey_id=journey.id,
            latitude=payload.origin_lat,
            longitude=payload.origin_lng,
            recorded_at=now,
        )
        db.add(pt)
        if user.profile:
            user.profile.last_known_lat = payload.origin_lat
            user.profile.last_known_lng = payload.origin_lng
            user.profile.last_known_at = now

    create_notification_if_enabled(
        db,
        user.id,
        "journey",
        "Journey Started",
        f"Live tracking started for '{journey.title}'.",
        {"journey_id": journey.id},
    )
    record_audit_log(db, user.id, "journey_started", "journey", journey.id, {"title": journey.title}, request)
    db.commit()
    db.refresh(journey)
    return journey


@router.post("/{journey_id}/points", response_model=LocationPointOut)
async def add_location_point(
    journey_id: str,
    payload: LocationPointCreate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    journey = db.query(Journey).filter(Journey.id == journey_id, Journey.user_id == user.id).first()
    if not journey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journey not found.")
    if journey.status != "active":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Can only record points while journey is active.")

    now = payload.recorded_at or datetime.now(timezone.utc)
    if now.tzinfo is None:
        now = now.replace(tzinfo=timezone.utc)

    last_pt = (
        db.query(JourneyLocationPoint)
        .filter(JourneyLocationPoint.journey_id == journey.id)
        .order_by(JourneyLocationPoint.recorded_at.desc())
        .first()
    )

    computed_speed = payload.speed_kmh
    if last_pt:
        delta_km = haversine_km(last_pt.latitude, last_pt.longitude, payload.latitude, payload.longitude)
        # Filter extreme GPS jitter (< 5 meters or impossible teleports) unless first move
        if delta_km >= 0.005:
            journey.distance_km = round(journey.distance_km + delta_km, 4)
        dt_sec = max((_ensure_aware(now) - _ensure_aware(last_pt.recorded_at)).total_seconds(), 0.0)
        if computed_speed is None and dt_sec >= 1.0:
            computed_speed = round((delta_km / dt_sec) * 3600.0, 2)
    else:
        if journey.origin_lat is None:
            journey.origin_lat = payload.latitude
            journey.origin_lng = payload.longitude

    pt = JourneyLocationPoint(
        journey_id=journey.id,
        latitude=payload.latitude,
        longitude=payload.longitude,
        accuracy_m=payload.accuracy_m,
        speed_kmh=computed_speed,
        heading=payload.heading,
        altitude_m=payload.altitude_m,
        recorded_at=now,
    )
    db.add(pt)

    journey.duration_seconds = _compute_active_duration_seconds(journey, now)
    if journey.duration_seconds > 0:
        journey.avg_speed_kmh = round((journey.distance_km / journey.duration_seconds) * 3600.0, 2)
    if computed_speed is not None and computed_speed > journey.max_speed_kmh:
        journey.max_speed_kmh = round(computed_speed, 2)

    if not user.profile:
        db.add(UserProfile(user_id=user.id))
        db.flush()
    user.profile.last_known_lat = payload.latitude
    user.profile.last_known_lng = payload.longitude
    user.profile.last_known_at = now

    db.commit()
    db.refresh(pt)

    # Broadcast over WebSocket to journey listeners & any active live-share tokens
    event_payload = {
        "type": "location_update",
        "journey_id": journey.id,
        "latitude": pt.latitude,
        "longitude": pt.longitude,
        "speed_kmh": pt.speed_kmh,
        "distance_km": round(journey.distance_km, 2),
        "duration_seconds": journey.duration_seconds,
        "avg_speed_kmh": journey.avg_speed_kmh,
        "recorded_at": pt.recorded_at.isoformat(),
    }
    await ws_manager.broadcast_journey(journey.id, event_payload)

    active_shares = (
        db.query(SharingPermission)
        .filter(
            SharingPermission.owner_id == user.id,
            SharingPermission.scope == "live_location",
            SharingPermission.is_active == True,  # noqa: E712
        )
        .all()
    )
    for perm in active_shares:
        for sess in perm.sessions:
            if sess.is_active:
                await ws_manager.broadcast_share(sess.share_token, event_payload)

    return pt


@router.post("/{journey_id}/pause", response_model=JourneySummaryOut)
def pause_journey(journey_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    journey = db.query(Journey).filter(Journey.id == journey_id, Journey.user_id == user.id).first()
    if not journey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journey not found.")
    if journey.status != "active":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only active journeys can be paused.")

    now = datetime.now(timezone.utc)
    journey.duration_seconds = max(
        _compute_active_duration_seconds(journey, now),
        journey.duration_seconds or 0,
    )
    journey.status = "paused"
    journey.paused_at = now
    db.commit()
    db.refresh(journey)
    return journey


@router.post("/{journey_id}/resume", response_model=JourneySummaryOut)
def resume_journey(journey_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    journey = db.query(Journey).filter(Journey.id == journey_id, Journey.user_id == user.id).first()
    if not journey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journey not found.")
    if journey.status != "paused":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Only paused journeys can be resumed.")

    now = datetime.now(timezone.utc)
    if journey.paused_at:
        paused_sec = int((now - _ensure_aware(journey.paused_at)).total_seconds())
        journey.accumulated_pause_seconds += max(paused_sec, 0)
    journey.paused_at = None
    journey.status = "active"
    db.commit()
    db.refresh(journey)
    return journey


@router.post("/{journey_id}/end", response_model=JourneyDetailOut)
def end_journey(
    journey_id: str,
    payload: JourneyEndRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    journey = db.query(Journey).filter(Journey.id == journey_id, Journey.user_id == user.id).first()
    if not journey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journey not found.")
    if journey.status == "completed":
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Journey is already completed.")

    now = datetime.now(timezone.utc)
    if journey.status == "paused" and journey.paused_at:
        paused_sec = int((now - _ensure_aware(journey.paused_at)).total_seconds())
        journey.accumulated_pause_seconds += max(paused_sec, 0)
        journey.paused_at = None

    journey.status = "completed"
    journey.ended_at = now
    journey.duration_seconds = max(
        _compute_active_duration_seconds(journey, now),
        journey.duration_seconds or 0,
    )
    if journey.duration_seconds > 0:
        journey.avg_speed_kmh = round((journey.distance_km / journey.duration_seconds) * 3600.0, 2)

    if payload.destination_name:
        journey.destination_name = payload.destination_name
    if payload.destination_lat is not None:
        journey.destination_lat = payload.destination_lat
    if payload.destination_lng is not None:
        journey.destination_lng = payload.destination_lng
    if payload.notes is not None:
        journey.notes = payload.notes

    create_notification_if_enabled(
        db,
        user.id,
        "journey",
        "Journey Completed",
        f"'{journey.title}' finished: {journey.distance_km:.2f} km in {round(journey.duration_seconds / 60.0, 1)} min.",
        {"journey_id": journey.id, "distance_km": journey.distance_km},
    )
    record_audit_log(db, user.id, "journey_completed", "journey", journey.id, {"distance_km": journey.distance_km}, request)
    db.commit()
    db.refresh(journey)
    return journey


@router.get("/{journey_id}", response_model=JourneyDetailOut)
def get_journey(journey_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    journey = db.query(Journey).filter(Journey.id == journey_id, Journey.user_id == user.id).first()
    if not journey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journey not found.")
    return journey


@router.delete("/{journey_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_journey(
    journey_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    journey = db.query(Journey).filter(Journey.id == journey_id, Journey.user_id == user.id).first()
    if not journey:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Journey not found.")
    db.delete(journey)
    record_audit_log(db, user.id, "journey_deleted", "journey", journey_id, {}, request)
    db.commit()
    return None
