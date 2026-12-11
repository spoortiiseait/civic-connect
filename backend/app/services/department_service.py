from datetime import datetime, timedelta, timezone
from typing import Optional
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.models.complaint import Complaint
from app.models.department import Department
from app.models.user import User

CATEGORY_TO_DEPT_CODE = {
    "Potholes and road damage": "ROAD",
    "Potholes": "ROAD",  # backward-compatible alias
    "Damaged footpaths": "ROAD",
    "Garbage accumulation": "SANI",
    "Sanitation problems": "SANI",
    "Broken streetlights": "ELEC",
    "Water leakage": "WATR",
    "Waterlogging": "DRAI",
    "Drainage problems": "DRAI",
    "Other public infrastructure problems": "MUNI",
    "Other public infrastructure issues": "MUNI",  # backward-compatible alias
}

CATEGORY_TO_DEPT_NAME = {
    "Potholes and road damage": "Road Department",
    "Potholes": "Road Department",
    "Damaged footpaths": "Road Department",
    "Garbage accumulation": "Sanitation Department",
    "Sanitation problems": "Sanitation Department",
    "Broken streetlights": "Electrical Department",
    "Water leakage": "Water Supply Department",
    "Waterlogging": "Drainage Department",
    "Drainage problems": "Drainage Department",
    "Other public infrastructure problems": "Municipal General Department",
    "Other public infrastructure issues": "Municipal General Department",
}

DEFAULT_PRIORITY_SLA_HOURS = {
    "Critical": 24,
    "High": 48,
    "Medium": 72,
    "Low": 96,
}


def suggest_department_name(category: str) -> str:
    return CATEGORY_TO_DEPT_NAME.get(category, "Municipal General Department")


def resolve_department_for_category(db: Session, category: str) -> Optional[Department]:
    code = CATEGORY_TO_DEPT_CODE.get(category, "MUNI")
    dept = db.query(Department).filter(Department.code == code, Department.is_active.is_(True)).first()
    if dept:
        return dept
    return db.query(Department).filter(Department.is_active.is_(True)).first()


def find_least_loaded_officer(db: Session, department_id: Optional[int]) -> Optional[User]:
    """
    Assigns an active officer in the department with the fewest unresolved complaints
    (simple workload-aware round-robin/load-balancing).
    """
    if not department_id:
        return None
    officers = (
        db.query(User)
        .filter(
            User.role == "officer",
            User.department_id == department_id,
            User.is_active.is_(True),
        )
        .order_by(User.id.asc())
        .all()
    )
    if not officers:
        return None
    if len(officers) == 1:
        return officers[0]

    counts = dict(
        db.query(Complaint.assigned_officer_id, func.count(Complaint.id))
        .filter(
            Complaint.is_deleted.is_(False),
            Complaint.assigned_officer_id.in_([o.id for o in officers]),
            Complaint.status.notin_(["Resolved", "Rejected"]),
        )
        .group_by(Complaint.assigned_officer_id)
        .all()
    )
    return min(officers, key=lambda o: counts.get(o.id, 0))


def compute_sla_target(department: Optional[Department], priority: str, base_time: Optional[datetime] = None) -> tuple[int, datetime]:
    dept_sla = department.sla_hours if (department and department.sla_hours) else 72
    prio_sla = DEFAULT_PRIORITY_SLA_HOURS.get(priority, 72)
    effective_hours = min(dept_sla, prio_sla) if priority in ("Critical", "High") else dept_sla
    start = base_time or datetime.now(timezone.utc)
    return effective_hours, start + timedelta(hours=effective_hours)
