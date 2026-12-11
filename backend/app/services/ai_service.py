import json
from pathlib import Path
from typing import Optional, Tuple

import cv2
import numpy as np
from sqlalchemy.orm import Session

from ai_pipeline.inference import yolo_detector
from app.core.database import SessionLocal
from app.models.ai_analysis_result import AIAnalysisResultRecord
from app.models.complaint import Complaint
from app.schemas.ai import AIAnalysisResult, DetectionBox, VisualMetrics
from app.services.department_service import suggest_department_name
from app.services.gemini_service import analyze_with_gemini, enforce_safety_priority_floor

KEYWORD_HINTS = {
    "Potholes and road damage": [
        "pothole", "crater", "asphalt", "tar", "road hole", "bumpy", "pit", "road damage", "crack", "road",
    ],
    "Garbage accumulation": [
        "garbage", "trash", "waste", "dump", "litter", "plastic", "rubbish", "bin", "debris",
    ],
    "Broken streetlights": [
        "streetlight", "street light", "lamp", "dark", "bulb", "pole", "lighting",
    ],
    "Drainage problems": [
        "drain", "drainage", "gutter", "clog", "overflow", "manhole", "sewer", "stormwater",
    ],
    "Water leakage": [
        "pipe", "leak", "leakage", "burst", "tap", "pipeline", "valve",
    ],
    "Waterlogging": [
        "waterlogging", "water logging", "flood", "flooded", "submerged", "stagnant water", "puddle",
    ],
    "Sanitation problems": [
        "sanitation", "hygiene", "toilet", "stink", "dirty", "mosquito", "sewage",
    ],
    "Damaged footpaths": [
        "footpath", "sidewalk", "pavement", "slab", "tile", "walkway", "pedestrian",
    ],
}

yolo_bridge = yolo_detector


def _extract_visual_metrics(image_bytes: bytes) -> Tuple[VisualMetrics, np.ndarray]:
    np_arr = np.frombuffer(image_bytes, dtype=np.uint8)
    img = cv2.imdecode(np_arr, cv2.IMREAD_COLOR)
    if img is None:
        raise ValueError("Unable to decode uploaded image with OpenCV.")

    height, width = img.shape[:2]
    scale = min(1.0, 640.0 / max(width, height))
    resized = cv2.resize(img, (max(1, int(width * scale)), max(1, int(height * scale))))
    rh, _ = resized.shape[:2]

    gray = cv2.cvtColor(resized, cv2.COLOR_BGR2GRAY)
    hsv = cv2.cvtColor(resized, cv2.COLOR_BGR2HSV)

    mean_brightness = float(np.mean(gray))
    contrast_std = float(np.std(gray))
    edges = cv2.Canny(gray, 70, 170)
    edge_density = float(np.mean(edges > 0))

    roi_y = int(rh * 0.32)
    ground_gray = gray[roi_y:, :]
    ground_hsv = hsv[roi_y:, :]

    lap = cv2.Laplacian(ground_gray, cv2.CV_64F)
    road_texture_roughness = float(np.var(lap))

    blurred = cv2.GaussianBlur(ground_gray, (7, 7), 0)
    thresh = cv2.adaptiveThreshold(
        blurred, 255, cv2.ADAPTIVE_THRESH_MEAN_C, cv2.THRESH_BINARY_INV, 35, 12
    )
    contours, _ = cv2.findContours(thresh, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)
    ground_area = float(max(1, ground_gray.shape[0] * ground_gray.shape[1]))
    cavity_area = 0.0
    cavity_contrast_hits = 0
    for cnt in contours:
        area = cv2.contourArea(cnt)
        if 0.008 * ground_area <= area <= 0.45 * ground_area:
            x, y, bw, bh = cv2.boundingRect(cnt)
            aspect = bw / max(1.0, float(bh))
            if 0.35 <= aspect <= 4.5:
                cavity_area += area
                patch = ground_gray[y : y + bh, x : x + bw]
                if np.mean(patch) + 12.0 < float(np.mean(ground_gray)):
                    cavity_contrast_hits += 1
    dark_depression_score = min(1.0, (cavity_area / ground_area) * 2.5 + cavity_contrast_hits * 0.14)

    local_mean = cv2.blur(ground_gray.astype(np.float32), (15, 15))
    local_sq_mean = cv2.blur((ground_gray.astype(np.float32) ** 2), (15, 15))
    local_var = np.maximum(0.0, local_sq_mean - local_mean ** 2)
    smooth_reflective = (local_var < 85.0) & (ground_gray > 95)
    specular_smoothness_score = float(np.mean(smooth_reflective))

    v_channel = ground_hsv[:, :, 2]
    s_channel = ground_hsv[:, :, 1]
    h_channel = ground_hsv[:, :, 0]

    dark_surface_ratio = float(np.mean((v_channel < 90) & (s_channel < 75)))
    warm_light_ratio = float(np.mean(((hsv[:, :, 0] >= 10) & (hsv[:, :, 0] <= 35)) & (hsv[:, :, 2] > 160)))
    clutter_hue_ratio = float(np.mean(((h_channel >= 15) & (h_channel <= 85)) & (s_channel > 60)))
    water_hue_ratio = float(np.mean(((h_channel >= 85) & (h_channel <= 130)) & (s_channel > 45)))

    metrics = VisualMetrics(
        width=int(width),
        height=int(height),
        mean_brightness=round(mean_brightness, 2),
        contrast_std=round(contrast_std, 2),
        edge_density=round(edge_density, 4),
        road_texture_roughness=round(road_texture_roughness, 2),
        dark_depression_score=round(dark_depression_score, 4),
        specular_smoothness_score=round(specular_smoothness_score, 4),
        dark_surface_ratio=round(dark_surface_ratio, 4),
        warm_light_ratio=round(warm_light_ratio, 4),
        clutter_hue_ratio=round(clutter_hue_ratio, 4),
        water_hue_ratio=round(water_hue_ratio, 4),
    )
    return metrics, resized


