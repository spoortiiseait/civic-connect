from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.core.security import create_access_token, hash_password, verify_password
from app.models.user import User
from app.schemas.auth import (
    ChangePasswordRequest,
    TokenResponse,
    UserLogin,
    UserOut,
    UserProfileUpdate,
    UserRegister,
)
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post("/register", response_model=TokenResponse, status_code=status.HTTP_201_CREATED)
def register_citizen(
    payload: UserRegister,
    request: Request,
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit(max_requests=15, window_seconds=60, scope="auth_register")),
):
    existing = db.query(User).filter(User.email == payload.email.lower().strip()).first()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="An account with this email already exists.",
        )

    user = User(
        full_name=payload.full_name.strip(),
        email=payload.email.lower().strip(),
        phone=payload.phone.strip() if payload.phone else None,
        password_hash=hash_password(payload.password),
        role="citizen",
        preferred_language=payload.preferred_language,
        is_active=True,
    )
    db.add(user)
    db.flush()
    record_audit_log(
        db,
        action="USER_REGISTERED",
        target_type="user",
        target_id=str(user.id),
        details=f"Registered citizen account ({user.email})",
        actor=user,
        request=request,
    )
    db.commit()
    db.refresh(user)

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse)
def login(
    payload: UserLogin,
    request: Request,
    db: Session = Depends(get_db),
    _: None = Depends(rate_limit(max_requests=25, window_seconds=60, scope="auth_login")),
):
    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.email == payload.email.lower().strip())
        .first()
    )
    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid email or password.",
        )
    if not user.is_active:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account is currently deactivated. Contact Super Admin.",
        )

    record_audit_log(
        db,
        action="USER_LOGIN",
        target_type="user",
        target_id=str(user.id),
        details=f"User logged in ({user.role})",
        actor=user,
        request=request,
    )
    db.commit()

    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/refresh", response_model=TokenResponse)
def refresh_session(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.id == current_user.id)
        .first()
    )
    token = create_access_token({"sub": str(user.id), "role": user.role})
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/change-password")
def change_password(
    payload: ChangePasswordRequest,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if payload.current_password == payload.new_password:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="New password must be different from your current password.",
        )
    current_user.password_hash = hash_password(payload.new_password)
    record_audit_log(
        db,
        action="PASSWORD_CHANGED",
        target_type="user",
        target_id=str(current_user.id),
        details="User updated password",
        actor=current_user,
        request=request,
    )
    db.commit()
    return {"status": "ok", "message": "Password changed successfully."}


@router.get("/me", response_model=UserOut)
def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.id == current_user.id)
        .first()
    )
    return UserOut.model_validate(user)


@router.put("/profile", response_model=UserOut)
def update_profile(
    payload: UserProfileUpdate,
    request: Request,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    if payload.full_name is not None:
        current_user.full_name = payload.full_name.strip()
    if payload.phone is not None:
        current_user.phone = payload.phone.strip() or None
    if payload.preferred_language is not None:
        current_user.preferred_language = payload.preferred_language

    record_audit_log(
        db,
        action="PROFILE_UPDATED",
        target_type="user",
        target_id=str(current_user.id),
        details="Updated user profile/language preferences",
        actor=current_user,
        request=request,
    )
    db.commit()
    db.refresh(current_user)
    user = (
        db.query(User)
        .options(joinedload(User.department))
        .filter(User.id == current_user.id)
        .first()
    )
    return UserOut.model_validate(user)
