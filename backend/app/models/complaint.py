from datetime import datetime, timezone
from typing import List, Optional

from sqlalchemy import Boolean, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class Complaint(Base):
    __tablename__ = "complaints"

    id: Mapped[int] = mapped_column(primary_key=True, index=True)
    tracking_id: Mapped[str] = mapped_column(String(30), unique=True, nullable=False, index=True)

    citizen_id: Mapped[int] = mapped_column(
        ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True
    )
    department_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("departments.id", ondelete="SET NULL"), nullable=True, index=True
    )
    assigned_officer_id: Mapped[Optional[int]] = mapped_column(
        ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True
    )

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    description: Mapped[str] = mapped_column(Text, nullable=False)
    category: Mapped[str] = mapped_column(String(100), nullable=False, index=True)

    # Voice & multilingual provenance
    original_text: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    voice_input_used: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    input_language: Mapped[str] = mapped_column(String(10), default="en", nullable=False)

    status: Mapped[str] = mapped_column(String(40), default="Submitted", nullable=False, index=True)
    priority: Mapped[str] = mapped_column(String(30), default="Medium", nullable=False, index=True)
    severity_score: Mapped[float] = mapped_column(Float, default=50.0, nullable=False)

    latitude: Mapped[float] = mapped_column(Float, nullable=False)
    longitude: Mapped[float] = mapped_column(Float, nullable=False)
    address: Mapped[str] = mapped_column(String(300), nullable=False)
    ward_area: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)

    image_path: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)

    # AI / Analysis Metadata
    ai_predicted_category: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    ai_confidence: Mapped[Optional[float]] = mapped_column(Float, nullable=True)
    ai_severity: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    ai_priority: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    ai_is_demo_prediction: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    ai_analysis_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    # Duplicate & Community Support
    duplicate_warning: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    potential_duplicate_of: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    upvote_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)

    # SLA & Escalation
    sla_hours: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    sla_due_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    # Resolution Verification, Feedback & Rejection
    resolution_image_path: Mapped[Optional[str]] = mapped_column(String(300), nullable=True)
    resolution_notes: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    citizen_confirmed_resolution: Mapped[Optional[bool]] = mapped_column(Boolean, nullable=True)
    citizen_rating: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    citizen_feedback: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    reopen_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    rejection_reason: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    incident_date: Mapped[Optional[str]] = mapped_column(String(30), nullable=True)
    remarks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)

    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utc_now, nullable=False, index=True)
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=utc_now, onupdate=utc_now, nullable=False
    )
    resolved_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    is_deleted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False, index=True)
    deleted_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)

    citizen: Mapped["User"] = relationship(
        "User", back_populates="submitted_complaints", foreign_keys=[citizen_id]
    )
    assigned_officer: Mapped[Optional["User"]] = relationship(
        "User", back_populates="assigned_complaints", foreign_keys=[assigned_officer_id]
    )
    department: Mapped[Optional["Department"]] = relationship("Department", back_populates="complaints")
    status_history: Mapped[List["ComplaintStatusHistory"]] = relationship(
        "ComplaintStatusHistory",
        back_populates="complaint",
        cascade="all, delete-orphan",
        order_by="ComplaintStatusHistory.created_at.asc()",
    )
    supports: Mapped[List["ComplaintSupport"]] = relationship(
        "ComplaintSupport",
        back_populates="complaint",
        cascade="all, delete-orphan",
    )
