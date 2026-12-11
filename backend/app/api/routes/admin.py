import csv
import io
from collections import defaultdict
from datetime import datetime, timezone
from typing import Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session, joinedload

from app.api.deps import require_roles
from app.core.database import get_db
from app.models.audit_log import AuditLog
from app.models.complaint import Complaint
from app.models.complaint_escalation import ComplaintEscalation
from app.models.department import Department
from app.models.department_member import DepartmentMember
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.schemas.auth import AdminUserUpdate, UserOut
from app.services.audit_service import record_audit_log
from app.workers.sla_scheduler import run_sla_escalation_check

router = APIRouter(prefix="/admin", tags=["Super Admin"])


def _is_overdue(comp: Complaint) -> bool:
    if comp.status in ("Resolved", "Rejected") or not comp.sla_due_at:
        return False
    due = comp.sla_due_at
    if due.tzinfo is None:
        due = due.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) > due


@router.get("/analytics")
def get_admin_analytics(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    total_citizens = db.query(func.count(User.id)).filter(User.role == "citizen").scalar() or 0
    total_officers = db.query(func.count(User.id)).filter(User.role == "officer").scalar() or 0
    total_complaints = (
        db.query(func.count(Complaint.id)).filter(Complaint.is_deleted.is_(False)).scalar() or 0
    )
    pending_complaints = (
        db.query(func.count(Complaint.id))
        .filter(
            Complaint.is_deleted.is_(False),
            Complaint.status.in_(
                ["Submitted", "Reviewed", "Verified", "Assigned", "Accepted", "Reopened", "ESCALATED"]
            ),
        )
        .scalar()
        or 0
    )
    in_progress_complaints = (
        db.query(func.count(Complaint.id))
        .filter(
            Complaint.is_deleted.is_(False),
            Complaint.status.in_(["In Progress", "RESOLVED_PENDING_VERIFICATION"]),
        )
        .scalar()
        or 0
    )
    resolved_complaints = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False), Complaint.status == "Resolved")
        .scalar()
        or 0
    )
    rejected_complaints = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False), Complaint.status == "Rejected")
        .scalar()
        or 0
    )

    cat_rows = (
        db.query(Complaint.category, func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False))
        .group_by(Complaint.category)
        .all()
    )
    category_stats = [{"name": row[0], "count": row[1]} for row in cat_rows]

    prio_rows = (
        db.query(Complaint.priority, func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False))
        .group_by(Complaint.priority)
        .all()
    )
    priority_stats = [{"name": row[0], "count": row[1]} for row in prio_rows]

    status_rows = (
        db.query(Complaint.status, func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False))
        .group_by(Complaint.status)
        .all()
    )
    status_stats = [{"name": row[0], "count": row[1]} for row in status_rows]

    departments = db.query(Department).all()
    complaints = db.query(Complaint).filter(Complaint.is_deleted.is_(False)).all()

    dept_map = {
        d.id: {
            "department_id": d.id,
            "name": d.name,
            "code": d.code,
            "sla_hours": d.sla_hours,
            "total": 0,
            "pending": 0,
            "in_progress": 0,
            "resolved": 0,
            "overdue": 0,
            "_res_hours": [],
        }
        for d in departments
    }

    daily_trend = defaultdict(lambda: {"date": "", "submitted": 0, "resolved": 0})
    monthly_trend = defaultdict(lambda: {"month": "", "submitted": 0, "resolved": 0})
    area_counts = defaultdict(int)
    overdue_count = 0
    all_res_hours = []
    ratings = []
    confirmed_resolutions = 0

    for c in complaints:
        overdue = _is_overdue(c)
        if overdue:
            overdue_count += 1

        if c.citizen_rating is not None:
            ratings.append(c.citizen_rating)
        if c.citizen_confirmed_resolution is True:
            confirmed_resolutions += 1

        area_key = c.ward_area or "Unspecified Ward"
        area_counts[area_key] += 1

        res_hours = None
        if c.status == "Resolved" and c.resolved_at and c.created_at:
            delta_h = max(0.0, (c.resolved_at.replace(tzinfo=None) - c.created_at.replace(tzinfo=None)).total_seconds() / 3600.0)
            res_hours = delta_h
            all_res_hours.append(delta_h)

        if c.department_id and c.department_id in dept_map:
            entry = dept_map[c.department_id]
            entry["total"] += 1
            if overdue:
                entry["overdue"] += 1
            if c.status == "Resolved":
                entry["resolved"] += 1
                if res_hours is not None:
                    entry["_res_hours"].append(res_hours)
            elif c.status in ("In Progress", "RESOLVED_PENDING_VERIFICATION"):
                entry["in_progress"] += 1
            elif c.status in ("Submitted", "Reviewed", "Verified", "Assigned", "Accepted", "Reopened", "ESCALATED"):
                entry["pending"] += 1

        sub_day = c.created_at.strftime("%Y-%m-%d")
        sub_month = c.created_at.strftime("%Y-%m")
        daily_trend[sub_day]["date"] = sub_day
        daily_trend[sub_day]["submitted"] += 1
        monthly_trend[sub_month]["month"] = sub_month
        monthly_trend[sub_month]["submitted"] += 1

        if c.status == "Resolved" and c.resolved_at:
            res_day = c.resolved_at.strftime("%Y-%m-%d")
            res_month = c.resolved_at.strftime("%Y-%m")
            daily_trend[res_day]["date"] = res_day
            daily_trend[res_day]["resolved"] += 1
            monthly_trend[res_month]["month"] = res_month
            monthly_trend[res_month]["resolved"] += 1

    department_stats = []
    for entry in dept_map.values():
        hrs = entry.pop("_res_hours")
        entry["avg_resolution_hours"] = round(sum(hrs) / len(hrs), 1) if hrs else None
        department_stats.append(entry)

    area_stats = [
        {"ward_area": k, "count": v}
        for k, v in sorted(area_counts.items(), key=lambda kv: kv[1], reverse=True)
    ]

    recent_logs = db.query(AuditLog).order_by(AuditLog.created_at.desc()).limit(12).all()
    escalations_count = db.query(func.count(ComplaintEscalation.id)).scalar() or 0

    return {
        "summary": {
            "total_citizens": total_citizens,
            "total_officers": total_officers,
            "total_complaints": total_complaints,
            "pending_complaints": pending_complaints,
            "in_progress_complaints": in_progress_complaints,
            "resolved_complaints": resolved_complaints,
            "rejected_complaints": rejected_complaints,
            "overdue_complaints": overdue_count,
            "escalation_records": escalations_count,
            "resolution_rate": round(
                (resolved_complaints / total_complaints * 100.0) if total_complaints else 0.0, 1
            ),
            "avg_resolution_hours": round(sum(all_res_hours) / len(all_res_hours), 1) if all_res_hours else None,
            "avg_citizen_rating": round(sum(ratings) / len(ratings), 2) if ratings else None,
            "rating_count": len(ratings),
            "confirmed_resolutions": confirmed_resolutions,
        },
        "category_stats": category_stats,
        "priority_stats": priority_stats,
        "status_stats": status_stats,
        "department_stats": department_stats,
        "area_stats": area_stats,
        "trend_stats": sorted(daily_trend.values(), key=lambda x: x["date"])[-14:],
        "monthly_trend": sorted(monthly_trend.values(), key=lambda x: x["month"])[-12:],
        "recent_activities": [
            {
                "id": log.id,
                "actor_name": log.actor_name,
                "actor_role": log.actor_role,
                "action": log.action,
                "target_type": log.target_type,
                "target_id": log.target_id,
                "details": log.details,
                "created_at": log.created_at,
            }
            for log in recent_logs
        ],
    }


