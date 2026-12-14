from collections.abc import Callable
from datetime import UTC, datetime
from typing import Any

from fastapi import Depends, HTTPException, Request, status
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.database import get_db
from app.core.logging import trace_id_ctx
from app.models.foundation import AuditLog, Role, User


def ensure_utc(dt: datetime) -> datetime:
    if dt.tzinfo is None:
        return dt.replace(tzinfo=UTC)
    return dt.astimezone(UTC)


async def get_current_user(
    request: Request,
    db: AsyncSession = Depends(get_db),
) -> User:
    """
    Login-free demonstration workspace resolver.

    Resolves the active workspace actor from `X-CareSense-Role` (or `?role=`)
    without requiring a login screen, while preserving backend RBAC and
    resource-level authorization checks across all roles.
    """
    requested_email = request.headers.get("X-CareSense-User-Email")
    if requested_email:
        user = (await db.execute(select(User).where(User.email == requested_email.lower()))).scalar_one_or_none()
        if user is None or not user.is_active:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail={"code": "WORKSPACE_USER_NOT_FOUND", "message": "Workspace user not found."},
            )
        return user

    requested_role = (
        request.headers.get("X-CareSense-Role") or request.query_params.get("workspace_role") or "patient"
    ).lower()

    stmt = (
        select(User)
        .join(User.roles)
        .where(Role.name == requested_role, User.is_active.is_(True))
        .order_by(User.created_at)
    )
    user = (await db.execute(stmt)).scalars().first()
    if user is None:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail={
                "code": "WORKSPACE_ROLE_UNAVAILABLE",
                "message": "Requested workspace role is not configured.",
            },
        )
    return user


def require_roles(*allowed_roles: str) -> Callable[..., Any]:
    allowed = frozenset(allowed_roles)

    async def role_guard(user: User = Depends(get_current_user)) -> User:
        user_roles = {role.name for role in user.roles}
        if not (user_roles & allowed):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail={
                    "code": "FORBIDDEN",
                    "message": "Insufficient permissions for this resource.",
                },
            )
        return user

    return role_guard


async def write_audit_log(
    db: AsyncSession,
    *,
    hospital_id: str,
    actor_user_id: str | None,
    actor_role: str,
    action: str,
    resource_type: str,
    resource_id: str | None = None,
    ip_address: str | None = None,
    details: dict[str, Any] | None = None,
) -> None:
    entry = AuditLog(
        trace_id=trace_id_ctx.get(),
        hospital_id=hospital_id,
        actor_user_id=actor_user_id,
        actor_role=actor_role,
        action=action,
        resource_type=resource_type,
        resource_id=resource_id,
        ip_address=ip_address,
        details=details or {},
    )
    db.add(entry)
