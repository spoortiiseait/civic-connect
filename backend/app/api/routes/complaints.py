import json
import uuid
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import List, Optional

from fastapi import (
    APIRouter,
    BackgroundTasks,
    Depends,
    File,
    Form,
    HTTPException,
    Query,
    Request,
    UploadFile,
    status,
)
from pydantic import BaseModel, Field
from sqlalchemy import or_
from sqlalchemy.orm import Session, joinedload

from app.api.deps import get_current_user, get_optional_user, require_roles
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.core.upload_security import validate_image_upload
from app.models.complaint import Complaint
from app.models.complaint_assignment import ComplaintAssignment
from app.models.complaint_comment import ComplaintComment
from app.models.complaint_escalation import ComplaintEscalation
from app.models.complaint_flag import ComplaintFlag
from app.models.complaint_media import ComplaintMedia
from app.models.complaint_support import ComplaintSupport
from app.models.complaint_verification import ComplaintVerification
from app.models.department import Department
from app.models.status_history import ComplaintStatusHistory
from app.models.system_setting import SystemSetting
from app.models.user import User
from app.schemas.complaint import (
    ALL_ACCEPTED_CATEGORIES,
    CommentCreate,
    CommentOut,
    ComplaintFeedbackRequest,
    ComplaintOut,
    ComplaintStatusUpdate,
    DuplicateCheckRequest,
    DuplicateCheckResponse,
    FlagRequest,
    MediaOut,
    PublicComplaintTrackOut,
    PublicStatusHistoryOut,
    ReassignRequestPayload,
    StatusHistoryOut,
)
from app.services.ai_service import (
    analyze_civic_issue,
    background_enrich_complaint_ai,
    persist_ai_analysis_record,
)
from app.services.audit_service import record_audit_log
from app.services.department_service import (
    compute_sla_target,
    find_least_loaded_officer,
    resolve_department_for_category,
)
from app.services.duplicate_service import detect_potential_duplicates
from app.services.notification_service import create_notification, notify_admins

router = APIRouter(prefix="/complaints", tags=["Complaints"])

ALLOWED_STATUS_TRANSITIONS = {
    "Submitted": {"Reviewed", "Verified", "Assigned", "Accepted", "In Progress", "Rejected", "ESCALATED"},
    "Reviewed": {"Verified", "Assigned", "Accepted", "In Progress", "Rejected", "ESCALATED"},
    "Verified": {"Assigned", "Accepted", "In Progress", "Rejected", "ESCALATED"},
    "Assigned": {"Reviewed", "Accepted", "In Progress", "RESOLVED_PENDING_VERIFICATION", "Rejected", "ESCALATED"},
    "Accepted": {"In Progress", "RESOLVED_PENDING_VERIFICATION", "Rejected", "ESCALATED"},
    "In Progress": {"RESOLVED_PENDING_VERIFICATION", "Resolved", "Rejected", "ESCALATED"},
    "RESOLVED_PENDING_VERIFICATION": {"Resolved", "Reopened"},
    "Resolved": {"Reopened"},
    "Reopened": {"Assigned", "Accepted", "In Progress", "RESOLVED_PENDING_VERIFICATION", "Rejected"},
    "ESCALATED": {"Assigned", "Accepted", "In Progress", "RESOLVED_PENDING_VERIFICATION", "Rejected"},
    "Rejected": set(),
}


def _compute_is_overdue(comp: Complaint) -> bool:
    if comp.status in ("Resolved", "Rejected") or not comp.sla_due_at:
        return False
    due = comp.sla_due_at
    if due.tzinfo is None:
        due = due.replace(tzinfo=timezone.utc)
    return datetime.now(timezone.utc) > due


def _get_media_list(db: Session, complaint_id: int) -> List[MediaOut]:
    rows = (
        db.query(ComplaintMedia)
        .filter(
            ComplaintMedia.complaint_id == complaint_id,
            ComplaintMedia.media_type != "replaced_evidence",
        )
        .order_by(ComplaintMedia.created_at.asc())
        .all()
    )
    return [
        MediaOut(
            id=m.id,
            media_type=m.media_type,
            file_path=m.file_path,
            original_filename=m.original_filename,
            mime_type=m.mime_type,
            file_size_bytes=m.file_size_bytes,
            created_at=m.created_at,
        )
        for m in rows
    ]


def _get_max_escalation_level(db: Session, complaint_id: int) -> int:
    row = (
        db.query(ComplaintEscalation.escalation_level)
        .filter(ComplaintEscalation.complaint_id == complaint_id)
        .order_by(ComplaintEscalation.escalation_level.desc())
        .first()
    )
    return int(row[0]) if row else 0


def _serialize_complaint(
    comp: Complaint,
    db: Optional[Session] = None,
    current_user: Optional[User] = None,
) -> ComplaintOut:
    history = [
        StatusHistoryOut(
            id=h.id,
            old_status=h.old_status,
            new_status=h.new_status,
            changed_by_id=h.changed_by_id,
            changed_by_name=h.changed_by.full_name if h.changed_by else "System",
            remarks=h.remarks,
            created_at=h.created_at,
        )
        for h in comp.status_history
    ]
    media = _get_media_list(db, comp.id) if db is not None else []
    esc_level = _get_max_escalation_level(db, comp.id) if db is not None else 0

    return ComplaintOut(
        id=comp.id,
        tracking_id=comp.tracking_id,
        citizen_id=comp.citizen_id,
        citizen_name=comp.citizen.full_name if comp.citizen else None,
        department_id=comp.department_id,
        department_name=comp.department.name if comp.department else None,
        assigned_officer_id=comp.assigned_officer_id,
        assigned_officer_name=comp.assigned_officer.full_name if comp.assigned_officer else None,
        title=comp.title,
        description=comp.description,
        category=comp.category,
        original_text=comp.original_text,
        voice_input_used=bool(comp.voice_input_used),
        input_language=comp.input_language or "en",
        status=comp.status,
        priority=comp.priority,
        severity_score=comp.severity_score,
        latitude=comp.latitude,
        longitude=comp.longitude,
        address=comp.address,
        ward_area=comp.ward_area,
        image_path=comp.image_path,
        media=media,
        ai_predicted_category=comp.ai_predicted_category,
        ai_confidence=comp.ai_confidence,
        ai_severity=comp.ai_severity,
        ai_priority=comp.ai_priority,
        ai_is_demo_prediction=comp.ai_is_demo_prediction,
        ai_analysis_notes=comp.ai_analysis_notes,
        duplicate_warning=comp.duplicate_warning,
        potential_duplicate_of=comp.potential_duplicate_of,
        upvote_count=comp.upvote_count or 0,
        sla_hours=comp.sla_hours,
        sla_due_at=comp.sla_due_at,
        is_overdue=_compute_is_overdue(comp),
        escalation_level=esc_level,
        resolution_image_path=comp.resolution_image_path,
        resolution_notes=comp.resolution_notes,
        citizen_confirmed_resolution=comp.citizen_confirmed_resolution,
        citizen_rating=comp.citizen_rating,
        citizen_feedback=comp.citizen_feedback,
        reopen_count=comp.reopen_count or 0,
        rejection_reason=comp.rejection_reason,
        incident_date=comp.incident_date,
        remarks=comp.remarks,
        created_at=comp.created_at,
        updated_at=comp.updated_at,
        resolved_at=comp.resolved_at,
        is_owner=bool(current_user is not None and comp.citizen_id == current_user.id),
        status_history=history,
    )


