from typing import List

from fastapi import APIRouter, Depends, HTTPException, Request, status
from sqlalchemy.orm import Session

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.department import Department
from app.models.user import User
from app.schemas.auth import UserOut
from app.schemas.department import DepartmentCreate, DepartmentOut, DepartmentUpdate
from app.services.audit_service import record_audit_log

router = APIRouter(prefix="/departments", tags=["Departments"])


@router.get("", response_model=List[DepartmentOut])
def list_departments(db: Session = Depends(get_db)):
    return db.query(Department).order_by(Department.id.asc()).all()


@router.get("/officers", response_model=List[UserOut])
def list_officers(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("officer", "admin")),
):
    return (
        db.query(User)
        .filter(User.role == "officer", User.is_active.is_(True))
        .order_by(User.full_name.asc())
        .all()
    )


@router.post("", response_model=DepartmentOut, status_code=status.HTTP_201_CREATED)
def create_department(
    payload: DepartmentCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    code = payload.code.strip().upper()
    existing = (
        db.query(Department)
        .filter((Department.code == code) | (Department.name == payload.name.strip()))
        .first()
    )
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Department with this name or code already exists.",
        )

    dept = Department(
        name=payload.name.strip(),
        code=code,
        description=payload.description,
        contact_email=payload.contact_email,
        contact_phone=payload.contact_phone,
        head_name=payload.head_name,
        sla_hours=payload.sla_hours,
        is_active=True,
    )
    db.add(dept)
    db.flush()
    record_audit_log(
        db,
        action="DEPARTMENT_CREATED",
        target_type="department",
        target_id=code,
        details=f"Created department {dept.name} (SLA {dept.sla_hours}h)",
        actor=current_user,
        request=request,
    )
    db.commit()
    db.refresh(dept)
    return dept


@router.patch("/{dept_id}", response_model=DepartmentOut)
def update_department(
    dept_id: int,
    payload: DepartmentUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    dept = db.query(Department).filter(Department.id == dept_id).first()
    if not dept:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Department not found.")

    if payload.name is not None:
        dept.name = payload.name.strip()
    if payload.description is not None:
        dept.description = payload.description
    if payload.contact_email is not None:
        dept.contact_email = payload.contact_email
    if payload.contact_phone is not None:
        dept.contact_phone = payload.contact_phone
    if payload.head_name is not None:
        dept.head_name = payload.head_name
    if payload.sla_hours is not None:
        dept.sla_hours = payload.sla_hours
    if payload.is_active is not None:
        dept.is_active = payload.is_active

    record_audit_log(
        db,
        action="DEPARTMENT_UPDATED",
        target_type="department",
        target_id=dept.code,
        details=f"Updated {dept.name} (SLA {dept.sla_hours}h, active={dept.is_active})",
        actor=current_user,
        request=request,
    )
    db.commit()
    db.refresh(dept)
    return dept
