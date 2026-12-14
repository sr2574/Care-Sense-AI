from datetime import UTC, datetime, timedelta

from fastapi import HTTPException, Request, Response, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import Settings
from app.core.dependencies import ensure_utc, write_audit_log
from app.core.security import (
    auth_rate_limiter,
    clear_session_cookie,
    generate_session_token,
    hash_password,
    hash_session_token,
    session_expiry,
    set_session_cookie,
    verify_password,
)
from app.models.foundation import Hospital, Role, Session, User
from app.modules.auth.schemas import LoginRequest, RegisterPatientRequest, UserProfileResponse


def to_user_profile(user: User) -> UserProfileResponse:
    return UserProfileResponse(
        id=user.id,
        hospital_id=user.hospital_id,
        email=user.email,
        full_name=user.full_name,
        preferred_locale=user.preferred_locale,  # type: ignore[arg-type]
        is_active=user.is_active,
        mfa_enabled=user.mfa_enabled,
        roles=sorted(role.name for role in user.roles),
        created_at=user.created_at,
    )


async def authenticate_user(
    payload: LoginRequest,
    request: Request,
    response: Response,
    db: AsyncSession,
    settings: Settings,
) -> UserProfileResponse:
    client_ip = request.client.host if request.client else "unknown"
    rate_key = f"login:{client_ip}:{payload.email.lower()}"
    if not auth_rate_limiter.check_and_record(
        rate_key,
        settings.login_rate_limit_max,
        settings.login_rate_limit_window_seconds,
    ):
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail={
                "code": "RATE_LIMITED",
                "message": "Too many login attempts. Please wait before retrying.",
            },
        )

    user_stmt = select(User).where(User.email == payload.email.lower())
    user = (await db.execute(user_stmt)).scalar_one_or_none()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."},
        )

    now = datetime.now(UTC)
    if user.locked_until is not None and ensure_utc(user.locked_until) > now:
        raise HTTPException(
            status_code=status.HTTP_423_LOCKED,
            detail={
                "code": "ACCOUNT_LOCKED",
                "message": "Account temporarily locked due to failed attempts.",
            },
        )

    if not user.is_active or not verify_password(payload.password, user.password_hash):
        user.failed_login_attempts += 1
        if user.failed_login_attempts >= settings.login_rate_limit_max:
            user.locked_until = now + timedelta(minutes=settings.account_lockout_minutes)
        await write_audit_log(
            db,
            hospital_id=user.hospital_id,
            actor_user_id=user.id,
            actor_role="anonymous",
            action="auth.login_failed",
            resource_type="user",
            resource_id=user.id,
            ip_address=client_ip,
        )
        await db.commit()
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail={"code": "INVALID_CREDENTIALS", "message": "Invalid email or password."},
        )

    user.failed_login_attempts = 0
    user.locked_until = None

    raw_token = generate_session_token()
    session_obj = Session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token, settings.session_secret_pepper),
        expires_at=session_expiry(settings.session_ttl_hours),
        ip_address=client_ip,
        user_agent=(request.headers.get("user-agent") or "")[:255],
    )
    db.add(session_obj)

    primary_role = user.roles[0].name if user.roles else "unknown"
    await write_audit_log(
        db,
        hospital_id=user.hospital_id,
        actor_user_id=user.id,
        actor_role=primary_role,
        action="auth.login_success",
        resource_type="session",
        resource_id=session_obj.id,
        ip_address=client_ip,
    )
    await db.commit()
    await db.refresh(user)

    set_session_cookie(response, raw_token, settings)
    return to_user_profile(user)


async def register_patient_account(
    payload: RegisterPatientRequest,
    request: Request,
    response: Response,
    db: AsyncSession,
    settings: Settings,
) -> UserProfileResponse:
    existing_stmt = select(User).where(User.email == payload.email.lower())
    existing = (await db.execute(existing_stmt)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={
                "code": "EMAIL_EXISTS",
                "message": "An account with this email already exists.",
            },
        )

    hospital_stmt = select(Hospital).where(Hospital.code == payload.hospital_code)
    hospital = (await db.execute(hospital_stmt)).scalar_one_or_none()
    if hospital is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail={"code": "HOSPITAL_NOT_FOUND", "message": "Hospital code not found."},
        )

    role_stmt = select(Role).where(Role.name == "patient")
    patient_role = (await db.execute(role_stmt)).scalar_one_or_none()
    if patient_role is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"code": "ROLE_MISSING", "message": "Patient role is not initialized."},
        )

    user = User(
        hospital_id=hospital.id,
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        preferred_locale=payload.preferred_locale,
        roles=[patient_role],
    )
    db.add(user)
    await db.flush()

    client_ip = request.client.host if request.client else "unknown"
    raw_token = generate_session_token()
    session_obj = Session(
        user_id=user.id,
        token_hash=hash_session_token(raw_token, settings.session_secret_pepper),
        expires_at=session_expiry(settings.session_ttl_hours),
        ip_address=client_ip,
        user_agent=(request.headers.get("user-agent") or "")[:255],
    )
    db.add(session_obj)

    await write_audit_log(
        db,
        hospital_id=hospital.id,
        actor_user_id=user.id,
        actor_role="patient",
        action="auth.patient_registered",
        resource_type="user",
        resource_id=user.id,
        ip_address=client_ip,
    )
    await db.commit()
    await db.refresh(user)

    set_session_cookie(response, raw_token, settings)
    return to_user_profile(user)


async def logout_session(
    request: Request,
    response: Response,
    db: AsyncSession,
    settings: Settings,
) -> None:
    raw_token = request.cookies.get(settings.session_cookie_name)
    if raw_token:
        digest = hash_session_token(raw_token, settings.session_secret_pepper)
        sess_stmt = select(Session).where(Session.token_hash == digest)
        session_obj = (await db.execute(sess_stmt)).scalar_one_or_none()
        if session_obj is not None and session_obj.revoked_at is None:
            session_obj.revoked_at = datetime.now(UTC)
            user_stmt = select(User).where(User.id == session_obj.user_id)
            user = (await db.execute(user_stmt)).scalar_one_or_none()
            if user is not None:
                await write_audit_log(
                    db,
                    hospital_id=user.hospital_id,
                    actor_user_id=user.id,
                    actor_role=user.roles[0].name if user.roles else "unknown",
                    action="auth.logout",
                    resource_type="session",
                    resource_id=session_obj.id,
                    ip_address=request.client.host if request.client else "unknown",
                )
            await db.commit()
    clear_session_cookie(response, settings)