def _serialize_public_track(
    comp: Complaint,
    db: Optional[Session] = None,
    current_user: Optional[User] = None,
) -> PublicComplaintTrackOut:
    public_history = [
        PublicStatusHistoryOut(
            old_status=h.old_status,
            new_status=h.new_status,
            remarks=h.remarks,
            created_at=h.created_at,
        )
        for h in comp.status_history
    ]
    media = _get_media_list(db, comp.id) if db is not None else []
    generalized_loc = comp.ward_area or "Chikkamagaluru Municipal Area"
    return PublicComplaintTrackOut(
        id=comp.id,
        tracking_id=comp.tracking_id,
        title=comp.title,
        category=comp.category,
        status=comp.status,
        priority=comp.priority,
        department_name=comp.department.name if comp.department else "Pending Routing",
        ward_area=comp.ward_area,
        public_location=generalized_loc,
        latitude=comp.latitude,
        longitude=comp.longitude,
        image_path=comp.image_path,
        media=media,
        resolution_image_path=comp.resolution_image_path,
        resolution_notes=comp.resolution_notes,
        upvote_count=comp.upvote_count or 0,
        sla_hours=comp.sla_hours,
        sla_due_at=comp.sla_due_at,
        is_overdue=_compute_is_overdue(comp),
        incident_date=comp.incident_date,
        created_at=comp.created_at,
        updated_at=comp.updated_at,
        resolved_at=comp.resolved_at,
        is_owner=bool(current_user is not None and comp.citizen_id == current_user.id),
        status_history=public_history,
    )


def _generate_tracking_id(db: Session) -> str:
    year = datetime.now(timezone.utc).year
    prefix = f"CC-{year}-"
    last = (
        db.query(Complaint)
        .filter(Complaint.tracking_id.like(f"{prefix}%"))
        .order_by(Complaint.id.desc())
        .first()
    )
    next_seq = 1
    if last:
        try:
            next_seq = int(last.tracking_id.split("-")[-1]) + 1
        except ValueError:
            next_seq = (db.query(Complaint).count() or 0) + 1
    candidate = f"{prefix}{next_seq:04d}"
    while db.query(Complaint).filter(Complaint.tracking_id == candidate).first():
        next_seq += 1
        candidate = f"{prefix}{next_seq:04d}"
    return candidate


def _load_full_complaint(db: Session, complaint_id: int) -> Optional[Complaint]:
    return (
        db.query(Complaint)
        .options(
            joinedload(Complaint.citizen),
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.status_history).joinedload(ComplaintStatusHistory.changed_by),
        )
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )


def _safe_unlink_if_unreferenced(db: Session, rel_url: Optional[str], exclude_complaint_id: int) -> None:
    if not rel_url or not rel_url.startswith("/uploads/") or rel_url.startswith("/uploads/demo/"):
        return
    in_complaints = (
        db.query(Complaint.id)
        .filter(
            Complaint.id != exclude_complaint_id,
            or_(
                Complaint.image_path == rel_url,
                Complaint.resolution_image_path == rel_url,
            ),
        )
        .first()
    )
    if in_complaints:
        return
    in_media = (
        db.query(ComplaintMedia.id)
        .filter(
            ComplaintMedia.complaint_id != exclude_complaint_id,
            ComplaintMedia.file_path == rel_url,
        )
        .first()
    )
    if in_media:
        return

    filename = Path(rel_url).name
    target = (settings.upload_path / filename).resolve()
    upload_root = settings.upload_path.resolve()
    if target.parent == upload_root and target.exists() and target.is_file():
        try:
            target.unlink()
        except OSError:
            pass


