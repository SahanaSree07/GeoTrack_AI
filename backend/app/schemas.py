from datetime import datetime
from typing import Any, Dict, List, Literal, Optional
from pydantic import BaseModel, EmailStr, Field


# --- Auth & User ---
class UserRegisterRequest(BaseModel):
    email: EmailStr
    username: str = Field(..., min_length=3, max_length=60, pattern=r"^[a-zA-Z0-9_.-]+$")
    full_name: str = Field(..., min_length=2, max_length=120)
    password: str = Field(..., min_length=8, max_length=128)


class UserLoginRequest(BaseModel):
    email_or_username: str
    password: str


class TokenResponse(BaseModel):
    access_token: str
    refresh_token: str
    token_type: str = "bearer"
    user: "UserOut"


class RefreshTokenRequest(BaseModel):
    refresh_token: str


class PasswordResetRequest(BaseModel):
    email: EmailStr


class PasswordResetConfirmRequest(BaseModel):
    token: str
    new_password: str = Field(..., min_length=8, max_length=128)


class PasswordChangeRequest(BaseModel):
    current_password: str
    new_password: str = Field(..., min_length=8, max_length=128)


class UserProfileOut(BaseModel):
    phone: Optional[str] = None
    home_city: Optional[str] = None
    preferred_transport: str = "driving"
    distance_unit: str = "km"
    location_retention_days: int = 90
    allow_ai_analysis: bool = True
    allow_external_agents: bool = False
    last_known_lat: Optional[float] = None
    last_known_lng: Optional[float] = None
    last_known_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(None, min_length=2, max_length=120)
    phone: Optional[str] = Field(None, max_length=32)
    home_city: Optional[str] = Field(None, max_length=120)
    preferred_transport: Optional[Literal["driving", "walking", "cycling", "transit"]] = None
    distance_unit: Optional[Literal["km", "mi"]] = None
    location_retention_days: Optional[int] = Field(None, ge=1, le=3650)
    allow_ai_analysis: Optional[bool] = None
    allow_external_agents: Optional[bool] = None


class UserOut(BaseModel):
    id: str
    email: EmailStr
    username: str
    full_name: str
    is_active: bool
    created_at: datetime
    profile: Optional[UserProfileOut] = None

    class Config:
        from_attributes = True


# --- Journeys & GPS ---
class LocationPointCreate(BaseModel):
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)
    accuracy_m: Optional[float] = Field(None, ge=0)
    speed_kmh: Optional[float] = Field(None, ge=0)
    heading: Optional[float] = Field(None, ge=0, le=360)
    altitude_m: Optional[float] = None
    recorded_at: Optional[datetime] = None


class LocationPointOut(BaseModel):
    id: str
    latitude: float
    longitude: float
    accuracy_m: Optional[float] = None
    speed_kmh: Optional[float] = None
    heading: Optional[float] = None
    altitude_m: Optional[float] = None
    recorded_at: datetime

    class Config:
        from_attributes = True


class JourneyStartRequest(BaseModel):
    title: str = Field(..., min_length=1, max_length=160)
    origin_name: Optional[str] = None
    origin_lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    origin_lng: Optional[float] = Field(None, ge=-180.0, le=180.0)
    destination_name: Optional[str] = None
    destination_lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    destination_lng: Optional[float] = Field(None, ge=-180.0, le=180.0)
    transport_mode: Literal["driving", "walking", "cycling", "transit"] = "driving"
    notes: Optional[str] = None


class JourneyEndRequest(BaseModel):
    destination_name: Optional[str] = None
    destination_lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    destination_lng: Optional[float] = Field(None, ge=-180.0, le=180.0)
    notes: Optional[str] = None


class JourneySummaryOut(BaseModel):
    id: str
    title: str
    origin_name: Optional[str]
    origin_lat: Optional[float]
    origin_lng: Optional[float]
    destination_name: Optional[str]
    destination_lat: Optional[float]
    destination_lng: Optional[float]
    status: str
    transport_mode: str
    distance_km: float
    duration_seconds: int
    avg_speed_kmh: float
    max_speed_kmh: float
    started_at: datetime
    paused_at: Optional[datetime]
    ended_at: Optional[datetime]
    notes: Optional[str]

    class Config:
        from_attributes = True


