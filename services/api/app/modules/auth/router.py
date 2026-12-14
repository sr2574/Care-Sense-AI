from fastapi import APIRouter, Depends

from app.core.dependencies import get_current_user
from app.models.foundation import User
from app.modules.auth.schemas import UserProfileResponse
from app.modules.auth.service import to_user_profile

router = APIRouter(prefix="/auth", tags=["Workspace Identity"])


@router.get("/me", response_model=UserProfileResponse)
async def current_workspace_profile(
    user: User = Depends(get_current_user),
) -> UserProfileResponse:
    return to_user_profile(user)


@router.get("/workspaces")
async def list_available_workspaces() -> list[dict[str, str]]:
    return [
        {"role": "admin", "path": "/admin", "label": "Hospital Administrator"},
        {"role": "doctor", "path": "/doctor", "label": "Doctor Clinical Portal"},
        {"role": "receptionist", "path": "/receptionist", "label": "Receptionist Desk"},
        {"role": "patient", "path": "/patient", "label": "Patient Care Portal"},
    ]