def analyze_civic_issue(
    image_bytes: Optional[bytes] = None,
    title: str = "",
    description: str = "",
    selected_category: Optional[str] = None,
) -> AIAnalysisResult:
    """
    Multi-tier AI analysis:
    1) Trained YOLOv8n object detection when genuine weights exist.
    2) Google Gemini API text analysis when GEMINI_API_KEY is configured.
    3) OpenCV spatial/texture + deterministic rule-based fallback.
    """
    reasoning = []
    metrics: Optional[VisualMetrics] = None
    bgr_img: Optional[np.ndarray] = None
    detections_out = []
    text_blob = f"{title} {description}".strip()

    if image_bytes:
        metrics, bgr_img = _extract_visual_metrics(image_bytes)
        reasoning.append(
            f"OpenCV inspected {metrics.width}x{metrics.height}px image "
            f"(roughness={metrics.road_texture_roughness}, cavity_score={metrics.dark_depression_score:.2f}, "
            f"specular={metrics.specular_smoothness_score:.2f})."
        )

        if yolo_detector.weights_loaded and bgr_img is not None:
            raw_dets = yolo_detector.predict(bgr_img)
            detections_out = [DetectionBox(**d) for d in raw_dets]
            if detections_out:
                top_det = detections_out[0]
                sev_score = round(min(96.0, max(35.0, 50.0 + top_det.confidence * 35.0)), 1)
                sev_label = "Critical" if sev_score >= 82 else "High" if sev_score >= 66 else "Medium"
                sev_label, floor_triggered = enforce_safety_priority_floor(text_blob, sev_label)
                if floor_triggered:
                    reasoning.append("Deterministic safety rule elevated minimum priority due to hazard indicators.")
                reasoning.append(
                    f"Trained YOLOv8n detected '{top_det.class_name}' (confidence {top_det.confidence:.2f})."
                )
                return AIAnalysisResult(
                    predicted_category=top_det.class_name,
                    confidence=round(top_det.confidence, 2),
                    preliminary_score=round(top_det.confidence, 2),
                    uncertain=top_det.confidence < 0.50,
                    alternative_category=detections_out[1].class_name if len(detections_out) > 1 else None,
                    severity=sev_label,
                    severity_score=sev_score,
                    suggested_priority=sev_label,
                    suggested_department=suggest_department_name(top_det.class_name),
                    detection_source="trained_yolo",
                    is_preliminary=False,
                    is_demo_prediction=False,
                    yolo_weights_loaded=True,
                    engine_mode=f"Trained YOLOv8n ({yolo_detector.backend})",
                    disclaimer="Trained YOLOv8n object detection result. Confirm category before submission.",
                    reasoning=reasoning,
                    detections=detections_out,
                    visual_metrics=metrics,
                    architecture_note="Active YOLOv8n weights loaded.",
                )

    # Check Google Gemini API if text is provided and key is configured
    gemini_res = analyze_with_gemini(title, description, selected_category) if text_blob else None
    if gemini_res:
        prio, floor_triggered = enforce_safety_priority_floor(text_blob, gemini_res["priority"])
        if floor_triggered:
            reasoning.append("Deterministic safety rule elevated minimum priority due to hazard keywords.")
        reasoning.append(f"Gemini analysis: {gemini_res.get('explanation') or gemini_res.get('summary')}")
        sev_score = {"Critical": 88.0, "High": 74.0, "Medium": 54.0, "Low": 32.0}.get(prio, 54.0)
        return AIAnalysisResult(
            predicted_category=gemini_res["category"],
            confidence=None,
            preliminary_score=0.78,
            uncertain=False,
            alternative_category=None,
            severity=prio,
            severity_score=sev_score,
            suggested_priority=prio,
            suggested_department=suggest_department_name(gemini_res["category"]),
            detection_source="gemini_llm",
            is_preliminary=False,
            is_demo_prediction=False,
            yolo_weights_loaded=yolo_detector.weights_loaded,
            engine_mode="Google Gemini Civic Analyzer",
            disclaimer="AI-assisted suggestion via Google Gemini. Review and confirm before submitting.",
            reasoning=reasoning,
            detections=[],
            visual_metrics=metrics,
            architecture_note="Gemini backend analysis active; local fallback ready.",
            extra={
                "summary": gemini_res.get("summary", ""),
                "recommended_action": gemini_res.get("recommended_action", ""),
            },
        )

    # Local OpenCV + deterministic rule-based fallback
    scores = {cat: 0.10 for cat in KEYWORD_HINTS}
    scores["Other public infrastructure problems"] = 0.08

    lower_blob = text_blob.lower()
    matched_text_cats = []
    for cat, keywords in KEYWORD_HINTS.items():
        hits = sum(1 for kw in keywords if kw in lower_blob)
        if hits > 0:
            scores[cat] += min(0.42, hits * 0.17)
            matched_text_cats.append(cat)

    if matched_text_cats:
        reasoning.append(f"Text keywords align with: {', '.join(matched_text_cats)}.")

    if metrics is not None:
        if metrics.dark_depression_score >= 0.22 and metrics.road_texture_roughness >= 120.0:
            scores["Potholes and road damage"] += 0.34
            scores["Damaged footpaths"] += 0.14
            reasoning.append("Dark depression contours with rough surface texture suggest pothole/road damage.")
        elif metrics.dark_surface_ratio > 0.24 and metrics.edge_density > 0.08:
            scores["Potholes and road damage"] += 0.28
            reasoning.append("Dark asphalt region with high fractured edge density suggests road surface damage.")

        if metrics.mean_brightness < 75 and metrics.warm_light_ratio > 0.03:
            scores["Broken streetlights"] += 0.34
            reasoning.append("Low ambient brightness with warm light hotspots suggests streetlight/night scene.")

        wet_pothole_guard = (metrics.dark_depression_score >= 0.24 and metrics.road_texture_roughness >= 180.0)
        if metrics.specular_smoothness_score >= 0.22 and not wet_pothole_guard:
            scores["Waterlogging"] += 0.30
            scores["Water leakage"] += 0.22
            scores["Drainage problems"] += 0.16
            reasoning.append("Large smooth specular horizontal surface indicates likely waterlogging or pooling.")
        elif metrics.water_hue_ratio > 0.14 and not wet_pothole_guard:
            scores["Water leakage"] += 0.24
            scores["Waterlogging"] += 0.20
            reasoning.append("Cool reflective surface region in ground ROI suggests possible water presence.")
        elif metrics.water_hue_ratio > 0.12 and wet_pothole_guard:
            scores["Potholes and road damage"] += 0.08
            scores["Waterlogging"] += 0.10
            reasoning.append("Cool reflection inside rough road cavity detected (possible water-filled pothole).")

        if metrics.clutter_hue_ratio > 0.24 and metrics.edge_density > 0.10:
            scores["Garbage accumulation"] += 0.28
            scores["Sanitation problems"] += 0.16
            reasoning.append("Irregular multi-hue clutter with dense edges indicates possible waste accumulation.")
    else:
        reasoning.append("No image provided; preliminary suggestion uses text context only.")

    if selected_category:
        normalized = "Potholes and road damage" if selected_category == "Potholes" else selected_category
        if normalized in scores:
            scores[normalized] += 0.12

    ranked = sorted(scores.items(), key=lambda kv: kv[1], reverse=True)
    best_category, best_score = ranked[0]
    second_category, second_score = ranked[1]
    margin = best_score - second_score

    uncertain = (margin < 0.08) or (best_score < 0.45)
    preliminary_score = round(min(0.85, max(0.30, best_score)), 2)

    if uncertain:
        reasoning.append(
            f"Preliminary visual cues are close between '{best_category}' and '{second_category}'. Citizen confirmation recommended."
        )

    severity_score = 44.0
    if metrics:
        severity_score += min(22.0, metrics.edge_density * 110.0)
        severity_score += min(12.0, metrics.contrast_std / 8.0)
        severity_score += min(10.0, metrics.dark_depression_score * 16.0)
    if any(w in lower_blob for w in ["urgent", "danger", "accident", "flood", "burst", "huge", "deep", "sparking", "broken", "blocked", "overflow"]):
        severity_score += 16.0
        reasoning.append("Urgency indicators in description raised estimated severity.")
    if best_category in ("Water leakage", "Waterlogging", "Drainage problems", "Broken streetlights", "Potholes and road damage"):
        severity_score += 5.0

    severity_score = round(min(96.0, max(20.0, severity_score)), 1)
    severity = (
        "Critical" if severity_score >= 82 else "High" if severity_score >= 66 else "Medium" if severity_score >= 42 else "Low"
    )
    severity, floor_triggered = enforce_safety_priority_floor(text_blob, severity)
    if floor_triggered:
        severity_score = max(severity_score, 72.0 if severity == "High" else 86.0)
        reasoning.append("Deterministic safety rule enforced minimum High/Critical priority.")

    return AIAnalysisResult(
        predicted_category=best_category,
        confidence=None,
        preliminary_score=preliminary_score,
        uncertain=uncertain,
        alternative_category=second_category if uncertain else None,
        severity=severity,
        severity_score=severity_score,
        suggested_priority=severity,
        suggested_department=suggest_department_name(best_category),
        detection_source="opencv_preliminary_heuristic",
        is_preliminary=True,
        is_demo_prediction=True,
        yolo_weights_loaded=False,
        engine_mode="Preliminary OpenCV Spatial/Texture Analyzer (Fallback)",
        disclaimer=(
            "Preliminary Analysis Only: Trained YOLOv8n weights / Gemini API are not active. "
            "Category suggestion uses local OpenCV heuristics and deterministic safety rules."
        ),
        reasoning=reasoning,
        detections=[],
        visual_metrics=metrics,
        architecture_note="YOLOv8n pipeline ready in backend/ai_pipeline/; Gemini adapter ready in backend/app/services/gemini_service.py.",
    )


