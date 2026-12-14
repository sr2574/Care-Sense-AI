from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class StrictSchema(BaseModel):
    model_config = ConfigDict(extra="forbid")


class LoginRequest(StrictSchema):
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class RegisterPatientRequest(StrictSchema):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=10, max_length=128)
    preferred_locale: Literal["en", "hi", "bn"] = "en"
    hospital_code: str = Field(default="CS-BLR-01", max_length=64)


class UserProfileResponse(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: str
    hospital_id: str
    email: EmailStr
    full_name: str
    preferred_locale: Literal["en", "hi", "bn"]
    is_active: bool
    mfa_enabled: bool
    roles: list[str]
    created_at: datetime


class AuthResponse(BaseModel):
    user: UserProfileResponse


class LocaleUpdateRequest(StrictSchema):
    preferred_locale: Literal["en", "hi", "bn"]


class StaffCreateRequest(StrictSchema):
    email: EmailStr
    full_name: str = Field(min_length=2, max_length=200)
    phone: str | None = Field(default=None, max_length=32)
    password: str = Field(min_length=10, max_length=128)
    role: Literal["admin", "doctor", "receptionist"]
    preferred_locale: Literal["en", "hi", "bn"] = "en"
