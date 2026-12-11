from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, Field

COMPLAINT_CATEGORIES = [
    "Potholes and road damage",
    "Garbage accumulation",
    "Broken streetlights",
    "Drainage problems",
    "Water leakage",
    "Waterlogging",
    "Sanitation problems",
    "Damaged footpaths",
    "Other public infrastructure problems",
]

LEGACY_CATEGORY_ALIASES = {
    "Potholes": "Potholes and road damage",
    "Other public infrastructure issues": "Other public infrastructure problems",
}

ALL_ACCEPTED_CATEGORIES = COMPLAINT_CATEGORIES + list(LEGACY_CATEGORY_ALIASES.keys())

COMPLAINT_STATUSES = [
    "Submitted",
    "Reviewed",
    "Verified",
    "Assigned",
    "Accepted",
    "In Progress",
    "RESOLVED_PENDING_VERIFICATION",
    "Resolved",
    "Reopened",
    "Rejected",
    "ESCALATED",
]

PRIORITY_LEVELS = ["Low", "Medium", "High", "Critical"]


class StatusHistoryOut(BaseModel):
    id: int
    old_status: Optional[str] = None
    new_status: str
    changed_by_id: Optional[int] = None
    changed_by_name: Optional[str] = None
    remarks: Optional[str] = None
    created_at: datetime


class PublicStatusHistoryOut(BaseModel):
    old_status: Optional[str] = None
    new_status: str
    remarks: Optional[str] = None
    created_at: datetime


class MediaOut(BaseModel):
    id: int
    media_type: str
    file_path: str
    original_filename: Optional[str] = None
    mime_type: Optional[str] = None
    file_size_bytes: Optional[int] = None
    created_at: datetime


class CommentOut(BaseModel):
    id: int
    complaint_id: int
    user_id: int
    author_name: Optional[str] = None
    author_role: Optional[str] = None
    content: str
    is_internal: bool = False
    created_at: datetime


class CommentCreate(BaseModel):
    content: str = Field(..., min_length=2, max_length=1500)
    is_internal: bool = False


class FlagRequest(BaseModel):
    reason: str = Field(default="Inappropriate content", min_length=3, max_length=120)
    details: Optional[str] = Field(default=None, max_length=500)


class ReassignRequestPayload(BaseModel):
    reason: str = Field(..., min_length=5, max_length=1000)
    suggested_department_id: Optional[int] = None


class ComplaintStatusUpdate(BaseModel):
    status: Literal[
        "Submitted",
        "Reviewed",
        "Verified",
        "Assigned",
        "Accepted",
        "In Progress",
        "RESOLVED_PENDING_VERIFICATION",
        "Resolved",
        "Reopened",
        "Rejected",
        "ESCALATED",
    ]
    priority: Optional[Literal["Low", "Medium", "High", "Critical"]] = None
    department_id: Optional[int] = None
    assigned_officer_id: Optional[int] = None
    remarks: Optional[str] = Field(default=None, max_length=1000)
    rejection_reason: Optional[str] = Field(default=None, max_length=1000)


class ComplaintFeedbackRequest(BaseModel):
    confirmed: bool
    rating: Optional[int] = Field(default=None, ge=1, le=5)
    feedback: Optional[str] = Field(default=None, max_length=1000)
    reopen_reason: Optional[str] = Field(default=None, max_length=1000)


class DuplicateCheckRequest(BaseModel):
    category: str
    title: str = ""
    description: str = ""
    latitude: float
    longitude: float


class DuplicateMatch(BaseModel):
    id: int
    tracking_id: str
    title: str
    category: str
    status: str
    upvote_count: int = 0
    distance_meters: float
    similarity_score: float
    ward_area: Optional[str] = None


class DuplicateCheckResponse(BaseModel):
    is_potential_duplicate: bool
    reason: str
    matches: List[DuplicateMatch] = []


class ComplaintOut(BaseModel):
    id: int
    tracking_id: str
    citizen_id: int
    citizen_name: Optional[str] = None
    department_id: Optional[int] = None
    department_name: Optional[str] = None
    assigned_officer_id: Optional[int] = None
    assigned_officer_name: Optional[str] = None
    title: str
    description: str
    category: str
    original_text: Optional[str] = None
    voice_input_used: bool = False
    input_language: str = "en"
    status: str
    priority: str
    severity_score: float
    latitude: float
    longitude: float
    address: str
    ward_area: Optional[str] = None
    image_path: Optional[str] = None
    media: List[MediaOut] = []
    ai_predicted_category: Optional[str] = None
    ai_confidence: Optional[float] = None
    ai_severity: Optional[str] = None
    ai_priority: Optional[str] = None
    ai_is_demo_prediction: bool = True
    ai_analysis_notes: Optional[str] = None
    duplicate_warning: bool = False
    potential_duplicate_of: Optional[str] = None
    upvote_count: int = 0
    sla_hours: Optional[int] = None
    sla_due_at: Optional[datetime] = None
    is_overdue: bool = False
    escalation_level: int = 0
    resolution_image_path: Optional[str] = None
    resolution_notes: Optional[str] = None
    citizen_confirmed_resolution: Optional[bool] = None
    citizen_rating: Optional[int] = None
    citizen_feedback: Optional[str] = None
    reopen_count: int = 0
    rejection_reason: Optional[str] = None
    incident_date: Optional[str] = None
    remarks: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
    is_owner: bool = False
    status_history: List[StatusHistoryOut] = []


class PublicComplaintTrackOut(BaseModel):
    """Sanitized public tracking response omitting citizen IDs, personal names, and internal notes."""

    id: Optional[int] = None
    tracking_id: str
    title: str
    category: str
    status: str
    priority: str
    department_name: Optional[str] = None
    ward_area: Optional[str] = None
    public_location: str
    latitude: float
    longitude: float
    image_path: Optional[str] = None
    media: List[MediaOut] = []
    resolution_image_path: Optional[str] = None
    resolution_notes: Optional[str] = None
    upvote_count: int = 0
    sla_hours: Optional[int] = None
    sla_due_at: Optional[datetime] = None
    is_overdue: bool = False
    incident_date: Optional[str] = None
    created_at: datetime
    updated_at: datetime
    resolved_at: Optional[datetime] = None
    is_owner: bool = False
    status_history: List[PublicStatusHistoryOut] = []
