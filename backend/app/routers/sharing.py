from datetime import datetime, timedelta, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import (
    Journey,
    SharedJourneyRecord,
    SharingPermission,
    SharingSession,
    User,
    UserProfile,
)
from app.schemas import HistoryShareCreateRequest, LiveShareCreateRequest
from app.security import generate_secure_token, get_current_user, get_optional_user, record_audit_log
from app.services.notifications import create_notification_if_enabled

router = APIRouter(prefix="/api/sharing", tags=["Journey & Location Sharing"])


def _aware(dt: datetime) -> datetime:
    return dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc)


def _filter_user_journeys(
    db: Session,
    user_id: str,
    filter_type: str,
    selected_ids: List[str],
) -> List[Journey]:
    now = datetime.now(timezone.utc)
    q = db.query(Journey).filter(Journey.user_id == user_id)

    if filter_type == "today":
        start = now.replace(hour=0, minute=0, second=0, microsecond=0)
        q = q.filter(Journey.started_at >= start)
    elif filter_type == "week":
        start = (now - timedelta(days=6)).replace(hour=0, minute=0, second=0, microsecond=0)
        q = q.filter(Journey.started_at >= start)
    elif filter_type == "month":
        start = now.replace(day=1, hour=0, minute=0, second=0, microsecond=0)
        q = q.filter(Journey.started_at >= start)
    elif filter_type == "selected":
        if not selected_ids:
            return []
        q = q.filter(Journey.id.in_(selected_ids))
    return q.order_by(Journey.started_at.desc()).all()


@router.post("/live", status_code=status.HTTP_201_CREATED)
def create_live_share(
    payload: LiveShareCreateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    recipient_user = None
    if payload.recipient_email:
        recipient_user = db.query(User).filter(User.email == payload.recipient_email.lower()).first()
        if not recipient_user:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"No registered GeoTrack user found with email {payload.recipient_email}.",
            )
        if recipient_user.id == user.id:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot share live location with yourself.")

    expires_at = datetime.now(timezone.utc) + timedelta(minutes=payload.expires_in_minutes)
    perm = SharingPermission(
        owner_id=user.id,
        recipient_user_id=recipient_user.id if recipient_user else None,
        recipient_email=payload.recipient_email.lower() if payload.recipient_email else None,
        scope="live_location",
        is_active=True,
        expires_at=expires_at,
    )
    db.add(perm)
    db.flush()

    share_token = None
    if payload.create_share_link:
        share_token = generate_secure_token(24)
        sess = SharingSession(
            permission_id=perm.id,
            owner_id=user.id,
            share_token=share_token,
            label=payload.label or "Live Location Share",
            require_auth=payload.require_auth or (recipient_user is not None),
            is_active=True,
            expires_at=expires_at,
        )
        db.add(sess)

    create_notification_if_enabled(
        db,
        user.id,
        "sharing",
        "Live Location Sharing Activated",
        f"Live location sharing enabled until {expires_at.strftime('%Y-%m-%d %H:%M UTC')}.",
        {"permission_id": perm.id},
    )
    if recipient_user:
        create_notification_if_enabled(
            db,
            recipient_user.id,
            "sharing",
            "Live Location Shared With You",
            f"{user.full_name} shared their live location with you.",
            {"permission_id": perm.id, "owner_id": user.id},
        )

    record_audit_log(
        db,
        user.id,
        "live_share_created",
        "sharing_permission",
        perm.id,
        {"recipient_email": perm.recipient_email, "expires_at": expires_at.isoformat()},
        request,
    )
    db.commit()

    return {
        "permission_id": perm.id,
        "scope": perm.scope,
        "recipient_email": perm.recipient_email,
        "share_token": share_token,
        "expires_at": expires_at,
        "is_active": True,
    }


