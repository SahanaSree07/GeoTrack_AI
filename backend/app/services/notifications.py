from typing import Any, Dict, Optional
from sqlalchemy.orm import Session
from app.models import Notification, NotificationPreference


def get_or_create_notification_prefs(db: Session, user_id: str) -> NotificationPreference:
    pref = db.query(NotificationPreference).filter(NotificationPreference.user_id == user_id).first()
    if not pref:
        pref = NotificationPreference(user_id=user_id)
        db.add(pref)
        db.flush()
    return pref


def create_notification_if_enabled(
    db: Session,
    user_id: str,
    category: str,
    title: str,
    message: str,
    metadata_json: Optional[Dict[str, Any]] = None,
) -> Optional[Notification]:
    """Respect user notification preferences before creating an alert."""
    pref = get_or_create_notification_prefs(db, user_id)
    allowed_map = {
        "journey": pref.journey_events,
        "sharing": pref.sharing_events,
        "delay": pref.travel_delays,
        "agent": pref.agent_updates,
        "system": True,
    }
    if not allowed_map.get(category, True):
        return None

    notif = Notification(
        user_id=user_id,
        category=category,
        title=title,
        message=message,
        metadata_json=metadata_json or {},
    )
    db.add(notif)
    return notif
