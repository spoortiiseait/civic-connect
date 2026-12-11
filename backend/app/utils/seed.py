import json
from datetime import datetime, timedelta, timezone
from pathlib import Path

import cv2
import numpy as np
from sqlalchemy.orm import Session

from app.core.config import settings
from app.core.database import SessionLocal, init_db
from app.core.security import hash_password
from app.models.complaint import Complaint
from app.models.department import Department
from app.models.notification import Notification
from app.models.status_history import ComplaintStatusHistory
from app.models.system_setting import SystemSetting
from app.models.user import User


def _create_demo_sample_images() -> dict:
    # Deprecated: synthetic cv2.ellipse oval images removed so demo complaints show "Photo unavailable" cleanly.
    return {}


def seed_demo_data(db: Session) -> None:
    """Idempotently seeds departments, demo accounts, and Chikkamagaluru sample complaints."""
    departments_seed = [
        {
            "name": "Road Department",
            "code": "ROAD",
            "description": "Potholes, asphalt repairs, road markings, and pedestrian footpaths.",
            "contact_email": "roads@chikkamagaluru.demo",
            "contact_phone": "+91-8262-230101",
            "head_name": "Er. Manjunath K",
        },
        {
            "name": "Sanitation Department",
            "code": "SANI",
            "description": "Solid waste collection, garbage clearance, and public hygiene.",
            "contact_email": "sanitation@chikkamagaluru.demo",
            "contact_phone": "+91-8262-230102",
            "head_name": "Smt. Kavitha R",
        },
        {
            "name": "Electrical Department",
            "code": "ELEC",
            "description": "Streetlights, public pole wiring, and park lighting.",
            "contact_email": "electrical@chikkamagaluru.demo",
            "contact_phone": "+91-8262-230103",
            "head_name": "Er. Naveen Prabhu",
        },
        {
            "name": "Water Supply Department",
            "code": "WATR",
            "description": "Pipeline bursts, water leakage, and municipal water supply.",
            "contact_email": "water@chikkamagaluru.demo",
            "contact_phone": "+91-8262-230104",
            "head_name": "Er. Ramesh Hegde",
        },
        {
            "name": "Drainage Department",
            "code": "DRAI",
            "description": "Stormwater drains, clogged culverts, and manhole maintenance.",
            "contact_email": "drainage@chikkamagaluru.demo",
            "contact_phone": "+91-8262-230105",
            "head_name": "Er. Divya Bhat",
        },
        {
            "name": "Municipal General Department",
            "code": "MUNI",
            "description": "General public infrastructure, signage, and civic amenities.",
            "contact_email": "general@chikkamagaluru.demo",
            "contact_phone": "+91-8262-230100",
            "head_name": "Municipal Commissioner Office",
        },
    ]

    dept_by_code = {}
    for d in departments_seed:
        existing = db.query(Department).filter(Department.code == d["code"]).first()
        if not existing:
            existing = Department(**d, is_active=True)
            db.add(existing)
            db.flush()
        dept_by_code[d["code"]] = existing

    users_seed = [
        {
            "full_name": "Aarav Gowda",
            "email": "citizen@civicconnect.in",
            "phone": "+91-9000011111",
            "password": "Citizen@123",
            "role": "citizen",
            "department_id": None,
            "preferred_language": "en",
        },
        {
            "full_name": "Priya Shetty",
            "email": "officer@civicconnect.in",
            "phone": "+91-9000022222",
            "password": "Officer@123",
            "role": "officer",
            "department_id": dept_by_code["ROAD"].id,
            "preferred_language": "en",
        },
        {
            "full_name": "Kiran Kumar",
            "email": "sanitation.officer@civicconnect.in",
            "phone": "+91-9000033333",
            "password": "Officer@123",
            "role": "officer",
            "department_id": dept_by_code["SANI"].id,
            "preferred_language": "kn",
        },
        {
            "full_name": "Dr. Rajeshwari N",
            "email": "admin@civicconnect.in",
            "phone": "+91-9000044444",
            "password": "Admin@123",
            "role": "admin",
            "department_id": None,
            "preferred_language": "en",
        },
    ]

    user_by_email = {}
    for u in users_seed:
        existing = db.query(User).filter(User.email == u["email"]).first()
        if not existing:
            existing = User(
                full_name=u["full_name"],
                email=u["email"],
                phone=u["phone"],
                password_hash=hash_password(u["password"]),
                role=u["role"],
                department_id=u["department_id"],
                preferred_language=u["preferred_language"],
                is_active=True,
            )
            db.add(existing)
            db.flush()
        user_by_email[u["email"]] = existing

    default_settings = [
        ("default_sla_hours", "72", "Default target resolution SLA hours for municipal complaints"),
        ("critical_sla_hours", "24", "Target SLA hours for Critical priority issues"),
        ("high_sla_hours", "48", "Target SLA hours for High priority issues"),
        ("duplicate_radius_meters", "300", "Proximity radius in meters for duplicate warnings"),
        ("allow_citizen_delete_active", "false", "Allow citizens to delete complaints after assignment/acceptance"),
    ]
    for k, v, desc in default_settings:
        if not db.query(SystemSetting).filter(SystemSetting.key == k).first():
            db.add(SystemSetting(key=k, value=v, description=desc))

    # Do not overwrite or duplicate if complaints already exist
    if db.query(Complaint).count() > 0:
        db.commit()
        return

    citizen = user_by_email["citizen@civicconnect.in"]
    road_officer = user_by_email["officer@civicconnect.in"]
    sani_officer = user_by_email["sanitation.officer@civicconnect.in"]
    admin_user = user_by_email["admin@civicconnect.in"]

    now = datetime.now(timezone.utc)
    sample_complaints = [
        {
            "tracking_id": "CC-2026-0001",
            "title": "Deep pothole near MG Road Azad Park junction",
            "description": "Large crater-like pothole near the pedestrian crossing causing two-wheeler skids during evening rain.",
            "category": "Potholes",
            "status": "In Progress",
            "priority": "High",
            "severity_score": 78.5,
            "latitude": 13.3182,
            "longitude": 75.7745,
            "address": "MG Road, Near Azad Park, Chikkamagaluru",
            "ward_area": "Ward 12 - MG Road",
            "dept": "ROAD",
            "officer": road_officer,
            "image": None,
            "days_ago": 5,
            "remarks": "Patchwork crew scheduled with hot-mix asphalt.",
        },
        {
            "tracking_id": "CC-2026-0002",
            "title": "Overflowing garbage bin behind KSRTC Bus Stand",
            "description": "Uncollected mixed waste pile spilling onto the approach lane near KSRTC Bus Stand entrance.",
            "category": "Garbage accumulation",
            "status": "Assigned",
            "priority": "High",
            "severity_score": 72.0,
            "latitude": 13.3144,
            "longitude": 75.7768,
            "address": "KSRTC Bus Stand Back Gate, Chikkamagaluru",
            "ward_area": "Ward 08 - Market Area",
            "dept": "SANI",
            "officer": sani_officer,
            "image": None,
            "days_ago": 4,
            "remarks": "Assigned to morning compactor route team.",
        },
        {
            "tracking_id": "CC-2026-0003",
            "title": "Non-functional LED streetlights on IG Road stretch",
            "description": "Three consecutive streetlight poles are dark after 7 PM near Indira Gandhi Road commercial block.",
            "category": "Broken streetlights",
            "status": "Verified",
            "priority": "Medium",
            "severity_score": 58.0,
            "latitude": 13.3204,
            "longitude": 75.7712,
            "address": "IG Road, Opposite District Stadium, Chikkamagaluru",
            "ward_area": "Ward 15 - IG Road",
            "dept": "ELEC",
            "officer": None,
            "image": None,
            "days_ago": 3,
            "remarks": "Verified feeder relay issue by electrical supervisor.",
        },
        {
            "tracking_id": "CC-2026-0004",
            "title": "Water pipeline leakage near Basavanahalli Main Road",
            "description": "Continuous clean water gushing from underground distribution valve causing road pooling.",
            "category": "Water leakage",
            "status": "Critical" if False else "Submitted",
            "priority": "Critical",
            "severity_score": 88.0,
            "latitude": 13.3118,
            "longitude": 75.7689,
            "address": "Basavanahalli Main Road, Chikkamagaluru",
            "ward_area": "Ward 04 - Basavanahalli",
            "dept": "WATR",
            "officer": None,
            "image": None,
            "days_ago": 1,
            "remarks": None,
        },
        {
            "tracking_id": "CC-2026-0005",
            "title": "Clogged stormwater drain near AIT Circle",
            "description": "Silt and plastic debris blocking stormwater culvert near Adichunchanagiri Institute junction.",
            "category": "Drainage problems",
            "status": "Resolved",
            "priority": "High",
            "severity_score": 74.0,
            "latitude": 13.3328,
            "longitude": 75.7586,
            "address": "AIT Circle, Jyothinagar, Chikkamagaluru",
            "ward_area": "Ward 21 - Jyothinagar",
            "dept": "DRAI",
            "officer": None,
            "image": None,
            "days_ago": 7,
            "remarks": "Drain desilted and grating restored.",
        },
        {
            "tracking_id": "CC-2026-0006",
            "title": "Broken footpath slabs at Vijayapura Extension",
            "description": "Multiple cracked concrete footpath slabs creating trip hazard for elderly pedestrians and students.",
            "category": "Damaged footpaths",
            "status": "Submitted",
            "priority": "Medium",
            "severity_score": 54.0,
            "latitude": 13.3245,
            "longitude": 75.7814,
            "address": "Vijayapura Main Cross, Chikkamagaluru",
            "ward_area": "Ward 19 - Vijayapura",
            "dept": "ROAD",
            "officer": road_officer,
            "image": None,
            "days_ago": 2,
            "remarks": None,
        },
        {
            "tracking_id": "CC-2026-0007",
            "title": "Sanitation odor near Mallandur Road vegetable market",
            "description": "Stagnant organic waste water near market lane requiring immediate disinfection and sweeping.",
            "category": "Sanitation problems",
            "status": "Resolved",
            "priority": "Medium",
            "severity_score": 61.5,
            "latitude": 13.3102,
            "longitude": 75.7795,
            "address": "Mallandur Road Market Lane, Chikkamagaluru",
            "ward_area": "Ward 06 - Mallandur Road",
            "dept": "SANI",
            "officer": sani_officer,
            "image": None,
            "days_ago": 6,
            "remarks": "Area cleaned, bleached, and inspected.",
        },
        {
            "tracking_id": "CC-2026-0008",
            "title": "Damaged road edge near Mullayanagiri approach road",
            "description": "Shoulder erosion along tourist approach road needs safety cones and asphalt patching.",
            "category": "Potholes",
            "status": "Verified",
            "priority": "High",
            "severity_score": 76.0,
            "latitude": 13.3410,
            "longitude": 75.7642,
            "address": "Mullayanagiri Approach Road, Chikkamagaluru",
            "ward_area": "Ward 24 - Uppalli",
            "dept": "ROAD",
            "officer": road_officer,
            "image": None,
            "days_ago": 3,
            "remarks": "Site inspected by Road Dept junior engineer.",
        },
    ]

    for item in sample_complaints:
        created_dt = now - timedelta(days=item["days_ago"])
        resolved_dt = (created_dt + timedelta(days=2)) if item["status"] == "Resolved" else None
        comp = Complaint(
            tracking_id=item["tracking_id"],
            citizen_id=citizen.id,
            department_id=dept_by_code[item["dept"]].id,
            assigned_officer_id=item["officer"].id if item["officer"] else None,
            title=item["title"],
            description=item["description"],
            category=item["category"],
            status=item["status"],
            priority=item["priority"],
            severity_score=item["severity_score"],
            latitude=item["latitude"],
            longitude=item["longitude"],
            address=item["address"],
            ward_area=item["ward_area"],
            image_path=item["image"],
            ai_predicted_category=None,
            ai_confidence=None,
            ai_severity=None,
            ai_priority=None,
            ai_is_demo_prediction=False,
            ai_analysis_notes=None,
            incident_date=created_dt.strftime("%Y-%m-%d"),
            remarks=item["remarks"],
            created_at=created_dt,
            updated_at=resolved_dt or created_dt,
            resolved_at=resolved_dt,
        )
        db.add(comp)
        db.flush()

        db.add(
            ComplaintStatusHistory(
                complaint_id=comp.id,
                old_status=None,
                new_status="Submitted",
                changed_by_id=citizen.id,
                remarks=f"Submitted and routed to {dept_by_code[item['dept']].name}.",
                created_at=created_dt,
            )
        )
        if item["status"] != "Submitted":
            db.add(
                ComplaintStatusHistory(
                    complaint_id=comp.id,
                    old_status="Submitted",
                    new_status=item["status"],
                    changed_by_id=(item["officer"].id if item["officer"] else admin_user.id),
                    remarks=item["remarks"] or f"Updated to {item['status']}.",
                    created_at=resolved_dt or (created_dt + timedelta(hours=8)),
                )
            )

    db.add(
        Notification(
            user_id=citizen.id,
            title="Welcome to Civic Connect (Chikkamagaluru Pilot)",
            message="Track your active complaints or report a new civic issue anytime.",
            type="info",
            channel="in_app",
            is_read=False,
        )
    )
    db.add(
        Notification(
            user_id=road_officer.id,
            title="3 Road Department Issues Active",
            message="Review MG Road pothole (CC-2026-0001) and Vijayapura footpath (CC-2026-0006).",
            type="info",
            channel="in_app",
            is_read=False,
        )
    )
    db.commit()


if __name__ == "__main__":
    init_db()
    session = SessionLocal()
    try:
        seed_demo_data(session)
        print("Civic Connect demonstration data seeded successfully.")
    finally:
        session.close()