@router.post("/history/preview")
def preview_history_share(
    payload: HistoryShareCreateRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    journeys = _filter_user_journeys(db, user.id, payload.filter_type, payload.selected_journey_ids)
    return {
        "filter_type": payload.filter_type,
        "count": len(journeys),
        "journeys": [
            {
                "id": j.id,
                "title": j.title,
                "origin_name": j.origin_name,
                "destination_name": j.destination_name,
                "distance_km": round(j.distance_km, 2),
                "duration_seconds": j.duration_seconds,
                "started_at": j.started_at,
                "status": j.status,
            }
            for j in journeys
        ],
    }


@router.post("/history", status_code=status.HTTP_201_CREATED)
def create_history_share(
    payload: HistoryShareCreateRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not payload.confirmed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Explicit confirmation is required before sharing journey history.",
        )

    recipient_user = db.query(User).filter(User.email == payload.recipient_email.lower()).first()
    if not recipient_user:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Recipient {payload.recipient_email} is not registered on GeoTrack AI.",
        )
    if recipient_user.id == user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Cannot share journeys with yourself.")

    journeys = _filter_user_journeys(db, user.id, payload.filter_type, payload.selected_journey_ids)
    if not journeys:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="No journeys matched the selected filter.")

    expires_at = datetime.now(timezone.utc) + timedelta(hours=payload.expires_in_hours)
    perm = SharingPermission(
        owner_id=user.id,
        recipient_user_id=recipient_user.id,
        recipient_email=recipient_user.email,
        scope="journey_history",
        history_filter_type=payload.filter_type,
        is_active=True,
        expires_at=expires_at,
    )
    db.add(perm)
    db.flush()

    for j in journeys:
        db.add(SharedJourneyRecord(permission_id=perm.id, journey_id=j.id))

    share_token = generate_secure_token(24)
    db.add(
        SharingSession(
            permission_id=perm.id,
            owner_id=user.id,
            share_token=share_token,
            label=f"Journey History ({payload.filter_type})",
            require_auth=True,
            is_active=True,
            expires_at=expires_at,
        )
    )

    create_notification_if_enabled(
        db,
        user.id,
        "sharing",
        "Journey History Shared",
        f"Shared {len(journeys)} journey(s) ({payload.filter_type}) with {recipient_user.email}.",
        {"permission_id": perm.id, "count": len(journeys)},
    )
    create_notification_if_enabled(
        db,
        recipient_user.id,
        "sharing",
        "Journeys Shared With You",
        f"{user.full_name} shared {len(journeys)} journey(s) with you.",
        {"permission_id": perm.id},
    )
    record_audit_log(
        db,
        user.id,
        "history_share_created",
        "sharing_permission",
        perm.id,
        {"recipient": recipient_user.email, "filter": payload.filter_type, "count": len(journeys)},
        request,
    )
    db.commit()

    return {
        "permission_id": perm.id,
        "scope": perm.scope,
        "filter_type": perm.history_filter_type,
        "recipient_email": recipient_user.email,
        "shared_journey_count": len(journeys),
        "share_token": share_token,
        "expires_at": expires_at,
    }


