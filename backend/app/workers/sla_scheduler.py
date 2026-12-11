import asyncio
import logging
from datetime import datetime, timezone

from sqlalchemy.orm import Session

from app.core.database import SessionLocal
from app.models.complaint import Complaint
from app.models.complaint_escalation import ComplaintEscalation
from app.services.audit_service import record_audit_log
from app.services.notification_service import notify_admins

logger = logging.getLogger("civic_connect.sla_worker")


def run_sla_escalation_check(db: Session) -> dict:
    """
    Idempotent SLA overdue check & escalation job.
    - Never silently alters complaint status.
    - Prevents duplicate ComplaintEscalation records per (complaint_id, escalation_level).
    """
    now = datetime.now(timezone.utc)
    unresolved = (
        db.query(Complaint)
        .filter(
            Complaint.is_deleted.is_(False),
            Complaint.status.notin_(["Resolved", "Rejected"]),
            Complaint.sla_due_at.isnot(None),
        )
        .all()
    )

    newly_escalated = []
    overdue_tracking_ids = []

    for comp in unresolved:
        due = comp.sla_due_at
        if due.tzinfo is None:
            due = due.replace(tzinfo=timezone.utc)
        if now <= due:
            continue

        overdue_hours = round((now - due).total_seconds() / 3600.0, 1)
        overdue_tracking_ids.append(comp.tracking_id)

        # Level 1: overdue > 0h, Level 2: overdue >= 24h, Level 3: overdue >= 72h
        target_level = 3 if overdue_hours >= 72 else 2 if overdue_hours >= 24 else 1

        existing = (
            db.query(ComplaintEscalation)
            .filter(
                ComplaintEscalation.complaint_id == comp.id,
                ComplaintEscalation.escalation_level == target_level,
            )
            .first()
        )
        if existing:
            continue

        esc = ComplaintEscalation(
            complaint_id=comp.id,
            escalation_level=target_level,
            overdue_hours=overdue_hours,
            reason=f"Exceeded configured demo SLA target by {overdue_hours}h (Level {target_level}).",
            escalated_to_role="admin",
            acknowledged=False,
        )
        db.add(esc)
        newly_escalated.append(comp.tracking_id)

    if newly_escalated:
        notify_admins(
            db,
            title=f"SLA Escalation Alert: {len(newly_escalated)} Overdue Case(s)",
            message=f"Newly escalated tracking IDs: {', '.join(newly_escalated[:6])}",
            notif_type="warning",
        )
        record_audit_log(
            db,
            action="SLA_AUTO_ESCALATED",
            target_type="system",
            target_id=str(len(newly_escalated)),
            details=f"Escalated: {', '.join(newly_escalated[:10])}",
        )
        db.commit()

    return {
        "overdue_count": len(overdue_tracking_ids),
        "newly_escalated": newly_escalated,
        "overdue_tracking_ids": overdue_tracking_ids,
    }


async def sla_scheduler_loop(interval_seconds: int = 300) -> None:
    while True:
        try:
            db = SessionLocal()
            try:
                res = run_sla_escalation_check(db)
                if res["newly_escalated"]:
                    logger.info("SLA scheduler escalated %s", res["newly_escalated"])
            finally:
                db.close()
        except asyncio.CancelledError:
            break
        except Exception as exc:
            logger.warning("SLA scheduler iteration error: %s", exc)
        await asyncio.sleep(interval_seconds)