@router.post("/check-duplicate", response_model=DuplicateCheckResponse)
def check_duplicate_complaint(
    payload: DuplicateCheckRequest,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return detect_potential_duplicates(
        db=db,
        category=payload.category,
        title=payload.title,
        description=payload.description,
        latitude=payload.latitude,
        longitude=payload.longitude,
    )


@router.post("", response_model=ComplaintOut, status_code=status.HTTP_201_CREATED)
async def create_complaint(
    request: Request,
    background_tasks: BackgroundTasks,
    title: str = Form(..., min_length=3, max_length=200),
    description: str = Form(..., min_length=8, max_length=3000),
    category: str = Form(...),
    latitude: float = Form(...),
    longitude: float = Form(...),
    address: str = Form(..., min_length=3, max_length=300),
    ward_area: Optional[str] = Form(default=None),
    incident_date: Optional[str] = Form(default=None),
    remarks: Optional[str] = Form(default=None),
    priority: Optional[str] = Form(default=None),
    original_text: Optional[str] = Form(default=None),
    voice_input_used: bool = Form(default=False),
    input_language: str = Form(default="en"),
    image: Optional[UploadFile] = File(default=None),
    images: List[UploadFile] = File(default=[]),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
    _: None = Depends(rate_limit(max_requests=20, window_seconds=60, scope="complaint_create")),
):
    if category not in ALL_ACCEPTED_CATEGORIES:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid category selected.",
        )

    incoming_files = [f for f in ([image] if image else []) + list(images or []) if f and f.filename]
    if len(incoming_files) > 5:
        raise HTTPException(status_code=400, detail="Maximum 5 evidence images allowed per submission.")

    # Validate every uploaded file before writing any file to disk
    validated_uploads = []
    for up_file in incoming_files:
        raw = await up_file.read()
        try:
            ext, valid_bytes = validate_image_upload(
                up_file.filename,
                up_file.content_type or "",
                raw,
                max_mb=settings.MAX_UPLOAD_SIZE_MB,
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        validated_uploads.append((up_file, ext, valid_bytes))

    saved_media_items = []
    written_files: List[Path] = []
    primary_image_url: Optional[str] = None

    try:
        for idx, (up_file, ext, valid_bytes) in enumerate(validated_uploads):
            filename = f"{uuid.uuid4().hex}{ext}"
            dest = settings.upload_path / filename
            dest.write_bytes(valid_bytes)
            written_files.append(dest)
            rel_url = f"/uploads/{filename}"
            if idx == 0:
                primary_image_url = rel_url
            saved_media_items.append(
                {
                    "file_path": rel_url,
                    "original_filename": up_file.filename[:200],
                    "mime_type": up_file.content_type,
                    "file_size_bytes": len(valid_bytes),
                }
            )
    except Exception:
        for f in written_files:
            if f.exists():
                f.unlink(missing_ok=True)
        raise

    # Do NOT perform image-based AI prediction or alter manual citizen category/description
    dup_check = detect_potential_duplicates(
        db=db,
        category=category,
        title=title,
        description=description,
        latitude=latitude,
        longitude=longitude,
    )

    department = resolve_department_for_category(db, category)
    default_officer = find_least_loaded_officer(db, department.id if department else None)
    final_priority = priority if priority in ("Low", "Medium", "High", "Critical") else "Medium"
    sla_hours, sla_due_at = compute_sla_target(department, final_priority)
    tracking_id = _generate_tracking_id(db)

    initial_status = "Assigned" if default_officer else "Submitted"

    complaint = Complaint(
        tracking_id=tracking_id,
        citizen_id=current_user.id,
        department_id=department.id if department else None,
        assigned_officer_id=default_officer.id if default_officer else None,
        title=title.strip(),
        description=description.strip(),
        category=category,
        original_text=original_text.strip() if original_text else None,
        voice_input_used=bool(voice_input_used),
        input_language=input_language if input_language in ("en", "kn", "hi") else "en",
        status=initial_status,
        priority=final_priority,
        severity_score=50.0,
        latitude=latitude,
        longitude=longitude,
        address=address.strip(),
        ward_area=ward_area.strip() if ward_area else None,
        image_path=primary_image_url,
        ai_predicted_category=None,
        ai_confidence=None,
        ai_severity=None,
        ai_priority=None,
        ai_is_demo_prediction=False,
        ai_analysis_notes=None,
        duplicate_warning=dup_check.is_potential_duplicate,
        potential_duplicate_of=dup_check.matches[0].tracking_id if dup_check.matches else None,
        sla_hours=sla_hours,
        sla_due_at=sla_due_at,
        incident_date=incident_date or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
        remarks=remarks.strip() if remarks else None,
    )
    db.add(complaint)
    db.flush()

    for m_item in saved_media_items:
        db.add(
            ComplaintMedia(
                complaint_id=complaint.id,
                media_type="evidence",
                file_path=m_item["file_path"],
                original_filename=m_item["original_filename"],
                mime_type=m_item["mime_type"],
                file_size_bytes=m_item["file_size_bytes"],
                uploaded_by_id=current_user.id,
            )
        )

    if department:
        db.add(
            ComplaintAssignment(
                complaint_id=complaint.id,
                department_id=department.id,
                officer_id=default_officer.id if default_officer else None,
                assigned_by_id=None,
                status="ASSIGNED",
                notes="Auto-assigned based on confirmed category & workload.",
            )
        )

    db.add(
        ComplaintStatusHistory(
            complaint_id=complaint.id,
            old_status=None,
            new_status="Submitted",
            changed_by_id=current_user.id,
            remarks=f"Complaint submitted under '{category}'.",
        )
    )
    if default_officer:
        db.add(
            ComplaintStatusHistory(
                complaint_id=complaint.id,
                old_status="Submitted",
                new_status="Assigned",
                changed_by_id=None,
                remarks=f"Auto-routed to {department.name} ({default_officer.full_name}).",
            )
        )

    create_notification(
        db=db,
        user=current_user,
        title=f"Complaint Submitted ({tracking_id})",
        message=f"Your issue '{complaint.title}' was received and routed to {department.name if department else 'Municipal Team'}.",
        notif_type="success",
        complaint_id=complaint.id,
    )

    if default_officer and default_officer.id != current_user.id:
        create_notification(
            db=db,
            user=default_officer,
            title=f"New {complaint.priority} Issue Assigned ({tracking_id})",
            message=f"{complaint.category} reported at {complaint.ward_area or complaint.address}.",
            notif_type="info",
            complaint_id=complaint.id,
        )

    record_audit_log(
        db,
        action="COMPLAINT_CREATED",
        target_type="complaint",
        target_id=tracking_id,
        details=f"Category={category}, Priority={final_priority}, MediaCount={len(saved_media_items)}",
        actor=current_user,
        request=request,
    )
    try:
        db.commit()
    except Exception:
        db.rollback()
        for f in written_files:
            if f.exists():
                f.unlink(missing_ok=True)
        raise

    return _serialize_complaint(_load_full_complaint(db, complaint.id), db=db, current_user=current_user)


@router.get("/community")
def get_community_feed(
    category: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    ward: Optional[str] = Query(default=None),
    search: Optional[str] = Query(default=None),
    sort: str = Query(default="newest"),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=9, ge=1, le=50),
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    """Public community feed with filtering, sorting, and pagination (no private citizen PII)."""
    query = (
        db.query(Complaint)
        .options(
            joinedload(Complaint.department),
            joinedload(Complaint.status_history),
        )
        .filter(Complaint.is_deleted.is_(False))
    )

    if category:
        query = query.filter(Complaint.category == category)
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    if ward:
        query = query.filter(Complaint.ward_area.ilike(f"%{ward.strip()}%"))
    if search:
        pat = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Complaint.tracking_id.ilike(pat),
                Complaint.title.ilike(pat),
                Complaint.ward_area.ilike(pat),
            )
        )

    if sort == "most_supported":
        total = query.count()
        page_rows = (
            query.order_by(Complaint.upvote_count.desc(), Complaint.created_at.desc())
            .offset((page - 1) * page_size)
            .limit(page_size)
            .all()
        )
    elif sort == "priority":
        # Fetch and sort in Python for dialect-agnostic Critical > High > Medium > Low
        all_rows = query.order_by(Complaint.created_at.desc()).all()
        prio_rank = {"Critical": 0, "High": 1, "Medium": 2, "Low": 3}
        all_rows.sort(key=lambda c: (prio_rank.get(c.priority, 9), -c.created_at.timestamp()))
        total = len(all_rows)
        start = (page - 1) * page_size
        page_rows = all_rows[start : start + page_size]
    else:
        total = query.count()
        page_rows = query.order_by(Complaint.created_at.desc()).offset((page - 1) * page_size).limit(page_size).all()

    return {
        "items": [_serialize_public_track(c, db=db, current_user=current_user) for c in page_rows],
        "total": total,
        "page": page,
        "page_size": page_size,
        "total_pages": max(1, (total + page_size - 1) // page_size),
    }


@router.get("/map")
def get_map_complaints(
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = (
        db.query(Complaint)
        .options(joinedload(Complaint.department))
        .filter(Complaint.is_deleted.is_(False))
    )
    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    if category:
        query = query.filter(Complaint.category == category)
    if priority:
        query = query.filter(Complaint.priority == priority)

    items = query.order_by(Complaint.created_at.desc()).limit(250).all()
    return [
        {
            "id": c.id,
            "tracking_id": c.tracking_id,
            "title": c.title,
            "category": c.category,
            "status": c.status,
            "priority": c.priority,
            "latitude": c.latitude,
            "longitude": c.longitude,
            "ward_area": c.ward_area or "Chikkamagaluru",
            "department_name": c.department.name if c.department else None,
            "image_path": c.image_path,
            "upvote_count": c.upvote_count or 0,
            "is_overdue": _compute_is_overdue(c),
            "created_at": c.created_at,
        }
        for c in items
    ]


@router.get("/heatmap")
def get_complaint_heatmap(
    category: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
):
    query = db.query(Complaint).filter(Complaint.is_deleted.is_(False))
    if category:
        query = query.filter(Complaint.category == category)

    items = query.all()
    buckets = defaultdict(lambda: {"lat_sum": 0.0, "lng_sum": 0.0, "count": 0, "wards": defaultdict(int), "categories": defaultdict(int)})

    for c in items:
        key = (round(c.latitude, 3), round(c.longitude, 3))
        b = buckets[key]
        b["lat_sum"] += c.latitude
        b["lng_sum"] += c.longitude
        b["count"] += 1 + (1 if c.status not in ("Resolved", "Rejected") else 0)
        b["wards"][c.ward_area or "Chikkamagaluru"] += 1
        b["categories"][c.category] += 1

    result = []
    for _, b in buckets.items():
        n = sum(b["wards"].values())
        top_ward = max(b["wards"], key=b["wards"].get)
        top_cat = max(b["categories"], key=b["categories"].get)
        result.append(
            {
                "latitude": round(b["lat_sum"] / n, 5),
                "longitude": round(b["lng_sum"] / n, 5),
                "complaint_count": n,
                "intensity": min(1.0, round(b["count"] / 5.0, 2)),
                "ward_area": top_ward,
                "top_category": top_cat,
            }
        )
    return result


@router.get("/track/{tracking_id}", response_model=PublicComplaintTrackOut)
def track_complaint(
    tracking_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_user),
):
    comp = (
        db.query(Complaint)
        .options(
            joinedload(Complaint.department),
            joinedload(Complaint.status_history),
        )
        .filter(
            Complaint.tracking_id == tracking_id.strip().upper(),
            Complaint.is_deleted.is_(False),
        )
        .first()
    )
    if not comp:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"No complaint found with Tracking ID '{tracking_id}'.",
        )
    return _serialize_public_track(comp, db=db, current_user=current_user)