def persist_ai_analysis_record(
    db: Session,
    complaint: Complaint,
    ai_res: AIAnalysisResult,
) -> AIAnalysisResultRecord:
    status_val = "COMPLETED" if ai_res.detection_source in ("trained_yolo", "gemini_llm") else "FALLBACK"
    record = AIAnalysisResultRecord(
        complaint_id=complaint.id,
        provider=ai_res.detection_source,
        predicted_category=ai_res.predicted_category,
        suggested_priority=ai_res.suggested_priority,
        severity_score=ai_res.severity_score,
        recommended_department=ai_res.suggested_department,
        confidence=ai_res.confidence if ai_res.confidence is not None else ai_res.preliminary_score,
        summary=(ai_res.extra or {}).get("summary") or f"{ai_res.engine_mode}: {ai_res.predicted_category}",
        explanation=" | ".join(ai_res.reasoning),
        raw_payload=json.dumps(ai_res.model_dump()),
        status=status_val,
    )
    db.add(record)
    return record


def background_enrich_complaint_ai(complaint_id: int, image_rel_path: Optional[str]) -> None:
    """Background worker task that safely updates AIAnalysisResultRecord without ever failing submission."""
    db = SessionLocal()
    try:
        comp = db.query(Complaint).filter(Complaint.id == complaint_id).first()
        if not comp:
            return
        img_bytes = None
        if image_rel_path:
            fname = Path(image_rel_path).name
            candidate = Path(comp.image_path and Path(image_rel_path).name or "")
            from app.core.config import settings
            file_on_disk = settings.upload_path / fname
            if file_on_disk.exists():
                img_bytes = file_on_disk.read_bytes()
            elif candidate.exists():
                img_bytes = candidate.read_bytes()

        ai_res = analyze_civic_issue(
            image_bytes=img_bytes,
            title=comp.title,
            description=comp.description,
            selected_category=comp.category,
        )
        comp.ai_predicted_category = ai_res.predicted_category
        comp.ai_confidence = ai_res.confidence if ai_res.confidence is not None else ai_res.preliminary_score
        comp.ai_severity = ai_res.severity
        comp.ai_priority = ai_res.suggested_priority
        comp.ai_is_demo_prediction = ai_res.is_preliminary
        comp.ai_analysis_notes = json.dumps(
            {
                "detection_source": ai_res.detection_source,
                "engine_mode": ai_res.engine_mode,
                "uncertain": ai_res.uncertain,
                "reasoning": ai_res.reasoning,
                "extra": ai_res.extra,
            }
        )
        persist_ai_analysis_record(db, comp, ai_res)
        db.commit()
    except Exception:
        db.rollback()
    finally:
        db.close()
