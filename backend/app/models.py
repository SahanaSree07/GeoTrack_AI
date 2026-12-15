import uuid
from datetime import datetime, timezone
from sqlalchemy import (
    Boolean,
    Column,
    DateTime,
    Float,
    ForeignKey,
    Integer,
    JSON,
    String,
    Text,
    Index,
)
from sqlalchemy.orm import relationship
from app.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def new_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id = Column(String(36), primary_key=True, default=new_uuid)
    email = Column(String(255), unique=True, index=True, nullable=False)
    username = Column(String(80), unique=True, index=True, nullable=False)
    full_name = Column(String(120), nullable=False)
    hashed_password = Column(String(255), nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
    updated_at = Column(DateTime(timezone=True), default=utcnow, onupdate=utcnow, nullable=False)

    profile = relationship("UserProfile", back_populates="user", uselist=False, cascade="all, delete-orphan")
    journeys = relationship("Journey", back_populates="user", cascade="all, delete-orphan")
    saved_places = relationship("SavedPlace", back_populates="user", cascade="all, delete-orphan")
    notifications = relationship("Notification", back_populates="user", cascade="all, delete-orphan")
    notification_pref = relationship("NotificationPreference", back_populates="user", uselist=False, cascade="all, delete-orphan")


class UserProfile(Base):
    __tablename__ = "user_profiles"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    phone = Column(String(32), nullable=True)
    home_city = Column(String(120), nullable=True)
    preferred_transport = Column(String(40), default="driving", nullable=False)
    distance_unit = Column(String(10), default="km", nullable=False)
    location_retention_days = Column(Integer, default=90, nullable=False)
    allow_ai_analysis = Column(Boolean, default=True, nullable=False)
    allow_external_agents = Column(Boolean, default=False, nullable=False)
    last_known_lat = Column(Float, nullable=True)
    last_known_lng = Column(Float, nullable=True)
    last_known_at = Column(DateTime(timezone=True), nullable=True)

    user = relationship("User", back_populates="profile")


class PasswordResetToken(Base):
    __tablename__ = "password_reset_tokens"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    token = Column(String(128), unique=True, index=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=False)
    used = Column(Boolean, default=False, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Journey(Base):
    __tablename__ = "journeys"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title = Column(String(160), nullable=False)
    origin_name = Column(String(200), nullable=True)
    origin_lat = Column(Float, nullable=True)
    origin_lng = Column(Float, nullable=True)
    destination_name = Column(String(200), nullable=True)
    destination_lat = Column(Float, nullable=True)
    destination_lng = Column(Float, nullable=True)
    status = Column(String(32), default="active", index=True, nullable=False)  # active, paused, completed
    transport_mode = Column(String(32), default="driving", nullable=False)
    distance_km = Column(Float, default=0.0, nullable=False)
    duration_seconds = Column(Integer, default=0, nullable=False)
    avg_speed_kmh = Column(Float, default=0.0, nullable=False)
    max_speed_kmh = Column(Float, default=0.0, nullable=False)
    started_at = Column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)
    paused_at = Column(DateTime(timezone=True), nullable=True)
    accumulated_pause_seconds = Column(Integer, default=0, nullable=False)
    ended_at = Column(DateTime(timezone=True), nullable=True)
    notes = Column(Text, nullable=True)
    route_summary = Column(JSON, nullable=True)

    user = relationship("User", back_populates="journeys")
    points = relationship("JourneyLocationPoint", back_populates="journey", cascade="all, delete-orphan", order_by="JourneyLocationPoint.recorded_at")


class JourneyLocationPoint(Base):
    __tablename__ = "journey_location_points"

    id = Column(String(36), primary_key=True, default=new_uuid)
    journey_id = Column(String(36), ForeignKey("journeys.id", ondelete="CASCADE"), index=True, nullable=False)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    accuracy_m = Column(Float, nullable=True)
    speed_kmh = Column(Float, nullable=True)
    heading = Column(Float, nullable=True)
    altitude_m = Column(Float, nullable=True)
    recorded_at = Column(DateTime(timezone=True), default=utcnow, index=True, nullable=False)

    journey = relationship("Journey", back_populates="points")


Index("ix_journey_points_journey_time", JourneyLocationPoint.journey_id, JourneyLocationPoint.recorded_at)


class SavedPlace(Base):
    __tablename__ = "saved_places"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    name = Column(String(120), nullable=False)
    category = Column(String(60), default="custom", nullable=False)  # home, college, work, favorite, custom
    address = Column(String(255), nullable=True)
    latitude = Column(Float, nullable=False)
    longitude = Column(Float, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="saved_places")


class SharingPermission(Base):
    __tablename__ = "sharing_permissions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    recipient_user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=True)
    recipient_email = Column(String(255), nullable=True)
    scope = Column(String(40), nullable=False)  # live_location, journey_history
    history_filter_type = Column(String(40), nullable=True)  # today, week, month, selected
    is_active = Column(Boolean, default=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    revoked_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    sessions = relationship("SharingSession", back_populates="permission", cascade="all, delete-orphan")
    shared_journeys = relationship("SharedJourneyRecord", back_populates="permission", cascade="all, delete-orphan")


class SharingSession(Base):
    __tablename__ = "sharing_sessions"

    id = Column(String(36), primary_key=True, default=new_uuid)
    permission_id = Column(String(36), ForeignKey("sharing_permissions.id", ondelete="CASCADE"), nullable=False)
    owner_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), nullable=False)
    share_token = Column(String(128), unique=True, index=True, nullable=False)
    label = Column(String(120), nullable=True)
    require_auth = Column(Boolean, default=False, nullable=False)
    is_active = Column(Boolean, default=True, nullable=False)
    expires_at = Column(DateTime(timezone=True), nullable=True)
    last_accessed_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    permission = relationship("SharingPermission", back_populates="sessions")