@router.get("", response_model=List[ComplaintOut])
def list_complaints(
    scope: Optional[str] = Query(default=None),
    status_filter: Optional[str] = Query(default=None, alias="status"),
    category: Optional[str] = Query(default=None),
    priority: Optional[str] = Query(default=None),
    overdue_only: bool = Query(default=False),
    search: Optional[str] = Query(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    query = (
        db.query(Complaint)
        .options(
            joinedload(Complaint.citizen),
            joinedload(Complaint.department),
            joinedload(Complaint.assigned_officer),
            joinedload(Complaint.status_history).joinedload(ComplaintStatusHistory.changed_by),
        )
        .filter(Complaint.is_deleted.is_(False))
    )

    if current_user.role == "citizen":
        query = query.filter(Complaint.citizen_id == current_user.id)
    elif current_user.role == "officer":
        if scope == "mine":
            query = query.filter(Complaint.assigned_officer_id == current_user.id)
        elif current_user.department_id:
            query = query.filter(
                or_(
                    Complaint.department_id == current_user.department_id,
                    Complaint.assigned_officer_id == current_user.id,
                )
            )

    if status_filter:
        query = query.filter(Complaint.status == status_filter)
    if category:
        query = query.filter(Complaint.category == category)
    if priority:
        query = query.filter(Complaint.priority == priority)
    if search:
        pattern = f"%{search.strip()}%"
        query = query.filter(
            or_(
                Complaint.tracking_id.ilike(pattern),
                Complaint.title.ilike(pattern),
                Complaint.address.ilike(pattern),
                Complaint.ward_area.ilike(pattern),
                Complaint.description.ilike(pattern),
            )
        )

    complaints = query.order_by(Complaint.created_at.desc()).all()
    if overdue_only:
        complaints = [c for c in complaints if _compute_is_overdue(c)]
    return [_serialize_complaint(c, db=db, current_user=current_user) for c in complaints]


@router.get("/{complaint_id}", response_model=ComplaintOut)
def get_complaint(
    complaint_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = _load_full_complaint(db, complaint_id)
    if not comp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found.")

    if current_user.role == "citizen" and comp.citizen_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")
    if (
        current_user.role == "officer"
        and current_user.department_id
        and comp.department_id != current_user.department_id
        and comp.assigned_officer_id != current_user.id
    ):
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Access denied.")

    return _serialize_complaint(comp, db=db, current_user=current_user)


@router.delete("/{complaint_id}")
def delete_complaint(
    complaint_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = (
        db.query(Complaint)
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found.")

    if comp.citizen_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the citizen who submitted this complaint can delete it.",
        )

    eligible_statuses = {
        "Submitted",
        "Pending",
        "Reviewed",
        "Verified",
        "UNDER_REVIEW",
        "Assigned",
        "Accepted",
        "In Progress",
        "Reopened",
        "ESCALATED",
        "Escalated",
        "Rejected",
    }
    policy = db.query(SystemSetting).filter(SystemSetting.key == "allow_citizen_delete_active").first()
    allow_active_delete = bool(policy and str(policy.value).strip().lower() == "true")

    if not allow_active_delete and comp.status not in eligible_statuses:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=(
                f"Cannot delete complaint while status is '{comp.status}'. "
                "Completed resolution records are preserved for municipal audit accountability "
                "unless permitted by administrator policy."
            ),
        )

    comp.is_deleted = True
    comp.deleted_at = datetime.now(timezone.utc)

    record_audit_log(
        db,
        action="COMPLAINT_DELETED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=f"Soft-deleted complaint #{comp.id} (status={comp.status}) by owner user #{current_user.id}",
        actor=current_user,
        request=request,
    )
    db.commit()
    return {"status": "deleted", "id": comp.id, "tracking_id": comp.tracking_id}


async def _handle_replace_complaint_photo(
    complaint_id: int,
    image: UploadFile,
    request: Request,
    db: Session,
    current_user: User,
) -> ComplaintOut:
    comp = (
        db.query(Complaint)
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found.")

    if comp.citizen_id != current_user.id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the citizen who submitted this complaint can replace its photograph.",
        )

    if not image or not image.filename:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Please select an image file.")

    raw = await image.read()
    try:
        ext, valid_bytes = validate_image_upload(
            image.filename,
            image.content_type or "",
            raw,
            max_mb=settings.MAX_UPLOAD_SIZE_MB,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    filename = f"{uuid.uuid4().hex}{ext}"
    dest = settings.upload_path / filename
    dest.write_bytes(valid_bytes)
    new_rel_url = f"/uploads/{filename}"
    old_rel_url = comp.image_path

    try:
        db.query(ComplaintMedia).filter(
            ComplaintMedia.complaint_id == comp.id,
            ComplaintMedia.media_type.in_(["evidence", "citizen_upload"]),
        ).update({ComplaintMedia.media_type: "replaced_evidence"}, synchronize_session=False)

        db.add(
            ComplaintMedia(
                complaint_id=comp.id,
                media_type="evidence",
                file_path=new_rel_url,
                original_filename=image.filename[:200],
                mime_type=image.content_type,
                file_size_bytes=len(valid_bytes),
                uploaded_by_id=current_user.id,
            )
        )
        comp.image_path = new_rel_url
        comp.updated_at = datetime.now(timezone.utc)

        record_audit_log(
            db,
            action="COMPLAINT_PHOTO_REPLACED",
            target_type="complaint",
            target_id=comp.tracking_id,
            details=f"old={old_rel_url or 'none'} new={new_rel_url}",
            actor=current_user,
            request=request,
        )
        db.commit()
    except Exception:
        db.rollback()
        if dest.exists():
            try:
                dest.unlink()
            except OSError:
                pass
        raise

    _safe_unlink_if_unreferenced(db, old_rel_url, comp.id)
    return _serialize_complaint(_load_full_complaint(db, comp.id), db=db, current_user=current_user)


@router.post("/{complaint_id}/photo", response_model=ComplaintOut)
async def replace_complaint_photo_post(
    complaint_id: int,
    request: Request,
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await _handle_replace_complaint_photo(complaint_id, image, request, db, current_user)


@router.put("/{complaint_id}/photo", response_model=ComplaintOut)
async def replace_complaint_photo_put(
    complaint_id: int,
    request: Request,
    image: UploadFile = File(...),
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    return await _handle_replace_complaint_photo(complaint_id, image, request, db, current_user)


@router.post("/{complaint_id}/support")
def support_existing_complaint(
    complaint_id: int,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = (
        db.query(Complaint)
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Complaint not found.")
    if comp.status in ("Resolved", "Rejected"):
        raise HTTPException(status_code=400, detail="Cannot support a closed complaint.")

    existing = (
        db.query(ComplaintSupport)
        .filter(
            ComplaintSupport.complaint_id == complaint_id,
            ComplaintSupport.user_id == current_user.id,
        )
        .first()
    )
    if existing:
        return {
            "complaint_id": comp.id,
            "tracking_id": comp.tracking_id,
            "upvote_count": comp.upvote_count or 0,
            "already_supported": True,
        }

    db.add(ComplaintSupport(complaint_id=complaint_id, user_id=current_user.id))
    comp.upvote_count = (comp.upvote_count or 0) + 1
    record_audit_log(
        db,
        action="COMPLAINT_UPVOTED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=f"Upvote count now {comp.upvote_count}",
        actor=current_user,
        request=request,
    )
    db.commit()
    return {
        "complaint_id": comp.id,
        "tracking_id": comp.tracking_id,
        "upvote_count": comp.upvote_count,
        "already_supported": False,
    }


@router.post("/{complaint_id}/flag")
def flag_inappropriate_complaint(
    complaint_id: int,
    payload: FlagRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = (
        db.query(Complaint)
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")

    existing = (
        db.query(ComplaintFlag)
        .filter(ComplaintFlag.complaint_id == complaint_id, ComplaintFlag.user_id == current_user.id)
        .first()
    )
    if existing:
        return {"status": "already_flagged", "tracking_id": comp.tracking_id}

    db.add(
        ComplaintFlag(
            complaint_id=complaint_id,
            user_id=current_user.id,
            reason=payload.reason.strip(),
            details=payload.details,
        )
    )
    notify_admins(
        db,
        title=f"Content Flagged ({comp.tracking_id})",
        message=f"Reason: {payload.reason.strip()}",
        notif_type="warning",
        complaint_id=comp.id,
    )
    record_audit_log(
        db,
        action="COMPLAINT_FLAGGED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=payload.reason.strip(),
        actor=current_user,
        request=request,
    )
    db.commit()
    return {"status": "flagged", "tracking_id": comp.tracking_id}


@router.get("/{complaint_id}/comments", response_model=List[CommentOut])
def list_complaint_comments(
    complaint_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = (
        db.query(Complaint)
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    if current_user.role == "citizen" and comp.citizen_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied.")

    query = db.query(ComplaintComment).filter(ComplaintComment.complaint_id == complaint_id)
    if current_user.role == "citizen":
        query = query.filter(ComplaintComment.is_internal.is_(False))
    rows = query.order_by(ComplaintComment.created_at.asc()).all()
    users_by_id = {u.id: u for u in db.query(User).filter(User.id.in_([r.user_id for r in rows])).all()} if rows else {}

    return [
        CommentOut(
            id=r.id,
            complaint_id=r.complaint_id,
            user_id=r.user_id,
            author_name=users_by_id[r.user_id].full_name if r.user_id in users_by_id else "User",
            author_role=users_by_id[r.user_id].role if r.user_id in users_by_id else "user",
            content=r.content,
            is_internal=r.is_internal,
            created_at=r.created_at,
        )
        for r in rows
    ]


@router.post("/{complaint_id}/comments", response_model=CommentOut, status_code=201)
def add_complaint_comment(
    complaint_id: int,
    payload: CommentCreate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = (
        db.query(Complaint)
        .options(joinedload(Complaint.citizen))
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    if current_user.role == "citizen" and comp.citizen_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied.")
    if current_user.role == "officer":
        _assert_officer_access(current_user, comp)

    is_internal = bool(payload.is_internal and current_user.role in ("officer", "admin"))
    comment = ComplaintComment(
        complaint_id=complaint_id,
        user_id=current_user.id,
        content=payload.content.strip(),
        is_internal=is_internal,
    )
    db.add(comment)
    db.flush()

    if not is_internal and comp.citizen and comp.citizen.id != current_user.id:
        create_notification(
            db=db,
            user=comp.citizen,
            title=f"New Department Update ({comp.tracking_id})",
            message=comment.content[:180],
            notif_type="info",
            complaint_id=comp.id,
        )
    record_audit_log(
        db,
        action="COMPLAINT_COMMENT_ADDED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=f"internal={is_internal}",
        actor=current_user,
        request=request,
    )
    db.commit()
    db.refresh(comment)
    return CommentOut(
        id=comment.id,
        complaint_id=comment.complaint_id,
        user_id=comment.user_id,
        author_name=current_user.full_name,
        author_role=current_user.role,
        content=comment.content,
        is_internal=comment.is_internal,
        created_at=comment.created_at,
    )


def _assert_officer_access(current_user: User, comp: Complaint) -> None:
    if (
        current_user.role == "officer"
        and current_user.department_id
        and comp.department_id != current_user.department_id
        and comp.assigned_officer_id != current_user.id
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Officers can only modify complaints assigned to their department.",
        )


class AcceptRejectPayload(BaseModel):
    remarks: Optional[str] = Field(default=None, max_length=1000)


class RejectPayload(BaseModel):
    reason: str = Field(..., min_length=5, max_length=1000)


@router.post("/{complaint_id}/accept", response_model=ComplaintOut)
def accept_complaint(
    complaint_id: int,
    payload: AcceptRejectPayload,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("officer", "admin")),
):
    comp = (
        db.query(Complaint)
        .options(joinedload(Complaint.citizen))
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    _assert_officer_access(current_user, comp)

    if comp.status in ("Resolved", "Rejected", "RESOLVED_PENDING_VERIFICATION"):
        raise HTTPException(status_code=400, detail=f"Cannot accept complaint in '{comp.status}' state.")

    old_status = comp.status
    comp.status = "Accepted"
    if current_user.role == "officer" and not comp.assigned_officer_id:
        comp.assigned_officer_id = current_user.id
    note = payload.remarks.strip() if payload.remarks else "Accepted by department officer for action."
    comp.remarks = note

    db.add(
        ComplaintAssignment(
            complaint_id=comp.id,
            department_id=comp.department_id,
            officer_id=comp.assigned_officer_id,
            assigned_by_id=current_user.id,
            status="ACCEPTED",
            notes=note,
            responded_at=datetime.now(timezone.utc),
        )
    )
    db.add(
        ComplaintStatusHistory(
            complaint_id=comp.id,
            old_status=old_status,
            new_status="Accepted",
            changed_by_id=current_user.id,
            remarks=note,
        )
    )
    if comp.citizen:
        create_notification(
            db=db,
            user=comp.citizen,
            title=f"Assignment Accepted ({comp.tracking_id})",
            message=f"{current_user.full_name} accepted your complaint '{comp.title}'.",
            notif_type="status_update",
            complaint_id=comp.id,
        )
    record_audit_log(
        db,
        action="COMPLAINT_ACCEPTED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=note,
        actor=current_user,
        request=request,
    )
    db.commit()
    return _serialize_complaint(_load_full_complaint(db, comp.id), db=db, current_user=current_user)


@router.post("/{complaint_id}/reject", response_model=ComplaintOut)
def reject_complaint(
    complaint_id: int,
    payload: RejectPayload,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("officer", "admin")),
):
    comp = (
        db.query(Complaint)
        .options(joinedload(Complaint.citizen))
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    _assert_officer_access(current_user, comp)

    old_status = comp.status
    reason = payload.reason.strip()
    comp.status = "Rejected"
    comp.rejection_reason = reason
    comp.remarks = reason

    db.add(
        ComplaintAssignment(
            complaint_id=comp.id,
            department_id=comp.department_id,
            officer_id=current_user.id,
            assigned_by_id=current_user.id,
            status="REJECTED",
            notes=reason,
            responded_at=datetime.now(timezone.utc),
        )
    )
    db.add(
        ComplaintStatusHistory(
            complaint_id=comp.id,
            old_status=old_status,
            new_status="Rejected",
            changed_by_id=current_user.id,
            remarks=f"Rejected: {reason}",
        )
    )
    if comp.citizen:
        create_notification(
            db=db,
            user=comp.citizen,
            title=f"Complaint Rejected ({comp.tracking_id})",
            message=f"Reason: {reason}",
            notif_type="warning",
            complaint_id=comp.id,
        )
    record_audit_log(
        db,
        action="COMPLAINT_REJECTED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=reason,
        actor=current_user,
        request=request,
    )
    db.commit()
    return _serialize_complaint(_load_full_complaint(db, comp.id), db=db, current_user=current_user)


@router.post("/{complaint_id}/request-reassignment")
def request_department_reassignment(
    complaint_id: int,
    payload: ReassignRequestPayload,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("officer", "admin")),
):
    comp = (
        db.query(Complaint)
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    _assert_officer_access(current_user, comp)

    note = f"Reassignment requested: {payload.reason.strip()}"
    db.add(
        ComplaintStatusHistory(
            complaint_id=comp.id,
            old_status=comp.status,
            new_status=comp.status,
            changed_by_id=current_user.id,
            remarks=note,
        )
    )
    notify_admins(
        db,
        title=f"Reassignment Requested ({comp.tracking_id})",
        message=f"{current_user.full_name}: {payload.reason.strip()}",
        notif_type="warning",
        complaint_id=comp.id,
    )
    record_audit_log(
        db,
        action="REASSIGNMENT_REQUESTED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=note,
        actor=current_user,
        request=request,
    )
    db.commit()
    return {"status": "ok", "message": "Reassignment request sent to Super Administrators."}


@router.post("/{complaint_id}/resolve", response_model=ComplaintOut)
async def resolve_complaint_with_proof(
    complaint_id: int,
    request: Request,
    resolution_notes: str = Form(..., min_length=5, max_length=1500),
    resolution_image: Optional[UploadFile] = File(default=None),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("officer", "admin")),
):
    comp = (
        db.query(Complaint)
        .options(joinedload(Complaint.citizen))
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    _assert_officer_access(current_user, comp)

    saved_res_image: Optional[str] = comp.resolution_image_path
    if resolution_image is not None and resolution_image.filename:
        raw = await resolution_image.read()
        try:
            ext, valid_bytes = validate_image_upload(
                resolution_image.filename,
                resolution_image.content_type or "",
                raw,
                max_mb=settings.MAX_UPLOAD_SIZE_MB,
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))
        fname = f"res_{uuid.uuid4().hex}{ext}"
        (settings.upload_path / fname).write_bytes(valid_bytes)
        saved_res_image = f"/uploads/{fname}"

        db.add(
            ComplaintMedia(
                complaint_id=comp.id,
                media_type="resolution",
                file_path=saved_res_image,
                original_filename=resolution_image.filename[:200],
                mime_type=resolution_image.content_type,
                file_size_bytes=len(valid_bytes),
                uploaded_by_id=current_user.id,
            )
        )

    if not saved_res_image:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="After-repair photographic resolution evidence is required.",
        )

    old_status = comp.status
    comp.status = "RESOLVED_PENDING_VERIFICATION"
    comp.resolution_notes = resolution_notes.strip()
    comp.remarks = resolution_notes.strip()
    comp.resolution_image_path = saved_res_image
    comp.citizen_confirmed_resolution = None

    db.add(
        ComplaintStatusHistory(
            complaint_id=comp.id,
            old_status=old_status,
            new_status="RESOLVED_PENDING_VERIFICATION",
            changed_by_id=current_user.id,
            remarks=comp.resolution_notes,
        )
    )
    if comp.citizen:
        create_notification(
            db=db,
            user=comp.citizen,
            title=f"Resolution Pending Your Verification ({comp.tracking_id})",
            message=f"Department uploaded repair proof for '{comp.title}'. Please confirm or reopen if unresolved.",
            notif_type="success",
            complaint_id=comp.id,
        )
    record_audit_log(
        db,
        action="COMPLAINT_MARKED_PENDING_VERIFICATION",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=comp.resolution_notes,
        actor=current_user,
        request=request,
    )
    db.commit()
    return _serialize_complaint(_load_full_complaint(db, comp.id), db=db, current_user=current_user)


@router.post("/{complaint_id}/feedback", response_model=ComplaintOut)
def submit_citizen_resolution_feedback(
    complaint_id: int,
    payload: ComplaintFeedbackRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = (
        db.query(Complaint)
        .options(joinedload(Complaint.assigned_officer))
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    if current_user.role == "citizen" and comp.citizen_id != current_user.id:
        raise HTTPException(status_code=403, detail="Only the reporting citizen can verify resolution.")
    if comp.status not in ("Resolved", "RESOLVED_PENDING_VERIFICATION"):
        raise HTTPException(
            status_code=400,
            detail="Verification is available when complaint is Resolved or Pending Verification.",
        )

    comp.citizen_confirmed_resolution = payload.confirmed
    if payload.rating is not None:
        comp.citizen_rating = payload.rating
    if payload.feedback is not None:
        comp.citizen_feedback = payload.feedback.strip() or None

    db.add(
        ComplaintVerification(
            complaint_id=comp.id,
            verified_by_id=current_user.id,
            confirmed=payload.confirmed,
            rating=payload.rating,
            feedback=comp.citizen_feedback,
            reopen_reason=payload.reopen_reason.strip() if payload.reopen_reason else None,
        )
    )

    old_status = comp.status
    if payload.confirmed:
        comp.status = "Resolved"
        if not comp.resolved_at:
            comp.resolved_at = datetime.now(timezone.utc)
        if old_status != "Resolved":
            db.add(
                ComplaintStatusHistory(
                    complaint_id=comp.id,
                    old_status=old_status,
                    new_status="Resolved",
                    changed_by_id=current_user.id,
                    remarks="Citizen confirmed resolution.",
                )
            )
        record_audit_log(
            db,
            action="RESOLUTION_CONFIRMED",
            target_type="complaint",
            target_id=comp.tracking_id,
            details=f"Rating={payload.rating}",
            actor=current_user,
            request=request,
        )
    else:
        reason = (payload.reopen_reason or payload.feedback or "Citizen reported issue remains unresolved.").strip()
        comp.status = "Reopened"
        comp.resolved_at = None
        comp.reopen_count = (comp.reopen_count or 0) + 1
        comp.remarks = f"Reopened: {reason}"

        db.add(
            ComplaintStatusHistory(
                complaint_id=comp.id,
                old_status=old_status,
                new_status="Reopened",
                changed_by_id=current_user.id,
                remarks=reason,
            )
        )
        if comp.assigned_officer:
            create_notification(
                db=db,
                user=comp.assigned_officer,
                title=f"Complaint Reopened ({comp.tracking_id})",
                message=f"Citizen reported issue remains unresolved: {reason}",
                notif_type="warning",
                complaint_id=comp.id,
            )
        notify_admins(
            db,
            title=f"Reopened Complaint Alert ({comp.tracking_id})",
            message=f"Complaint '{comp.title}' reopened by citizen: {reason}",
            notif_type="warning",
            complaint_id=comp.id,
        )
        record_audit_log(
            db,
            action="COMPLAINT_REOPENED",
            target_type="complaint",
            target_id=comp.tracking_id,
            details=reason,
            actor=current_user,
            request=request,
        )

    db.commit()
    return _serialize_complaint(_load_full_complaint(db, comp.id), db=db, current_user=current_user)


@router.patch("/{complaint_id}/status", response_model=ComplaintOut)
def update_complaint_status(
    complaint_id: int,
    payload: ComplaintStatusUpdate,
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_roles("officer", "admin")),
):
    comp = (
        db.query(Complaint)
        .options(joinedload(Complaint.citizen), joinedload(Complaint.department))
        .filter(Complaint.id == complaint_id, Complaint.is_deleted.is_(False))
        .first()
    )
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    _assert_officer_access(current_user, comp)

    old_status = comp.status
    if payload.status != old_status:
        allowed = ALLOWED_STATUS_TRANSITIONS.get(old_status, set())
        if payload.status not in allowed and current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Invalid status transition from '{old_status}' to '{payload.status}'.",
            )

    if payload.status == "Rejected" and not (payload.rejection_reason or payload.remarks):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="A rejection reason or remark is required when rejecting a complaint.",
        )

    old_dept_id = comp.department_id
    comp.status = payload.status

    if payload.priority is not None:
        comp.priority = payload.priority

    if payload.department_id is not None and payload.department_id != old_dept_id:
        if current_user.role != "admin":
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Only Super Admins can reassign complaints across departments.",
            )
        target_dept = db.query(Department).filter(Department.id == payload.department_id).first()
        if not target_dept:
            raise HTTPException(status_code=404, detail="Target department not found.")
        comp.department_id = target_dept.id
        sla_hours, sla_due_at = compute_sla_target(target_dept, comp.priority, comp.created_at)
        comp.sla_hours = sla_hours
        comp.sla_due_at = sla_due_at
        db.add(
            ComplaintAssignment(
                complaint_id=comp.id,
                department_id=target_dept.id,
                officer_id=payload.assigned_officer_id if payload.assigned_officer_id else None,
                assigned_by_id=current_user.id,
                status="REASSIGNED",
                notes=payload.remarks or f"Reassigned to {target_dept.name}",
            )
        )

    if payload.assigned_officer_id is not None:
        comp.assigned_officer_id = payload.assigned_officer_id if payload.assigned_officer_id > 0 else None
        if comp.assigned_officer_id:
            officer = db.query(User).filter(User.id == comp.assigned_officer_id).first()
            if officer and officer.id != current_user.id:
                create_notification(
                    db=db,
                    user=officer,
                    title=f"Complaint Assigned ({comp.tracking_id})",
                    message=f"'{comp.title}' has been assigned to you.",
                    notif_type="info",
                    complaint_id=comp.id,
                )
    elif current_user.role == "officer" and not comp.assigned_officer_id:
        comp.assigned_officer_id = current_user.id

    if payload.rejection_reason:
        comp.rejection_reason = payload.rejection_reason.strip()
    if payload.remarks is not None:
        comp.remarks = payload.remarks.strip() or comp.remarks

    if payload.status == "Resolved":
        comp.resolved_at = datetime.now(timezone.utc)
        if payload.remarks:
            comp.resolution_notes = payload.remarks.strip()
    elif old_status == "Resolved" and payload.status != "Resolved":
        comp.resolved_at = None
        if payload.status == "Reopened":
            comp.reopen_count = (comp.reopen_count or 0) + 1

    history_remark = payload.remarks or payload.rejection_reason or f"Status updated from {old_status} to {payload.status}."
    if old_dept_id != comp.department_id:
        history_remark = f"Reassigned department. {history_remark}"

    db.add(
        ComplaintStatusHistory(
            complaint_id=comp.id,
            old_status=old_status,
            new_status=payload.status,
            changed_by_id=current_user.id,
            remarks=history_remark,
        )
    )

    if comp.citizen:
        create_notification(
            db=db,
            user=comp.citizen,
            title=f"Status Update: {comp.tracking_id} is {payload.status}",
            message=history_remark,
            notif_type="success" if payload.status == "Resolved" else "status_update",
            complaint_id=comp.id,
        )

    record_audit_log(
        db,
        action="COMPLAINT_STATUS_UPDATED",
        target_type="complaint",
        target_id=comp.tracking_id,
        details=f"{old_status} -> {payload.status} | {history_remark}",
        actor=current_user,
        request=request,
    )
    db.commit()
    return _serialize_complaint(_load_full_complaint(db, comp.id), db=db, current_user=current_user)
