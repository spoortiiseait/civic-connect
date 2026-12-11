from datetime import datetime
from typing import Literal, Optional
from pydantic import BaseModel, EmailStr, Field


class UserRegister(BaseModel):
    full_name: str = Field(..., min_length=2, max_length=120)
    email: EmailStr
    phone: Optional[str] = Field(default=None, max_length=25)
    password: str = Field(..., min_length=6, max_length=100)
    preferred_language: Literal["en", "kn", "hi"] = "en"


class UserLogin(BaseModel):
    email: EmailStr
    password: str = Field(..., min_length=1)


class ChangePasswordRequest(BaseModel):
    current_password: str = Field(..., min_length=1)
    new_password: str = Field(..., min_length=6, max_length=100)


class UserProfileUpdate(BaseModel):
    full_name: Optional[str] = Field(default=None, min_length=2, max_length=120)
    phone: Optional[str] = Field(default=None, max_length=25)
    preferred_language: Optional[Literal["en", "kn", "hi"]] = None


class AdminUserUpdate(BaseModel):
    role: Optional[Literal["citizen", "officer", "admin"]] = None
    department_id: Optional[int] = None
    is_active: Optional[bool] = None


class DepartmentMini(BaseModel):
    id: int
    name: str
    code: str

    model_config = {"from_attributes": True}


class UserOut(BaseModel):
    id: int
    full_name: str
    email: str
    phone: Optional[str] = None
    role: str
    department_id: Optional[int] = None
    department: Optional[DepartmentMini] = None
    preferred_language: str
    is_active: bool
    created_at: datetime

    model_config = {"from_attributes": True}


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: UserOut
