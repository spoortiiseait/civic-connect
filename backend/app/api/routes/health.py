from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import func
from sqlalchemy.orm import Session

from app.core.database import check_db_connection, get_db
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.user import User
from app.services.ai_service import yolo_bridge
from app.services.notification_service import EmailNotificationAdapter

router = APIRouter(tags=["Health & Public Stats"])


@router.get("/health")
def health_check():
    db_info = check_db_connection()
    return {
        "status": "ok" if db_info.get("connected") else "degraded",
        "service": "Civic Connect API",
        "pilot_location": "Chikkamagaluru, Karnataka, India",
        "database": db_info,
        "ai_engine": yolo_bridge.get_status(),
        "notifications": {
            "in_app": True,
            "email_smtp_configured": EmailNotificationAdapter.is_configured(),
            "sms_configured": False,
        },
    }


@router.get("/public/stats")
def public_platform_stats(db: Session = Depends(get_db)):
    total_complaints = (
        db.query(func.count(Complaint.id)).filter(Complaint.is_deleted.is_(False)).scalar() or 0
    )
    resolved_complaints = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False), Complaint.status == "Resolved")
        .scalar()
        or 0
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
    rejected_complaints = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False), Complaint.status == "Rejected")
        .scalar()
        or 0
    )
    active_complaints = (
        db.query(func.count(Complaint.id))
        .filter(Complaint.is_deleted.is_(False), Complaint.status.notin_(["Resolved", "Rejected"]))
        .scalar()
        or 0
    )
    total_citizens = db.query(func.count(User.id)).filter(User.role == "citizen").scalar() or 0
    total_departments = (
        db.query(func.count(Department.id)).filter(Department.is_active.is_(True)).scalar() or 0
    )
    resolution_rate = round(
        (resolved_complaints / total_complaints * 100.0) if total_complaints else 0.0, 1
    )

    # Average resolution hours (only across actually resolved complaints)
    resolved_rows = (
        db.query(Complaint.created_at, Complaint.resolved_at)
        .filter(
            Complaint.is_deleted.is_(False),
            Complaint.status == "Resolved",
            Complaint.resolved_at.isnot(None),
        )
        .all()
    )
    avg_resolution_hours = None
    if resolved_rows:
        durations = []
        for c_at, r_at in resolved_rows:
            if c_at and r_at:
                c_naive = c_at.replace(tzinfo=None)
                r_naive = r_at.replace(tzinfo=None)
                durations.append(max(0.0, (r_naive - c_naive).total_seconds() / 3600.0))
        if durations:
            avg_resolution_hours = round(sum(durations) / len(durations), 1)

    return {
        "total_complaints": total_complaints,
        "pending_complaints": pending_complaints,
        "in_progress_complaints": in_progress_complaints,
        "resolved_complaints": resolved_complaints,
        "rejected_complaints": rejected_complaints,
        "active_complaints": active_complaints,
        "resolution_rate": resolution_rate,
        "total_citizens": total_citizens,
        "total_departments": total_departments,
        "avg_resolution_hours": avg_resolution_hours,
        "pilot_city": "Chikkamagaluru, Karnataka",
        "as_of": datetime.now(timezone.utc),
    }