class JourneyDetailOut(JourneySummaryOut):
    points: List[LocationPointOut] = []
    route_summary: Optional[Dict[str, Any]] = None


# --- Saved Places & Geo Search ---
class SavedPlaceCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    category: Literal["home", "college", "work", "favorite", "custom"] = "custom"
    address: Optional[str] = None
    latitude: float = Field(..., ge=-90.0, le=90.0)
    longitude: float = Field(..., ge=-180.0, le=180.0)


class SavedPlaceOut(SavedPlaceCreate):
    id: str
    created_at: datetime

    class Config:
        from_attributes = True


class RouteRequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lng: float = Field(..., ge=-180.0, le=180.0)
    dest_lat: float = Field(..., ge=-90.0, le=90.0)
    dest_lng: float = Field(..., ge=-180.0, le=180.0)
    mode: Literal["driving", "walking", "cycling", "transit"] = "driving"


# --- Sharing ---
class LiveShareCreateRequest(BaseModel):
    recipient_email: Optional[EmailStr] = None
    label: Optional[str] = Field(None, max_length=120)
    expires_in_minutes: int = Field(default=120, ge=5, le=10080)
    create_share_link: bool = True
    require_auth: bool = False


class HistoryShareCreateRequest(BaseModel):
    recipient_email: EmailStr
    filter_type: Literal["today", "week", "month", "selected"]
    selected_journey_ids: List[str] = []
    expires_in_hours: int = Field(default=72, ge=1, le=720)
    confirmed: bool = False


class SharingPermissionOut(BaseModel):
    id: str
    owner_id: str
    recipient_user_id: Optional[str]
    recipient_email: Optional[str]
    scope: str
    history_filter_type: Optional[str]
    is_active: bool
    expires_at: Optional[datetime]
    revoked_at: Optional[datetime]
    created_at: datetime
    share_token: Optional[str] = None
    shared_journey_count: int = 0

    class Config:
        from_attributes = True


# --- Agents & Assistant ---
class AssistantQueryRequest(BaseModel):
    query: str = Field(..., min_length=1, max_length=2000)
    current_lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    current_lng: Optional[float] = Field(None, ge=-180.0, le=180.0)
    destination_lat: Optional[float] = Field(None, ge=-90.0, le=90.0)
    destination_lng: Optional[float] = Field(None, ge=-180.0, le=180.0)
    destination_name: Optional[str] = None
    confirm_sensitive_action: bool = False
    llm_api_key: Optional[str] = None
    llm_base_url: Optional[str] = None
    llm_model: Optional[str] = None


class ETARequest(BaseModel):
    origin_lat: float = Field(..., ge=-90.0, le=90.0)
    origin_lng: float = Field(..., ge=-180.0, le=180.0)
    dest_lat: float = Field(..., ge=-90.0, le=90.0)
    dest_lng: float = Field(..., ge=-180.0, le=180.0)
    destination_name: Optional[str] = None
    transport_mode: Literal["driving", "walking", "cycling", "transit"] = "driving"


# --- Open Agentic Web ---
class ExternalPeerRegisterRequest(BaseModel):
    name: str = Field(..., min_length=2, max_length=120)
    base_url: str = Field(..., min_length=8, max_length=400)
    network_name: Optional[str] = None
    agent_type: Literal["external_peer", "dev_test_peer"] = "external_peer"


class ExternalPeerInvokeRequest(BaseModel):
    peer_id: str
    query: str = Field(..., min_length=1, max_length=1000)
    consent_granted: bool = False
    share_coarse_location: bool = False
    coarse_lat: Optional[float] = None
    coarse_lng: Optional[float] = None
    allowed_sly_fields: List[str] = []


# --- Notifications ---
class NotificationPreferenceUpdate(BaseModel):
    journey_events: Optional[bool] = None
    sharing_events: Optional[bool] = None
    travel_delays: Optional[bool] = None
    agent_updates: Optional[bool] = None
    browser_push_enabled: Optional[bool] = None