@router.get("/users", response_model=List[UserOut])
def list_users(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    users = db.query(User).options(joinedload(User.department)).order_by(User.created_at.desc()).all()
    return [UserOut.model_validate(u) for u in users]


@router.patch("/users/{user_id}", response_model=UserOut)
def update_user_admin(
    user_id: int,
    payload: AdminUserUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    user = db.query(User).options(joinedload(User.department)).filter(User.id == user_id).first()
    if not user:
        raise HTTPException(status_code=404, detail="User not found.")

    if user.id == current_user.id and payload.is_active is False:
        raise HTTPException(status_code=400, detail="You cannot deactivate your own Super Admin account.")

    changes = []
    if payload.role is not None:
        changes.append(f"role={user.role}->{payload.role}")
        user.role = payload.role
    if payload.department_id is not None:
        user.department_id = payload.department_id if payload.department_id > 0 else None
        changes.append(f"dept_id={user.department_id}")
        if user.department_id:
            existing_mem = (
                db.query(DepartmentMember)
                .filter(
                    DepartmentMember.department_id == user.department_id,
                    DepartmentMember.user_id == user.id,
                )
                .first()
            )
            if not existing_mem:
                db.add(
                    DepartmentMember(
                        department_id=user.department_id,
                        user_id=user.id,
                        member_role=user.role,
                        is_active=user.is_active,
                    )
                )
    if payload.is_active is not None:
        user.is_active = payload.is_active
        changes.append(f"is_active={payload.is_active}")

    record_audit_log(
        db,
        action="USER_UPDATED_BY_ADMIN",
        target_type="user",
        target_id=str(user.id),
        details=", ".join(changes) or "No changes",
        actor=current_user,
        request=request,
    )
    db.commit()
    db.refresh(user)
    return UserOut.model_validate(user)


@router.get("/audit-logs")
def get_audit_logs(
    limit: int = Query(default=50, ge=1, le=200),
    action: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    query = db.query(AuditLog)
    if action:
        query = query.filter(AuditLog.action == action)
    logs = query.order_by(AuditLog.created_at.desc()).limit(limit).all()
    return [
        {
            "id": l.id,
            "actor_id": l.actor_id,
            "actor_name": l.actor_name,
            "actor_role": l.actor_role,
            "action": l.action,
            "target_type": l.target_type,
            "target_id": l.target_id,
            "details": l.details,
            "ip_address": l.ip_address,
            "created_at": l.created_at,
        }
        for l in logs
    ]


@router.get("/escalations")
def list_escalations(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    rows = db.query(ComplaintEscalation).order_by(ComplaintEscalation.created_at.desc()).limit(100).all()
    return [
        {
            "id": e.id,
            "complaint_id": e.complaint_id,
            "escalation_level": e.escalation_level,
            "overdue_hours": e.overdue_hours,
            "reason": e.reason,
            "escalated_to_role": e.escalated_to_role,
            "acknowledged": e.acknowledged,
            "created_at": e.created_at,
        }
        for e in rows
    ]


@router.post("/escalate-overdue")
def escalate_overdue_complaints(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    res = run_sla_escalation_check(db)
    record_audit_log(
        db,
        action="MANUAL_SLA_ESCALATION_CHECK",
        target_type="system",
        target_id=str(res["overdue_count"]),
        details=f"Newly escalated: {len(res['newly_escalated'])}",
        actor=current_user,
        request=request,
    )
    db.commit()
    return res


class SettingsPayload(BaseModel):
    settings: Dict[str, str]


@router.get("/settings")
def get_system_settings(
    db: Session = Depends(get_db),
    _: User = Depends(require_roles("admin")),
):
    rows = db.query(SystemSetting).order_by(SystemSetting.key.asc()).all()
    return [{"key": r.key, "value": r.value, "description": r.description, "updated_at": r.updated_at} for r in rows]


@router.put("/settings")
def update_system_settings(
    payload: SettingsPayload,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    for key, val in payload.settings.items():
        existing = db.query(SystemSetting).filter(SystemSetting.key == key).first()
        if existing:
            existing.value = str(val)
        else:
            db.add(SystemSetting(key=key, value=str(val), description="Admin configured setting"))

    record_audit_log(
        db,
        action="SYSTEM_SETTINGS_UPDATED",
        target_type="system_setting",
        target_id=",".join(payload.settings.keys()),
        details=f"Updated {len(payload.settings)} setting(s)",
        actor=current_user,
        request=request,
    )
    db.commit()
    return {"status": "ok"}


@router.get("/export/csv")
def export_complaints_csv(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    request: Request = None,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("admin")),
):
    query = db.query(Complaint).options(joinedload(Complaint.department)).filter(Complaint.is_deleted.is_(False))
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    rows = query.order_by(Complaint.created_at.desc()).all()

    buf = io.StringIO()
    writer = csv.writer(buf)
    writer.writerow([
        "Tracking ID",
        "Title",
        "Category",
        "Department",
        "Status",
        "Priority",
        "Severity Score",
        "Ward / Area",
        "Upvotes",
        "SLA Hours",
        "Overdue",
        "Rating",
        "Created At",
        "Resolved At",
    ])
    for c in rows:
        writer.writerow([
            c.tracking_id,
            c.title,
            c.category,
            c.department.name if c.department else "",
            c.status,
            c.priority,
            c.severity_score,
            c.ward_area or "",
            c.upvote_count or 0,
            c.sla_hours or "",
            "Yes" if _is_overdue(c) else "No",
            c.citizen_rating or "",
            c.created_at.isoformat() if c.created_at else "",
            c.resolved_at.isoformat() if c.resolved_at else "",
        ])

    record_audit_log(
        db,
        action="COMPLAINTS_EXPORTED_CSV",
        target_type="complaint",
        target_id=str(len(rows)),
        details=f"Exported {len(rows)} complaint records",
        actor=current_user,
        request=request,
    )
    db.commit()

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv",
        headers={"Content-Disposition": "attachment; filename=civic_connect_complaints.csv"},
    )
