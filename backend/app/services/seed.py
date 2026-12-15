"""
Optional demo seed utility (only invoked manually or for an explicit demo account).
Never silently replaces live user data.
"""
from datetime import datetime, timedelta, timezone
from sqlalchemy.orm import Session
from app.database import Base, SessionLocal, engine
from app.models import (
    Journey,
    JourneyLocationPoint,
    Notification,
    NotificationPreference,
    SavedPlace,
    User,
    UserProfile,
)
from app.security import get_password_hash


def seed_demo_data(db: Session) -> User:
    demo_email = "demo@geotrack.ai"
    existing = db.query(User).filter(User.email == demo_email).first()
    if existing:
        return existing

    user = User(
        email=demo_email,
        username="demo_traveler",
        full_name="Aarav Sharma (Demo)",
        hashed_password=get_password_hash("GeoTrackDemo123!"),
    )
    db.add(user)
    db.flush()

    db.add(
        UserProfile(
            user_id=user.id,
            home_city="Chennai",
            preferred_transport="driving",
            distance_unit="km",
            allow_ai_analysis=True,
            allow_external_agents=True,
            last_known_lat=13.0827,
            last_known_lng=80.2707,
            last_known_at=datetime.now(timezone.utc),
        )
    )
    db.add(NotificationPreference(user_id=user.id))

    places = [
        SavedPlace(user_id=user.id, name="Home (Adyar)", category="home", address="Adyar, Chennai", latitude=13.0012, longitude=80.2565),
        SavedPlace(user_id=user.id, name="College Campus (Guindy)", category="college", address="Sardar Patel Rd, Guindy, Chennai", latitude=13.0108, longitude=80.2354),
        SavedPlace(user_id=user.id, name="Chennai Central Station", category="favorite", address="Park Town, Chennai", latitude=13.0827, longitude=80.2707),
    ]
    db.add_all(places)

    now = datetime.now(timezone.utc)
    sample_runs = [
        ("Morning Commute: Home to College", "Home (Adyar)", 13.0012, 80.2565, "College Campus (Guindy)", 13.0108, 80.2354, 4.8, 18 * 60, "driving", 12),
        ("Evening Return: College to Home", "College Campus (Guindy)", 13.0108, 80.2354, "Home (Adyar)", 13.0012, 80.2565, 5.1, 21 * 60, "driving", 10),
        ("Morning Commute: Home to College", "Home (Adyar)", 13.0012, 80.2565, "College Campus (Guindy)", 13.0108, 80.2354, 4.9, 19 * 60, "driving", 7),
        ("Weekend Trip: Chennai Central", "Home (Adyar)", 13.0012, 80.2565, "Chennai Central Station", 13.0827, 80.2707, 11.4, 32 * 60, "transit", 5),
        ("Morning Commute: Home to College", "Home (Adyar)", 13.0012, 80.2565, "College Campus (Guindy)", 13.0108, 80.2354, 4.7, 17 * 60, "cycling", 3),
        ("Campus to Library Errand", "College Campus (Guindy)", 13.0108, 80.2354, "Anna Centenary Library", 13.0185, 80.2421, 2.3, 11 * 60, "walking", 1),
    ]

    for title, oname, olat, olng, dname, dlat, dlng, dist, dur, mode, days_ago in sample_runs:
        st = (now - timedelta(days=days_ago)).replace(hour=8, minute=30, second=0, microsecond=0)
        en = st + timedelta(seconds=dur)
        avg_spd = round((dist / dur) * 3600.0, 2)
        j = Journey(
            user_id=user.id,
            title=title,
            origin_name=oname,
            origin_lat=olat,
            origin_lng=olng,
            destination_name=dname,
            destination_lat=dlat,
            destination_lng=dlng,
            status="completed",
            transport_mode=mode,
            distance_km=dist,
            duration_seconds=dur,
            avg_speed_kmh=avg_spd,
            max_speed_kmh=round(avg_spd * 1.35, 2),
            started_at=st,
            ended_at=en,
        )
        db.add(j)
        db.flush()
        mid_lat = (olat + dlat) / 2.0
        mid_lng = (olng + dlng) / 2.0
        db.add_all([
            JourneyLocationPoint(journey_id=j.id, latitude=olat, longitude=olng, speed_kmh=0.0, recorded_at=st),
            JourneyLocationPoint(journey_id=j.id, latitude=mid_lat, longitude=mid_lng, speed_kmh=avg_spd, recorded_at=st + timedelta(seconds=dur // 2)),
            JourneyLocationPoint(journey_id=j.id, latitude=dlat, longitude=dlng, speed_kmh=0.0, recorded_at=en),
        ])

    # Also create a second sample user so sharing workflows can be tested out-of-the-box in demo mode
    family_email = "family@geotrack.ai"
    if not db.query(User).filter(User.email == family_email).first():
        fam = User(
            email=family_email,
            username="family_viewer",
            full_name="Priya Sharma (Family Demo)",
            hashed_password=get_password_hash("GeoTrackDemo123!"),
        )
        db.add(fam)
        db.flush()
        db.add(UserProfile(user_id=fam.id, home_city="Chennai"))
        db.add(NotificationPreference(user_id=fam.id))

    db.add(
        Notification(
            user_id=user.id,
            category="system",
            title="Demo Workspace Ready",
            message="Sample Chennai commute history loaded for demonstration. Live GPS uses your real browser geolocation.",
        )
    )
    db.commit()
    return user


if __name__ == "__main__":
    Base.metadata.create_all(bind=engine)
    session = SessionLocal()
    try:
        u = seed_demo_data(session)
        print(f"Seeded demo user: {u.email}")
    finally:
        session.close()
