import math
from datetime import datetime, timedelta, timezone
from difflib import SequenceMatcher
from typing import List

from sqlalchemy.orm import Session

from app.models.complaint import Complaint
from app.schemas.complaint import DuplicateCheckResponse, DuplicateMatch, LEGACY_CATEGORY_ALIASES


def haversine_meters(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    earth_radius_m = 6371000.0
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lon2 - lon1)

    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    c = 2.0 * math.atan2(math.sqrt(a), math.sqrt(1.0 - a))
    return earth_radius_m * c


def text_similarity(text_a: str, text_b: str) -> float:
    a = " ".join(text_a.lower().split())
    b = " ".join(text_b.lower().split())
    if not a or not b:
        return 0.0
    seq_ratio = SequenceMatcher(None, a, b).ratio()
    tokens_a = set(a.split())
    tokens_b = set(b.split())
    jaccard = len(tokens_a & tokens_b) / max(1, len(tokens_a | tokens_b))
    return round(max(seq_ratio, jaccard), 2)


def _normalize_category(cat: str) -> str:
    return LEGACY_CATEGORY_ALIASES.get(cat, cat).lower()


def detect_potential_duplicates(
    db: Session,
    category: str,
    title: str,
    description: str,
    latitude: float,
    longitude: float,
    radius_meters: float = 300.0,
) -> DuplicateCheckResponse:
    cutoff = datetime.now(timezone.utc) - timedelta(days=30)
    recent_complaints: List[Complaint] = (
        db.query(Complaint)
        .filter(
            Complaint.is_deleted.is_(False),
            Complaint.created_at >= cutoff,
            Complaint.status.notin_(["Resolved", "Rejected"]),
        )
        .order_by(Complaint.created_at.desc())
        .limit(120)
        .all()
    )

    matches: List[DuplicateMatch] = []
    combined_input = f"{title} {description}".strip()
    norm_input_cat = _normalize_category(category)

    for comp in recent_complaints:
        distance = haversine_meters(latitude, longitude, comp.latitude, comp.longitude)
        same_category = _normalize_category(comp.category) == norm_input_cat
        sim = text_similarity(combined_input, f"{comp.title} {comp.description}")

        if distance <= radius_meters and (same_category or sim >= 0.42):
            matches.append(
                DuplicateMatch(
                    id=comp.id,
                    tracking_id=comp.tracking_id,
                    title=comp.title,
                    category=comp.category,
                    status=comp.status,
                    upvote_count=comp.upvote_count or 0,
                    distance_meters=round(distance, 1),
                    similarity_score=sim,
                    ward_area=comp.ward_area,
                )
            )
        elif same_category and sim >= 0.65 and distance <= 1200:
            matches.append(
                DuplicateMatch(
                    id=comp.id,
                    tracking_id=comp.tracking_id,
                    title=comp.title,
                    category=comp.category,
                    status=comp.status,
                    upvote_count=comp.upvote_count or 0,
                    distance_meters=round(distance, 1),
                    similarity_score=sim,
                    ward_area=comp.ward_area,
                )
            )

    matches.sort(key=lambda m: (m.distance_meters, -m.similarity_score))
    top_matches = matches[:3]

    if top_matches:
        top = top_matches[0]
        return DuplicateCheckResponse(
            is_potential_duplicate=True,
            reason=(
                f"Possible duplicate detected near this location ({top.distance_meters}m away, "
                f"Tracking ID {top.tracking_id}). You can support the existing complaint or submit separately if distinct."
            ),
            matches=top_matches,
        )

    return DuplicateCheckResponse(
        is_potential_duplicate=False,
        reason="No recent nearby duplicate complaints detected.",
        matches=[],
    )
