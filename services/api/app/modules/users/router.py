from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import desc, select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.dependencies import get_current_user, require_roles, write_audit_log
from app.core.security import hash_password
from app.models.foundation import AuditLog, Role, User
from app.modules.auth.schemas import LocaleUpdateRequest, StaffCreateRequest, UserProfileResponse
from app.modules.auth.service import to_user_profile

router = APIRouter(tags=["Users & Governance"])


@router.patch("/users/me/locale", response_model=UserProfileResponse)
async def update_my_locale(
    payload: LocaleUpdateRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    user.preferred_locale = payload.preferred_locale
    await db.commit()
    await db.refresh(user)
    return to_user_profile(user)


@router.get("/users", response_model=list[UserProfileResponse])
async def list_hospital_users(
    admin_user: User = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[UserProfileResponse]:
    stmt = select(User).where(User.hospital_id == admin_user.hospital_id).order_by(desc(User.created_at)).limit(limit)
    users = (await db.execute(stmt)).scalars().all()
    return [to_user_profile(u) for u in users]


@router.post(
    "/users/staff",
    response_model=UserProfileResponse,
    status_code=status.HTTP_201_CREATED,
)
async def create_staff_account(
    payload: StaffCreateRequest,
    request: Request,
    admin_user: User = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
) -> UserProfileResponse:
    existing_stmt = select(User).where(User.email == payload.email.lower())
    existing = (await db.execute(existing_stmt)).scalar_one_or_none()
    if existing is not None:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail={"code": "EMAIL_EXISTS", "message": "Email already registered."},
        )

    role_stmt = select(Role).where(Role.name == payload.role)
    role_obj = (await db.execute(role_stmt)).scalar_one_or_none()
    if role_obj is None:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail={"code": "ROLE_MISSING", "message": "Target role not initialized."},
        )

    staff = User(
        hospital_id=admin_user.hospital_id,
        email=payload.email.lower(),
        full_name=payload.full_name.strip(),
        phone=payload.phone,
        password_hash=hash_password(payload.password),
        preferred_locale=payload.preferred_locale,
        roles=[role_obj],
    )
    db.add(staff)
    await db.flush()

    await write_audit_log(
        db,
        hospital_id=admin_user.hospital_id,
        actor_user_id=admin_user.id,
        actor_role="admin",
        action="users.staff_created",
        resource_type="user",
        resource_id=staff.id,
        ip_address=request.client.host if request.client else "unknown",
        details={"assigned_role": payload.role},
    )
    await db.commit()
    await db.refresh(staff)
    return to_user_profile(staff)


@router.get("/audit/logs")
async def list_audit_logs(
    admin_user: User = Depends(require_roles("admin")),
    db: AsyncSession = Depends(get_db),
    limit: int = Query(default=50, ge=1, le=200),
) -> list[dict[str, object]]:
    stmt = (
        select(AuditLog)
        .where(AuditLog.hospital_id == admin_user.hospital_id)
        .order_by(desc(AuditLog.created_at))
        .limit(limit)
    )
    rows = (await db.execute(stmt)).scalars().all()
    return [
        {
            "id": row.id,
            "trace_id": row.trace_id,
            "actor_user_id": row.actor_user_id,
            "actor_role": row.actor_role,
            "action": row.action,
            "resource_type": row.resource_type,
            "resource_id": row.resource_id,
            "created_at": row.created_at.isoformat(),
        }
        for row in rows
    ]
