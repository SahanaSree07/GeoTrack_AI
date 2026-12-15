from datetime import datetime, timedelta, timezone
from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy import or_
from sqlalchemy.orm import Session
from app.config import get_settings
from app.database import get_db
from app.models import (
    AuditLog,
    Journey,
    NotificationPreference,
    PasswordResetToken,
    User,
    UserProfile,
)
from app.schemas import (
    PasswordChangeRequest,
    PasswordResetConfirmRequest,
    PasswordResetRequest,
    RefreshTokenRequest,
    TokenResponse,
    UserLoginRequest,
    UserOut,
    UserProfileUpdate,
    UserRegisterRequest,
)
from app.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    generate_secure_token,
    get_current_user,
    get_password_hash,
    hash_token,
    record_audit_log,
    verify_password,
)

router = APIRouter(prefix="/api/auth", tags=["Authentication"])
settings = get_settings()


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register(payload: UserRegisterRequest, request: Request, db: Session = Depends(get_db)):
    existing = db.query(User).filter(
        or_(User.email == payload.email.lower(), User.username == payload.username.lower())
    ).first()
    if existing:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Email or username already registered.")

    user = User(
        email=payload.email.lower(),
        username=payload.username.lower(),
        full_name=payload.full_name.strip(),
        hashed_password=get_password_hash(payload.password),
    )
    db.add(user)
    db.flush()

    profile = UserProfile(user_id=user.id)
    pref = NotificationPreference(user_id=user.id)
    db.add(profile)
    db.add(pref)
    record_audit_log(db, user.id, "user_registered", "user", user.id, {"email": user.email}, request)
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id),
        user=user,
    )


@router.post("/login", response_model=TokenResponse)
def login(payload: UserLoginRequest, request: Request, db: Session = Depends(get_db)):
    ident = payload.email_or_username.strip().lower()
    user = db.query(User).filter(or_(User.email == ident, User.username == ident)).first()
    if not user or not verify_password(payload.password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid credentials.")
    if not user.is_active:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Account is deactivated.")

    record_audit_log(db, user.id, "user_login", "user", user.id, {}, request)
    db.commit()
    db.refresh(user)

    return TokenResponse(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id),
        user=user,
    )


@router.post("/refresh", response_model=TokenResponse)
def refresh_tokens(payload: RefreshTokenRequest, db: Session = Depends(get_db)):
    decoded = decode_token(payload.refresh_token)
    if decoded.get("type") != "refresh":
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="Invalid refresh token.")
    user = db.query(User).filter(User.id == decoded.get("sub"), User.is_active == True).first()  # noqa: E712
    if not user:
        raise HTTPException(status_code=status.HTTP_401_UNAUTHORIZED, detail="User not found.")
    return TokenResponse(
        access_token=create_access_token(user.id),
        refresh_token=create_refresh_token(user.id),
        user=user,
    )


@router.post("/logout")
def logout(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    record_audit_log(db, user.id, "user_logout", "user", user.id, {}, request)
    db.commit()
    return {"status": "logged_out"}


@router.get("/me", response_model=UserOut)
def get_me(user: User = Depends(get_current_user)):
    return user


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: UserProfileUpdate,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    profile = user.profile
    if not profile:
        profile = UserProfile(user_id=user.id)
        db.add(profile)

    for field in [
        "phone",
        "home_city",
        "preferred_transport",
        "distance_unit",
        "location_retention_days",
        "allow_ai_analysis",
        "allow_external_agents",
    ]:
        val = getattr(payload, field)
        if val is not None:
            setattr(profile, field, val)

    record_audit_log(db, user.id, "profile_updated", "user_profile", user.id, {}, request)
    db.commit()
    db.refresh(user)
    return user


@router.post("/change-password")
def change_password(
    payload: PasswordChangeRequest,
    request: Request,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, user.hashed_password):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Current password is incorrect.")
    user.hashed_password = get_password_hash(payload.new_password)
    record_audit_log(db, user.id, "password_changed", "user", user.id, {}, request)
    db.commit()
    return {"status": "password_updated"}


@router.post("/password-reset/request")
def request_password_reset(payload: PasswordResetRequest, request: Request, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == payload.email.lower()).first()
    if not user:
        # Do not leak user existence
        return {"status": "ok", "message": "If an account exists for that email, reset instructions were generated."}

    raw_token = generate_secure_token(24)
    reset_entry = PasswordResetToken(
        user_id=user.id,
        token=hash_token(raw_token),
        expires_at=datetime.now(timezone.utc) + timedelta(minutes=30),
    )
    db.add(reset_entry)
    record_audit_log(db, user.id, "password_reset_requested", "user", user.id, {}, request)
    db.commit()

    resp = {"status": "ok", "message": "Password reset token generated."}
    if settings.ENVIRONMENT == "development":
        resp["dev_reset_token"] = raw_token
    return resp


@router.post("/password-reset/confirm")
def confirm_password_reset(payload: PasswordResetConfirmRequest, request: Request, db: Session = Depends(get_db)):
    hashed = hash_token(payload.token)
    token_row = db.query(PasswordResetToken).filter(
        PasswordResetToken.token == hashed,
        PasswordResetToken.used == False,  # noqa: E712
    ).first()
    if not token_row:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid or already used reset token.")

    exp = token_row.expires_at
    if exp.tzinfo is None:
        exp = exp.replace(tzinfo=timezone.utc)
    if exp < datetime.now(timezone.utc):
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Reset token has expired.")

    user = db.query(User).filter(User.id == token_row.user_id).first()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    user.hashed_password = get_password_hash(payload.new_password)
    token_row.used = True
    record_audit_log(db, user.id, "password_reset_completed", "user", user.id, {}, request)
    db.commit()
    return {"status": "password_reset_successful"}


@router.get("/audit-logs")
def get_my_audit_logs(limit: int = 50, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    logs = (
        db.query(AuditLog)
        .filter(AuditLog.user_id == user.id)
        .order_by(AuditLog.created_at.desc())
        .limit(min(limit, 200))
        .all()
    )
    return [
        {
            "id": l.id,
            "action": l.action,
            "resource_type": l.resource_type,
            "resource_id": l.resource_id,
            "details": l.details,
            "ip_address": l.ip_address,
            "created_at": l.created_at,
        }
        for l in logs
    ]


@router.post("/retention/purge-old-journeys")
def purge_old_journeys(request: Request, user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    days = user.profile.location_retention_days if user.profile else 90
    cutoff = datetime.now(timezone.utc) - timedelta(days=days)
    old_journeys = db.query(Journey).filter(Journey.user_id == user.id, Journey.started_at < cutoff).all()
    count = len(old_journeys)
    for j in old_journeys:
        db.delete(j)
    record_audit_log(db, user.id, "retention_purge", "journey", None, {"deleted_count": count, "days": days}, request)
    db.commit()
    return {"deleted_journeys": count, "retention_days": days}
