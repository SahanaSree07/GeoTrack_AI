from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session
from app.database import get_db
from app.models import Notification, User
from app.schemas import NotificationPreferenceUpdate
from app.security import get_current_user
from app.services.notifications import get_or_create_notification_prefs

router = APIRouter(prefix="/api/notifications", tags=["Notifications"])


@router.get("")
def list_notifications(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    items = (
        db.query(Notification)
        .filter(Notification.user_id == user.id)
        .order_by(Notification.created_at.desc())
        .limit(100)
        .all()
    )
    unread_count = sum(1 for n in items if not n.is_read)
    return {
        "unread_count": unread_count,
        "items": [
            {
                "id": n.id,
                "category": n.category,
                "title": n.title,
                "message": n.message,
                "is_read": n.is_read,
                "metadata": n.metadata_json,
                "created_at": n.created_at,
            }
            for n in items
        ],
    }


@router.post("/{notification_id}/read")
def mark_read(notification_id: str, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    item = db.query(Notification).filter(Notification.id == notification_id, Notification.user_id == user.id).first()
    if not item:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Notification not found.")
    item.is_read = True
    db.commit()
    return {"status": "read"}


@router.post("/read-all")
def mark_all_read(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    db.query(Notification).filter(Notification.user_id == user.id, Notification.is_read == False).update({"is_read": True})  # noqa: E712
    db.commit()
    return {"status": "all_read"}


@router.get("/preferences")
def get_preferences(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    pref = get_or_create_notification_prefs(db, user.id)
    db.commit()
    return {
        "journey_events": pref.journey_events,
        "sharing_events": pref.sharing_events,
        "travel_delays": pref.travel_delays,
        "agent_updates": pref.agent_updates,
        "browser_push_enabled": pref.browser_push_enabled,
    }


@router.put("/preferences")
def update_preferences(
    payload: NotificationPreferenceUpdate,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    pref = get_or_create_notification_prefs(db, user.id)
    for field in ["journey_events", "sharing_events", "travel_delays", "agent_updates", "browser_push_enabled"]:
        val = getattr(payload, field)
        if val is not None:
            setattr(pref, field, val)
    db.commit()
    return {
        "journey_events": pref.journey_events,
        "sharing_events": pref.sharing_events,
        "travel_delays": pref.travel_delays,
        "agent_updates": pref.agent_updates,
        "browser_push_enabled": pref.browser_push_enabled,
    }
