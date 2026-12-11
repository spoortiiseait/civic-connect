from typing import Optional

from fastapi import APIRouter, Depends, File, Form, HTTPException, UploadFile, status
from sqlalchemy.orm import Session

from app.api.deps import get_current_user
from app.core.config import settings
from app.core.database import get_db
from app.core.rate_limit import rate_limit
from app.core.upload_security import validate_image_upload
from app.models.complaint import Complaint
from app.models.user import User
from app.schemas.ai import AIAnalysisResult
from app.services.ai_service import (
    analyze_civic_issue,
    background_enrich_complaint_ai,
    yolo_bridge,
)

router = APIRouter(prefix="/ai", tags=["AI Civic Issue Analysis"])


@router.get("/status")
def get_ai_engine_status():
    return {
        **yolo_bridge.get_status(),
        "gemini_configured": bool(settings.GEMINI_API_KEY.strip()),
    }


@router.post("/analyze", response_model=AIAnalysisResult)
async def analyze_issue_endpoint(
    image: Optional[UploadFile] = File(default=None),
    title: str = Form(default=""),
    description: str = Form(default=""),
    selected_category: Optional[str] = Form(default=None),
    _: None = Depends(rate_limit(max_requests=30, window_seconds=60, scope="ai_analyze")),
):
    image_bytes: Optional[bytes] = None
    if image is not None and image.filename:
        raw = await image.read()
        try:
            _, image_bytes = validate_image_upload(
                image.filename,
                image.content_type or "",
                raw,
                max_mb=settings.MAX_UPLOAD_SIZE_MB,
            )
        except ValueError as exc:
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))

    try:
        return analyze_civic_issue(
            image_bytes=image_bytes,
            title=title,
            description=description,
            selected_category=selected_category,
        )
    except ValueError as exc:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=str(exc))


@router.post("/retry/{complaint_id}")
def retry_complaint_ai(
    complaint_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
    if not comp:
        raise HTTPException(status_code=404, detail="Complaint not found.")
    if current_user.role == "citizen" and comp.citizen_id != current_user.id:
        raise HTTPException(status_code=403, detail="Access denied.")

    background_enrich_complaint_ai(comp.id, comp.image_path)
    return {"status": "ok", "complaint_id": comp.id, "tracking_id": comp.tracking_id}