class SharedJourneyRecord(Base):
    __tablename__ = "shared_journey_records"

    id = Column(String(36), primary_key=True, default=new_uuid)
    permission_id = Column(String(36), ForeignKey("sharing_permissions.id", ondelete="CASCADE"), index=True, nullable=False)
    journey_id = Column(String(36), ForeignKey("journeys.id", ondelete="CASCADE"), index=True, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    permission = relationship("SharingPermission", back_populates="shared_journeys")


class AgentRegistry(Base):
    __tablename__ = "agent_registry"

    id = Column(String(36), primary_key=True, default=new_uuid)
    name = Column(String(120), unique=True, nullable=False)
    agent_type = Column(String(40), nullable=False)  # internal, external_peer, dev_test_peer
    endpoint_url = Column(String(500), nullable=True)
    manifest_url = Column(String(500), nullable=True)
    network_name = Column(String(120), nullable=True)
    front_man = Column(String(120), nullable=True)
    description = Column(Text, nullable=True)
    capabilities = Column(JSON, default=list, nullable=False)
    status = Column(String(32), default="online", nullable=False)
    is_approved = Column(Boolean, default=False, nullable=False)
    owner_user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    last_verified_at = Column(DateTime(timezone=True), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AgentTask(Base):
    __tablename__ = "agent_tasks"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    agent_name = Column(String(120), nullable=False)
    intent = Column(String(120), nullable=False)
    input_payload = Column(JSON, nullable=True)
    output_payload = Column(JSON, nullable=True)
    status = Column(String(32), default="completed", nullable=False)
    duration_ms = Column(Integer, default=0, nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class AgentCommunicationLog(Base):
    __tablename__ = "agent_communication_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    source_agent = Column(String(120), nullable=False)
    target_agent = Column(String(120), nullable=False)
    target_origin = Column(String(300), nullable=True)
    protocol = Column(String(60), default="internal-coordinator", nullable=False)
    action = Column(String(120), nullable=False)
    request_summary = Column(Text, nullable=True)
    response_summary = Column(Text, nullable=True)
    consent_granted = Column(Boolean, default=True, nullable=False)
    private_context_shared = Column(Boolean, default=False, nullable=False)
    status = Column(String(32), default="success", nullable=False)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)


class Notification(Base):
    __tablename__ = "notifications"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    category = Column(String(60), nullable=False)  # journey, sharing, agent, delay, system
    title = Column(String(160), nullable=False)
    message = Column(Text, nullable=False)
    is_read = Column(Boolean, default=False, nullable=False)
    metadata_json = Column(JSON, nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)

    user = relationship("User", back_populates="notifications")


class NotificationPreference(Base):
    __tablename__ = "notification_preferences"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), unique=True, nullable=False)
    journey_events = Column(Boolean, default=True, nullable=False)
    sharing_events = Column(Boolean, default=True, nullable=False)
    travel_delays = Column(Boolean, default=True, nullable=False)
    agent_updates = Column(Boolean, default=True, nullable=False)
    browser_push_enabled = Column(Boolean, default=False, nullable=False)

    user = relationship("User", back_populates="notification_pref")


class AuditLog(Base):
    __tablename__ = "audit_logs"

    id = Column(String(36), primary_key=True, default=new_uuid)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="SET NULL"), index=True, nullable=True)
    action = Column(String(120), nullable=False)
    resource_type = Column(String(80), nullable=False)
    resource_id = Column(String(120), nullable=True)
    details = Column(JSON, nullable=True)
    ip_address = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), default=utcnow, nullable=False)