@router.get("/outgoing")
def list_outgoing_shares(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    perms = (
        db.query(SharingPermission)
        .filter(SharingPermission.owner_id == user.id)
        .order_by(SharingPermission.created_at.desc())
        .all()
    )
    out = []
    dirty = False
    for p in perms:
        if p.is_active and p.expires_at and _aware(p.expires_at) < now:
            p.is_active = False
            dirty = True
        token = p.sessions[0].share_token if p.sessions else None
        out.append(
            {
                "id": p.id,
                "scope": p.scope,
                "recipient_email": p.recipient_email,
                "history_filter_type": p.history_filter_type,
                "is_active": p.is_active,
                "expires_at": p.expires_at,
                "revoked_at": p.revoked_at,
                "created_at": p.created_at,
                "share_token": token,
                "shared_journey_count": len(p.shared_journeys),
            }
        )
    if dirty:
        db.commit()
    return out


@router.get("/incoming")
def list_incoming_shares(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    now = datetime.now(timezone.utc)
    perms = (
        db.query(SharingPermission)
        .filter(
            SharingPermission.recipient_user_id == user.id,
            SharingPermission.is_active == True,  # noqa: E712
        )
        .order_by(SharingPermission.created_at.desc())
        .all()
    )
    results = []
    for p in perms:
        if p.expires_at and _aware(p.expires_at) < now:
            p.is_active = False
            continue
        owner = db.query(User).filter(User.id == p.owner_id).first()
        token = p.sessions[0].share_token if p.sessions else None
        item = {
            "permission_id": p.id,
            "owner_name": owner.full_name if owner else "GeoTrack User",
            "owner_email": owner.email if owner else None,
            "scope": p.scope,
            "history_filter_type": p.history_filter_type,
            "expires_at": p.expires_at,
            "share_token": token,
            "shared_journeys": [],
            "live_location": None,
        }
        if p.scope == "live_location" and owner and owner.profile:
            item["live_location"] = {
                "latitude": owner.profile.last_known_lat,
                "longitude": owner.profile.last_known_lng,
                "updated_at": owner.profile.last_known_at,
            }
        elif p.scope == "journey_history":
            j_ids = [r.journey_id for r in p.shared_journeys]
            journeys = db.query(Journey).filter(Journey.id.in_(j_ids)).order_by(Journey.started_at.desc()).all() if j_ids else []
            item["shared_journeys"] = [
                {
                    "id": j.id,
                    "title": j.title,
                    "origin_name": j.origin_name,
                    "destination_name": j.destination_name,
                    "distance_km": round(j.distance_km, 2),
                    "duration_seconds": j.duration_seconds,
                    "avg_speed_kmh": round(j.avg_speed_kmh, 1),
                    "started_at": j.started_at,
                    "status": j.status,
                    "points": [{"latitude": pt.latitude, "longitude": pt.longitude} for pt in j.points],
                }
                for j in journeys
            ]
        results.append(item)
    db.commit()
    return results


@router.post("/{permission_id}/revoke")
def revoke_share(
    permission_id: str,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    perm = (
        db.query(SharingPermission)
        .filter(SharingPermission.id == permission_id, SharingPermission.owner_id == user.id)
        .first()
    )
    if not perm:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Sharing permission not found.")

    now = datetime.now(timezone.utc)
    perm.is_active = False
    perm.revoked_at = now
    for sess in perm.sessions:
        sess.is_active = False

    create_notification_if_enabled(
        db,
        user.id,
        "sharing",
        "Location Sharing Revoked",
        f"Sharing permission ({perm.scope}) has been revoked immediately.",
        {"permission_id": perm.id},
    )
    if perm.recipient_user_id:
        create_notification_if_enabled(
            db,
            perm.recipient_user_id,
            "sharing",
            "Shared Access Revoked",
            f"{user.full_name} revoked sharing access ({perm.scope}).",
            {"permission_id": perm.id},
        )
    record_audit_log(db, user.id, "share_revoked", "sharing_permission", perm.id, {}, request)
    db.commit()
    return {"status": "revoked", "permission_id": perm.id}


@router.get("/token/{share_token}")
def view_by_share_token(
    share_token: str,
    current_user: Optional[User] = Depends(get_optional_user),
    db: Session = Depends(get_db),
):
    sess = db.query(SharingSession).filter(SharingSession.share_token == share_token).first()
    if not sess or not sess.is_active:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Share link is invalid or has been revoked.")

    perm = sess.permission
    now = datetime.now(timezone.utc)
    if not perm or not perm.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Sharing permission has been revoked.")
    if perm.expires_at and _aware(perm.expires_at) < now:
        perm.is_active = False
        sess.is_active = False
        db.commit()
        raise HTTPException(status_code=status.HTTP_410_GONE, detail="This sharing link has expired.")

    if sess.require_auth or perm.recipient_user_id is not None:
        if not current_user:
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Authentication is required to view this private share.",
            )
        if perm.recipient_user_id and current_user.id not in {perm.recipient_user_id, perm.owner_id}:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to access this shared location or journey history.",
            )

    sess.last_accessed_at = now
    db.commit()

    owner = db.query(User).filter(User.id == perm.owner_id).first()
    profile = db.query(UserProfile).filter(UserProfile.user_id == perm.owner_id).first()

    if perm.scope == "live_location":
        active_j = (
            db.query(Journey)
            .filter(Journey.user_id == perm.owner_id, Journey.status.in_(["active", "paused"]))
            .order_by(Journey.started_at.desc())
            .first()
        )
        return {
            "scope": "live_location",
            "owner_name": owner.full_name if owner else "GeoTrack User",
            "expires_at": perm.expires_at,
            "live_location": {
                "latitude": profile.last_known_lat if profile else None,
                "longitude": profile.last_known_lng if profile else None,
                "updated_at": profile.last_known_at if profile else None,
            },
            "active_journey": {
                "id": active_j.id,
                "title": active_j.title,
                "status": active_j.status,
                "distance_km": round(active_j.distance_km, 2),
                "points": [{"latitude": pt.latitude, "longitude": pt.longitude} for pt in active_j.points[-200:]],
            }
            if active_j
            else None,
        }

    # journey_history scope: return ONLY explicitly shared journeys
    j_ids = [r.journey_id for r in perm.shared_journeys]
    journeys = db.query(Journey).filter(Journey.id.in_(j_ids)).order_by(Journey.started_at.desc()).all() if j_ids else []
    return {
        "scope": "journey_history",
        "owner_name": owner.full_name if owner else "GeoTrack User",
        "history_filter_type": perm.history_filter_type,
        "expires_at": perm.expires_at,
        "journeys": [
            {
                "id": j.id,
                "title": j.title,
                "origin_name": j.origin_name,
                "destination_name": j.destination_name,
                "distance_km": round(j.distance_km, 2),
                "duration_seconds": j.duration_seconds,
                "avg_speed_kmh": round(j.avg_speed_kmh, 1),
                "started_at": j.started_at,
                "status": j.status,
                "points": [{"latitude": pt.latitude, "longitude": pt.longitude} for pt in j.points],
            }
            for j in journeys
        ],
    }
