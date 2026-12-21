"""
Comprehensive backend unit & integration test suite for Civic Connect.
Uses an isolated temporary SQLite database and an ephemeral Uvicorn test server.
"""

import json
import os
import shutil
import socket
import sys
import tempfile
import threading
import time
import unittest
import urllib.error
import urllib.request
import uuid
from pathlib import Path

import cv2
import numpy as np

BACKEND_DIR = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(BACKEND_DIR))

# Isolate test DB and uploads before importing app modules
TEST_TMP_DIR = Path(tempfile.mkdtemp(prefix="civic_test_"))
TEST_DB_PATH = TEST_TMP_DIR / "test_civic.db"
os.environ["DB_MODE"] = "sqlite"
os.environ["SQLITE_DATABASE_URL"] = f"sqlite:///{TEST_DB_PATH.as_posix()}"
os.environ["UPLOAD_DIR"] = str(TEST_TMP_DIR / "uploads")
os.environ["SECRET_KEY"] = "test-suite-secret-key-not-for-prod"

import uvicorn  # noqa: E402
from app.core.rate_limit import clear_rate_limits  # noqa: E402
from app.main import app  # noqa: E402


def _free_port() -> int:
    with socket.socket(socket.AF_INET, socket.SOCK_STREAM) as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


def _make_png_bytes(color=(60, 60, 60), add_pothole_pattern=False) -> bytes:
    img = np.full((240, 320, 3), color, dtype=np.uint8)
    if add_pothole_pattern:
        rng = np.random.default_rng(7)
        noise = rng.integers(-22, 23, size=img.shape, dtype=np.int16)
        img = np.clip(img.astype(np.int16) + noise, 0, 255).astype(np.uint8)
        cv2.ellipse(img, (160, 150), (75, 38), 0, 0, 360, (18, 18, 20), -1)
    ok, buf = cv2.imencode(".png", img)
    assert ok
    return buf.tobytes()


class CivicConnectBackendTests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        clear_rate_limits()
        cls.port = _free_port()
        cls.base = f"http://127.0.0.1:{cls.port}/api"
        config = uvicorn.Config(app, host="127.0.0.1", port=cls.port, log_level="error")
        cls.server = uvicorn.Server(config)
        cls.thread = threading.Thread(target=cls.server.run, daemon=True)
        cls.thread.start()

        for _ in range(30):
            try:
                code, body = cls._json_req("GET", "/health")
                if code == 200 and body.get("status") == "ok":
                    break
            except Exception:
                time.sleep(0.25)
        else:
            raise RuntimeError("Ephemeral test server failed to start.")

    @classmethod
    def tearDownClass(cls):
        cls.server.should_exit = True
        cls.thread.join(timeout=5)
        shutil.rmtree(TEST_TMP_DIR, ignore_errors=True)

    @classmethod
    def _json_req(cls, method, path, data=None, headers=None):
        h = dict(headers or {})
        body = None
        if data is not None:
            body = json.dumps(data).encode("utf-8")
            h["Content-Type"] = "application/json"
        req = urllib.request.Request(f"{cls.base}{path}", data=body, headers=h, method=method)
        try:
            with urllib.request.urlopen(req, timeout=10) as resp:
                raw = resp.read().decode("utf-8")
                return resp.status, (json.loads(raw) if raw.startswith(("{", "[")) else raw)
        except urllib.error.HTTPError as e:
            raw = e.read().decode("utf-8")
            return e.code, (json.loads(raw) if raw.startswith(("{", "[")) else raw)

    @classmethod
    def _multipart_req(cls, path, fields, file_tuple=None, headers=None, field_name="image", files_list=None):
        boundary = f"----CivicTest{uuid.uuid4().hex}"
        chunks = []
        for k, v in fields.items():
            chunks.append(f"--{boundary}\r\n".encode())
            chunks.append(f'Content-Disposition: form-data; name="{k}"\r\n\r\n'.encode())
            chunks.append(f"{v}\r\n".encode())
        to_attach = list(files_list or [])
        if file_tuple:
            to_attach.append((field_name, file_tuple))
        for f_name_field, (fname, fbytes, ctype) in to_attach:
            chunks.append(f"--{boundary}\r\n".encode())
            chunks.append(
                f'Content-Disposition: form-data; name="{f_name_field}"; filename="{fname}"\r\n'.encode()
            )
            chunks.append(f"Content-Type: {ctype}\r\n\r\n".encode())
            chunks.append(fbytes)
            chunks.append(b"\r\n")
        chunks.append(f"--{boundary}--\r\n".encode())
        body = b"".join(chunks)

        h = dict(headers or {})
        h["Content-Type"] = f"multipart/form-data; boundary={boundary}"
        req = urllib.request.Request(f"{cls.base}{path}", data=body, headers=h, method="POST")
        try:
            with urllib.request.urlopen(req, timeout=15) as resp:
                return resp.status, json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            return e.code, json.loads(e.read().decode("utf-8"))

    def _login(self, email, password):
        code, res = self._json_req("POST", "/auth/login", {"email": email, "password": password})
        self.assertEqual(code, 200, f"Login failed for {email}: {res}")
        return res["access_token"], res["user"]

    def test_01_health_and_public_stats(self):
        code, health = self._json_req("GET", "/health")
        self.assertEqual(code, 200)
        self.assertTrue(health["database"]["connected"])
        self.assertFalse(health["ai_engine"]["weights_loaded"])
        self.assertFalse(health["notifications"]["sms_configured"])

        code, stats = self._json_req("GET", "/public/stats")
        self.assertEqual(code, 200)
        self.assertGreaterEqual(stats["total_complaints"], 8)
        self.assertIn("pending_complaints", stats)
        self.assertIn("in_progress_complaints", stats)
        self.assertIn("resolution_rate", stats)
        self.assertEqual(
            stats["pending_complaints"]
            + stats["in_progress_complaints"]
            + stats["resolved_complaints"]
            + stats["rejected_complaints"],
            stats["total_complaints"],
        )

    def test_02_auth_register_login_and_rbac(self):
        email = f"qa_{uuid.uuid4().hex[:6]}@civicconnect.in"
        code, reg = self._json_req(
            "POST",
            "/auth/register",
            {
                "full_name": "QA Citizen",
                "email": email,
                "phone": "+91-9123456780",
                "password": "StrongPass@123",
                "preferred_language": "kn",
            },
        )
        self.assertEqual(code, 201)
        cit_token = reg["access_token"]

        # Duplicate registration rejected
        code_dup, _ = self._json_req(
            "POST",
            "/auth/register",
            {"full_name": "Dup", "email": email, "password": "StrongPass@123"},
        )
        self.assertEqual(code_dup, 409)

        # Bad password rejected
        code_bad, _ = self._json_req(
            "POST", "/auth/login", {"email": email, "password": "WrongPassword"}
        )
        self.assertEqual(code_bad, 401)

        # Citizen blocked from admin analytics & audit logs
        code_adm, _ = self._json_req(
            "GET", "/admin/analytics", headers={"Authorization": f"Bearer {cit_token}"}
        )
        self.assertEqual(code_adm, 403)

    def test_03_ai_analysis_and_pothole_vs_water_distinction(self):
        pothole_png = _make_png_bytes((55, 58, 62), add_pothole_pattern=True)
        code, res = self._multipart_req(
            "/ai/analyze",
            {"title": "Road crater", "description": "Deep pothole near bus stand"},
            file_tuple=("pothole.png", pothole_png, "image/png"),
        )
        self.assertEqual(code, 200)
        self.assertTrue(res["is_preliminary"])
        self.assertFalse(res["yolo_weights_loaded"])
        self.assertIsNone(res["confidence"])
        self.assertEqual(res["predicted_category"], "Potholes and road damage")

        # Smooth blue-cyan specular scene should lean toward Waterlogging/Water leakage
        water_png = _make_png_bytes((205, 165, 95), add_pothole_pattern=False)
        code_w, res_w = self._multipart_req(
            "/ai/analyze",
            {"title": "Stagnant water", "description": "Road flooded"},
            file_tuple=("water.png", water_png, "image/png"),
        )
        self.assertEqual(code_w, 200)
        self.assertIn(res_w["predicted_category"], ("Waterlogging", "Water leakage"))

    def test_04_file_validation_rejects_spoofed_image(self):
        token, _ = self._login("citizen@civicconnect.in", "Citizen@123")
        headers = {"Authorization": f"Bearer {token}"}
        fake_jpg = b"NOT_A_REAL_JPEG_PAYLOAD_12345"
        code, err = self._multipart_req(
            "/complaints",
            {
                "title": "Fake upload test",
                "description": "Testing magic byte validation",
                "category": "Waterlogging",
                "latitude": "13.3161",
                "longitude": "75.7720",
                "address": "MG Road",
            },
            file_tuple=("spoof.jpg", fake_jpg, "image/jpeg"),
            headers=headers,
        )
        self.assertEqual(code, 400)
        self.assertIn("signature", err["detail"].lower())

    def test_05_full_complaint_lifecycle_privacy_support_and_feedback(self):
        cit_token, _ = self._login("citizen@civicconnect.in", "Citizen@123")
        cit_headers = {"Authorization": f"Bearer {cit_token}"}
        off_token, _ = self._login("officer@civicconnect.in", "Officer@123")
        off_headers = {"Authorization": f"Bearer {off_token}"}
        sani_token, _ = self._login("sanitation.officer@civicconnect.in", "Officer@123")
        sani_headers = {"Authorization": f"Bearer {sani_token}"}
        adm_token, _ = self._login("admin@civicconnect.in", "Admin@123")
        adm_headers = {"Authorization": f"Bearer {adm_token}"}

        png_bytes = _make_png_bytes((55, 58, 62), add_pothole_pattern=True)
        code, created = self._multipart_req(
            "/complaints",
            {
                "title": "ಚಿಕ್ಕಮಗಳೂರು ರಸ್ತೆ ಗುಂಡಿ (Voice test)",
                "description": "Deep pothole near AIT Circle causing traffic hazard.",
                "category": "Potholes and road damage",
                "priority": "High",
                "latitude": "13.3328",
                "longitude": "75.7586",
                "address": "Private House #42, Jyothinagar, Chikkamagaluru",
                "ward_area": "Ward 21 - Jyothinagar",
                "original_text": "ಚಿಕ್ಕಮಗಳೂರು ರಸ್ತೆ ಗುಂಡಿ",
                "voice_input_used": "true",
                "input_language": "kn",
            },
            file_tuple=("road.png", png_bytes, "image/png"),
            headers=cit_headers,
        )
        self.assertEqual(code, 201)
        cid = created["id"]
        tid = created["tracking_id"]
        self.assertTrue(created["voice_input_used"])
        self.assertEqual(created["input_language"], "kn")

        # Public tracking must omit citizen PII
        code_pub, pub = self._json_req("GET", f"/complaints/track/{tid}")
        self.assertEqual(code_pub, 200)
        self.assertNotIn("citizen_id", pub)
        self.assertNotIn("citizen_name", pub)
        self.assertNotIn("Private House #42", pub.get("public_location", ""))

        # Duplicate check & upvote support
        code_dup, dup = self._json_req(
            "POST",
            "/complaints/check-duplicate",
            {
                "category": "Potholes and road damage",
                "title": "Deep pothole near AIT Circle",
                "description": "Traffic hazard pothole",
                "latitude": 13.3328,
                "longitude": 75.7586,
            },
            headers=cit_headers,
        )
        self.assertEqual(code_dup, 200)
        self.assertTrue(dup["is_potential_duplicate"])

        code_sup, sup = self._json_req("POST", f"/complaints/{cid}/support", headers=cit_headers)
        self.assertEqual(code_sup, 200)
        self.assertEqual(sup["upvote_count"], 1)

        # Sanitation officer cannot modify Road Dept complaint
        code_unauth, _ = self._json_req(
            "POST", f"/complaints/{cid}/accept", {"remarks": "Wrong dept"}, headers=sani_headers
        )
        self.assertEqual(code_unauth, 403)

        # Road officer accepts, then resolves with proof photo
        code_acc, acc = self._json_req(
            "POST", f"/complaints/{cid}/accept", {"remarks": "Accepted by Road Dept"}, headers=off_headers
        )
        self.assertEqual(code_acc, 200)
        self.assertEqual(acc["status"], "Accepted")

        code_res, resolved = self._multipart_req(
            f"/complaints/{cid}/resolve",
            {"resolution_notes": "Hot-mix asphalt repair completed and leveled."},
            file_tuple=("after.png", png_bytes, "image/png"),
            headers=off_headers,
            field_name="resolution_image",
        )
        self.assertEqual(code_res, 200)
        self.assertEqual(resolved["status"], "RESOLVED_PENDING_VERIFICATION")
        self.assertIsNotNone(resolved["resolution_image_path"])

        # Citizen reopens complaint when unresolved
        code_reopen, reopened = self._json_req(
            "POST",
            f"/complaints/{cid}/feedback",
            {"confirmed": False, "reopen_reason": "Edge still sinking after rain."},
            headers=cit_headers,
        )
        self.assertEqual(code_reopen, 200)
        self.assertEqual(reopened["status"], "Reopened")
        self.assertEqual(reopened["reopen_count"], 1)

        # Officer resolves again, Citizen confirms with 5-star rating -> Resolved
        code_res2, res2 = self._multipart_req(
            f"/complaints/{cid}/resolve",
            {"resolution_notes": "Re-compacted base and sealed edges."},
            headers=off_headers,
        )
        self.assertEqual(code_res2, 200)
        self.assertEqual(res2["status"], "RESOLVED_PENDING_VERIFICATION")
        code_conf, confirmed = self._json_req(
            "POST",
            f"/complaints/{cid}/feedback",
            {"confirmed": True, "rating": 5, "feedback": "Well fixed now."},
            headers=cit_headers,
        )
        self.assertEqual(code_conf, 200)
        self.assertEqual(confirmed["status"], "Resolved")
        self.assertTrue(confirmed["citizen_confirmed_resolution"])
        self.assertEqual(confirmed["citizen_rating"], 5)

        # Admin analytics, heatmap, audit logs, and CSV export
        code_ana, ana = self._json_req("GET", "/admin/analytics", headers=adm_headers)
        self.assertEqual(code_ana, 200)
        self.assertGreaterEqual(ana["summary"]["confirmed_resolutions"], 1)
        self.assertTrue(len(ana["area_stats"]) >= 1)

        code_heat, heat = self._json_req("GET", "/complaints/heatmap")
        self.assertEqual(code_heat, 200)
        self.assertTrue(len(heat) >= 1)

        code_logs, logs = self._json_req("GET", "/admin/audit-logs", headers=adm_headers)
        self.assertEqual(code_logs, 200)
        actions = {l["action"] for l in logs}
        self.assertIn("COMPLAINT_CREATED", actions)
        self.assertIn("COMPLAINT_REOPENED", actions)
        self.assertIn("RESOLUTION_CONFIRMED", actions)

        code_csv, csv_text = self._json_req("GET", "/admin/export/csv", headers=adm_headers)
        self.assertEqual(code_csv, 200)
        self.assertIn("Tracking ID,Title,Category", csv_text)

    def test_06_notifications_and_chatbot(self):
        cit_token, _ = self._login("citizen@civicconnect.in", "Citizen@123")
        code, notifs = self._json_req(
            "GET", "/notifications", headers={"Authorization": f"Bearer {cit_token}"}
        )
        self.assertEqual(code, 200)
        self.assertGreaterEqual(len(notifs), 1)

        for lang, msg in [("en", "How to reopen?"), ("kn", "ದೂರು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು ಹೇಗೆ?"), ("hi", "शिकायत कैसे दर्ज करें?")]:
            code_c, chat = self._json_req("POST", "/chatbot/ask", {"message": msg, "language": lang})
            self.assertEqual(code_c, 200)
            self.assertEqual(chat["language"], lang)

        # Verify GitHub Pages CORS preflight and PostgreSQL DATABASE_URL scheme normalization
        from app.core.config import Settings

        pg_settings = Settings(
            _env_file=None,
            DB_MODE="mysql",
            DATABASE_URL="postgresql://user:pass@ep-demo.neon.tech/civic_connect?sslmode=require",
        )
        self.assertEqual(pg_settings.effective_db_mode, "postgresql")
        self.assertTrue(pg_settings.active_database_url.startswith("postgresql+psycopg://"))
        self.assertIn("https://spoortiiseait.github.io", pg_settings.cors_origins_list)
        self.assertIn("https://sportiiseait.github.io", pg_settings.cors_origins_list)

    def test_07_part2_media_community_comments_password_and_sla_escalation(self):
        # Register temp user & test change-password + refresh token
        email = f"pw_{uuid.uuid4().hex[:6]}@civicconnect.in"
        code_r, reg = self._json_req(
            "POST",
            "/auth/register",
            {
                "full_name": "PW Tester",
                "email": email,
                "password": "OldPassword@1",
                "preferred_language": "en",
            },
        )
        self.assertEqual(code_r, 201)
        tok = reg["access_token"]
        code_ref, ref = self._json_req("POST", "/auth/refresh", headers={"Authorization": f"Bearer {tok}"})
        self.assertEqual(code_ref, 200)
        self.assertIn("access_token", ref)

        code_pw, _ = self._json_req(
            "POST",
            "/auth/change-password",
            {"current_password": "OldPassword@1", "new_password": "NewPassword@2"},
            headers={"Authorization": f"Bearer {tok}"},
        )
        self.assertEqual(code_pw, 200)
        new_tok, _ = self._login(email, "NewPassword@2")
        cit_headers = {"Authorization": f"Bearer {new_tok}"}

        off_tok, _ = self._login("officer@civicconnect.in", "Officer@123")
        off_headers = {"Authorization": f"Bearer {off_tok}"}
        adm_tok, _ = self._login("admin@civicconnect.in", "Admin@123")
        adm_headers = {"Authorization": f"Bearer {adm_tok}"}

        # Multi-image upload via 'images' field
        png1 = _make_png_bytes((55, 58, 62), add_pothole_pattern=True)
        png2 = _make_png_bytes((65, 65, 70), add_pothole_pattern=False)
        code_m, created = self._multipart_req(
            "/complaints",
            {
                "title": "Multi-photo road crater test",
                "description": "Two evidence photos uploaded on Ratnagiri Road.",
                "category": "Potholes and road damage",
                "priority": "High",
                "latitude": "13.3180",
                "longitude": "75.7740",
                "address": "Ratnagiri Road, Chikkamagaluru",
                "ward_area": "Ward 14 - Ratnagiri Road",
            },
            files_list=[
                ("images", ("ev1.png", png1, "image/png")),
                ("images", ("ev2.png", png2, "image/png")),
            ],
            headers=cit_headers,
        )
        self.assertEqual(code_m, 201)
        self.assertEqual(len(created["media"]), 2)
        self.assertIsNone(created["ai_predicted_category"])
        self.assertIsNone(created["ai_confidence"])
        self.assertFalse(created["ai_is_demo_prediction"])
        cid = created["id"]
        tid = created["tracking_id"]
        saved_path = created["image_path"]
        self.assertTrue(saved_path.startswith("/uploads/"))

        # Verify uploaded file bytes match original upload exactly & appear on track/community/map/dashboards
        uploads_url = self.base[:-4] + saved_path
        with urllib.request.urlopen(uploads_url, timeout=10) as resp:
            self.assertEqual(resp.read(), png1)

        code_tr, tr = self._json_req("GET", f"/complaints/track/{tid}")
        self.assertEqual(code_tr, 200)
        self.assertEqual(tr["image_path"], saved_path)
        self.assertEqual(len(tr["media"]), 2)

        code_mp, mp = self._json_req("GET", "/complaints/map")
        self.assertEqual(code_mp, 200)
        self.assertTrue(any(m["tracking_id"] == tid and m["image_path"] == saved_path for m in mp))

        code_off_list, off_list = self._json_req("GET", "/complaints", headers=off_headers)
        self.assertEqual(code_off_list, 200)
        self.assertTrue(any(c["tracking_id"] == tid and c["image_path"] == saved_path for c in off_list))

        code_adm_list, adm_list = self._json_req("GET", "/complaints", headers=adm_headers)
        self.assertEqual(code_adm_list, 200)
        self.assertTrue(any(c["tracking_id"] == tid and c["image_path"] == saved_path for c in adm_list))

        # Public community feed (paginated, no PII)
        code_comm, comm = self._json_req("GET", "/complaints/community?page=1&limit=10")
        self.assertEqual(code_comm, 200)
        self.assertGreaterEqual(comm["total"], 1)
        for item in comm["items"]:
            self.assertNotIn("citizen_id", item)
            self.assertNotIn("citizen_name", item)

        # Flag endpoint
        code_flag, fl = self._json_req(
            "POST",
            f"/complaints/{cid}/flag",
            {"reason": "Duplicate notice check for QA"},
            headers=cit_headers,
        )
        self.assertEqual(code_flag, 200)
        self.assertEqual(fl["status"], "flagged")
        self.assertEqual(fl["tracking_id"], created["tracking_id"])

        # Comments privacy: officer posts internal note & public note; citizen only sees public note
        code_c1, _ = self._json_req(
            "POST",
            f"/complaints/{cid}/comments",
            {"content": "Internal crew dispatching tomorrow", "is_internal": True},
            headers=off_headers,
        )
        self.assertEqual(code_c1, 201)
        code_c2, _ = self._json_req(
            "POST",
            f"/complaints/{cid}/comments",
            {"content": "Field inspection scheduled", "is_internal": False},
            headers=off_headers,
        )
        self.assertEqual(code_c2, 201)

        code_lc, cit_comments = self._json_req("GET", f"/complaints/{cid}/comments", headers=cit_headers)
        self.assertEqual(code_lc, 200)
        self.assertFalse(any(c["is_internal"] for c in cit_comments))
        self.assertTrue(any("Field inspection scheduled" in c["content"] for c in cit_comments))

        code_lo, off_comments = self._json_req("GET", f"/complaints/{cid}/comments", headers=off_headers)
        self.assertEqual(code_lo, 200)
        self.assertTrue(any(c["is_internal"] for c in off_comments))

        # Request reassignment
        code_rr, rr = self._json_req(
            "POST",
            f"/complaints/{cid}/request-reassignment",
            {"reason": "Requires Drainage Engineering inspection first."},
            headers=off_headers,
        )
        self.assertEqual(code_rr, 200)
        self.assertEqual(rr["status"], "ok")

        # SLA escalation check (backdate SLA due_at & test idempotency)
        from datetime import datetime, timedelta, timezone
        from app.core.database import SessionLocal
        from app.models.complaint import Complaint
        from app.workers.sla_scheduler import run_sla_escalation_check

        with SessionLocal() as db:
            comp = db.query(Complaint).filter(Complaint.id == cid).first()
            comp.sla_due_at = datetime.now(timezone.utc) - timedelta(hours=30)
            db.commit()
            first_escalations = run_sla_escalation_check(db)
            second_escalations = run_sla_escalation_check(db)
            self.assertIn(created["tracking_id"], first_escalations["newly_escalated"])
            self.assertEqual(len(second_escalations["newly_escalated"]), 0)

        code_esc, escs = self._json_req("GET", "/admin/escalations", headers=adm_headers)
        self.assertEqual(code_esc, 200)
        self.assertTrue(any(e["complaint_id"] == cid for e in escs))

    def test_08_five_distinct_uploaded_photos_consistency(self):
        cit_tok, _ = self._login("citizen@civicconnect.in", "Citizen@123")
        cit_headers = {"Authorization": f"Bearer {cit_tok}"}
        adm_tok, _ = self._login("admin@civicconnect.in", "Admin@123")
        adm_headers = {"Authorization": f"Bearer {adm_tok}"}
        road_tok, _ = self._login("officer@civicconnect.in", "Officer@123")
        road_headers = {"Authorization": f"Bearer {road_tok}"}

        specs = [
            ("Potholes and road damage", (40, 42, 48), "Distinct pothole photo test"),
            ("Garbage accumulation", (80, 140, 70), "Distinct garbage photo test"),
            ("Water leakage", (180, 130, 60), "Distinct water leak photo test"),
            ("Broken streetlights", (20, 25, 65), "Distinct streetlight photo test"),
            ("Drainage problems", (75, 95, 85), "Distinct drainage photo test"),
        ]

        created_records = []
        for idx, (cat, rgb, title) in enumerate(specs):
            raw_png = _make_png_bytes(rgb, add_pothole_pattern=(idx % 2 == 0))
            code, res = self._multipart_req(
                "/complaints",
                {
                    "title": title,
                    "description": f"Testing exact original image preservation for {cat}.",
                    "category": cat,
                    "priority": "Medium",
                    "latitude": str(13.3161 + idx * 0.001),
                    "longitude": str(75.7720 + idx * 0.001),
                    "address": f"Road #{idx + 1}, Chikkamagaluru",
                    "ward_area": f"Ward {idx + 1}",
                },
                files_list=[("images", (f"issue_{idx}.png", raw_png, "image/png"))],
                headers=cit_headers,
            )
            self.assertEqual(code, 201)
            self.assertEqual(res["category"], cat)
            self.assertIsNone(res["ai_predicted_category"])
            self.assertIsNone(res["ai_confidence"])
            created_records.append((res["id"], res["tracking_id"], res["image_path"], raw_png))

        # All 5 paths must be unique
        paths = [r[2] for r in created_records]
        self.assertEqual(len(set(paths)), 5)

        # Verify across Community Feed, Detail, Citizen Dashboard, Officer Queue, Admin Dashboard, Track, Map
        _, comm = self._json_req("GET", "/complaints/community?page=1&limit=30")
        comm_by_tid = {item["tracking_id"]: item["image_path"] for item in comm["items"]}

        _, cit_list = self._json_req("GET", "/complaints", headers=cit_headers)
        cit_by_tid = {c["tracking_id"]: c["image_path"] for c in cit_list}

        _, adm_list = self._json_req("GET", "/complaints", headers=adm_headers)
        adm_by_tid = {c["tracking_id"]: c["image_path"] for c in adm_list}

        _, off_list = self._json_req("GET", "/complaints", headers=road_headers)
        off_by_tid = {c["tracking_id"]: c["image_path"] for c in off_list}

        _, map_items = self._json_req("GET", "/complaints/map")
        map_by_tid = {m["tracking_id"]: m["image_path"] for m in map_items}

        for cid, tid, img_path, expected_bytes in created_records:
            with urllib.request.urlopen(self.base[:-4] + img_path, timeout=10) as resp:
                self.assertEqual(resp.read(), expected_bytes)

            _, detail = self._json_req("GET", f"/complaints/{cid}", headers=cit_headers)
            self.assertEqual(detail["image_path"], img_path)

            _, tracked = self._json_req("GET", f"/complaints/track/{tid}")
            self.assertEqual(tracked["image_path"], img_path)

            self.assertEqual(comm_by_tid.get(tid), img_path)
            self.assertEqual(cit_by_tid.get(tid), img_path)
            self.assertEqual(adm_by_tid.get(tid), img_path)
            self.assertEqual(map_by_tid.get(tid), img_path)
            if tid == created_records[0][1]:
                self.assertEqual(off_by_tid.get(tid), img_path)

    def test_09_citizen_replace_photo_and_delete_protection(self):
        cit_tok, _ = self._login("citizen@civicconnect.in", "Citizen@123")
        cit_headers = {"Authorization": f"Bearer {cit_tok}"}
        off_tok, _ = self._login("officer@civicconnect.in", "Officer@123")
        off_headers = {"Authorization": f"Bearer {off_tok}"}
        adm_tok, _ = self._login("admin@civicconnect.in", "Admin@123")
        adm_headers = {"Authorization": f"Bearer {adm_tok}"}

        other_email = f"other_{uuid.uuid4().hex[:6]}@civicconnect.in"
        code_reg, reg = self._json_req(
            "POST",
            "/auth/register",
            {"full_name": "Other Citizen", "email": other_email, "password": "StrongPass@123"},
        )
        self.assertEqual(code_reg, 201)
        other_headers = {"Authorization": f"Bearer {reg['access_token']}"}

        # Create 2 complaints by citizen@civicconnect.in with initial photos
        png_a1 = _make_png_bytes((110, 40, 40), add_pothole_pattern=True)
        png_b1 = _make_png_bytes((40, 110, 40), add_pothole_pattern=False)
        _, comp_a = self._multipart_req(
            "/complaints",
            {
                "title": "Garbage bin overflow near Town Hall",
                "description": "Original garbage complaint waiting for updated photo.",
                "category": "Garbage accumulation",
                "priority": "High",
                "latitude": "13.3150",
                "longitude": "75.7710",
                "address": "Town Hall Circle, Chikkamagaluru",
                "ward_area": "Ward 10",
            },
            files_list=[("images", ("a1.png", png_a1, "image/png"))],
            headers=cit_headers,
        )
        _, comp_b = self._multipart_req(
            "/complaints",
            {
                "title": "Broken streetlight near District Hospital",
                "description": "Streetlight dark near casualty gate entrance.",
                "category": "Broken streetlights",
                "priority": "Medium",
                "latitude": "13.3195",
                "longitude": "75.7755",
                "address": "Hospital Road, Chikkamagaluru",
                "ward_area": "Ward 11",
            },
            files_list=[("images", ("b1.png", png_b1, "image/png"))],
            headers=cit_headers,
        )

        cid_a, tid_a, old_path_a = comp_a["id"], comp_a["tracking_id"], comp_a["image_path"]
        cid_b, tid_b, old_path_b = comp_b["id"], comp_b["tracking_id"], comp_b["image_path"]

        # Non-owner citizen & officer cannot replace photo or delete
        png_a2 = _make_png_bytes((20, 160, 190), add_pothole_pattern=True)
        code_unauth_photo, _ = self._multipart_req(
            f"/complaints/{cid_a}/photo",
            {},
            file_tuple=("hack.png", png_a2, "image/png"),
            headers=other_headers,
        )
        self.assertEqual(code_unauth_photo, 403)

        code_unauth_del, _ = self._json_req("DELETE", f"/complaints/{cid_a}", headers=other_headers)
        self.assertEqual(code_unauth_del, 403)

        code_off_del, _ = self._json_req("DELETE", f"/complaints/{cid_a}", headers=off_headers)
        self.assertEqual(code_off_del, 403)

        # Invalid image fails gracefully and preserves original photo
        code_bad_img, _ = self._multipart_req(
            f"/complaints/{cid_a}/photo",
            {},
            file_tuple=("spoof.jpg", b"INVALID_BYTES_XYZ", "image/jpeg"),
            headers=cit_headers,
        )
        self.assertEqual(code_bad_img, 400)
        _, check_orig = self._json_req("GET", f"/complaints/{cid_a}", headers=cit_headers)
        self.assertEqual(check_orig["image_path"], old_path_a)

        # Owner replaces photo on BOTH complaints with distinct images; metadata unchanged
        png_b2 = _make_png_bytes((210, 180, 40), add_pothole_pattern=False)
        code_rep_a, rep_a = self._multipart_req(
            f"/complaints/{cid_a}/photo",
            {},
            file_tuple=("a2.png", png_a2, "image/png"),
            headers=cit_headers,
        )
        self.assertEqual(code_rep_a, 200)
        self.assertEqual(rep_a["tracking_id"], tid_a)
        self.assertEqual(rep_a["category"], "Garbage accumulation")
        self.assertEqual(rep_a["priority"], "High")
        self.assertIsNone(rep_a["ai_predicted_category"])
        self.assertNotEqual(rep_a["image_path"], old_path_a)

        code_rep_b, rep_b = self._multipart_req(
            f"/complaints/{cid_b}/photo",
            {},
            file_tuple=("b2.png", png_b2, "image/png"),
            headers=cit_headers,
        )
        self.assertEqual(code_rep_b, 200)
        self.assertEqual(rep_b["tracking_id"], tid_b)
        self.assertEqual(rep_b["category"], "Broken streetlights")
        self.assertNotEqual(rep_b["image_path"], old_path_b)
        self.assertNotEqual(rep_b["image_path"], rep_a["image_path"])

        # New photo bytes served cleanly & consistent across Community, Track, Citizen, Admin
        with urllib.request.urlopen(self.base[:-4] + rep_a["image_path"], timeout=10) as resp:
            self.assertEqual(resp.read(), png_a2)
        with urllib.request.urlopen(self.base[:-4] + rep_b["image_path"], timeout=10) as resp:
            self.assertEqual(resp.read(), png_b2)

        _, comm = self._json_req("GET", "/complaints/community?page=1&limit=30")
        comm_map = {x["tracking_id"]: x["image_path"] for x in comm["items"]}
        self.assertEqual(comm_map.get(tid_a), rep_a["image_path"])
        self.assertEqual(comm_map.get(tid_b), rep_b["image_path"])

        _, adm_all = self._json_req("GET", "/complaints", headers=adm_headers)
        adm_map = {x["tracking_id"]: x["image_path"] for x in adm_all}
        self.assertEqual(adm_map.get(tid_a), rep_a["image_path"])
        self.assertEqual(adm_map.get(tid_b), rep_b["image_path"])

        _, tr_a = self._json_req("GET", f"/complaints/track/{tid_a}")
        self.assertEqual(tr_a["image_path"], rep_a["image_path"])
        self.assertFalse(tr_a["is_owner"])

        # Privacy-safe community ownership check: True only for owner, False for anonymous/other user, zero PII
        _, comm_owner = self._json_req("GET", "/complaints/community?page=1&limit=30", headers=cit_headers)
        owner_flags = {x["tracking_id"]: x["is_owner"] for x in comm_owner["items"]}
        self.assertTrue(owner_flags.get(tid_a))
        self.assertTrue(owner_flags.get(tid_b))

        _, comm_other = self._json_req("GET", "/complaints/community?page=1&limit=30", headers=other_headers)
        other_flags = {x["tracking_id"]: x["is_owner"] for x in comm_other["items"]}
        self.assertFalse(other_flags.get(tid_a))
        self.assertFalse(other_flags.get(tid_b))
        for item in comm_other["items"]:
            self.assertNotIn("citizen_id", item)
            self.assertNotIn("citizen_name", item)

        # Citizen CAN delete their own active complaints regardless of status (Submitted, Assigned, Accepted, In Progress)
        sani_tok, _ = self._login("sanitation.officer@civicconnect.in", "Officer@123")
        sani_headers = {"Authorization": f"Bearer {sani_tok}"}
        code_acc, _ = self._json_req(
            "POST", f"/complaints/{cid_a}/accept", {"remarks": "Inspecting garbage bin"}, headers=sani_headers
        )
        self.assertEqual(code_acc, 200)
        code_prog, prog = self._json_req(
            "PATCH", f"/complaints/{cid_a}/status", {"status": "In Progress"}, headers=sani_headers
        )
        self.assertEqual(code_prog, 200)
        self.assertEqual(prog["status"], "In Progress")

        code_del_a, del_res_a = self._json_req("DELETE", f"/complaints/{cid_a}", headers=cit_headers)
        self.assertEqual(code_del_a, 200)
        self.assertEqual(del_res_a["status"], "deleted")

        # Owner deletes eligible complaint B (Submitted -> soft delete)
        code_del_b, del_res = self._json_req("DELETE", f"/complaints/{cid_b}", headers=cit_headers)
        self.assertEqual(code_del_b, 200)
        self.assertEqual(del_res["status"], "deleted")

        # Finalized Resolved complaint protected by default policy with clear explanation
        _, cit_list_now = self._json_req("GET", "/complaints", headers=cit_headers)
        resolved_item = next((x for x in cit_list_now if x["status"] == "Resolved"), None)
        if resolved_item:
            code_res_del, err_res_del = self._json_req(
                "DELETE", f"/complaints/{resolved_item['id']}", headers=cit_headers
            )
            self.assertEqual(code_res_del, 400)
            self.assertIn("resolved", err_res_del["detail"].lower())

        # Deleted complaints hidden everywhere (dashboards, community, tracking, map, officer)
        code_get_b, _ = self._json_req("GET", f"/complaints/{cid_b}", headers=cit_headers)
        self.assertEqual(code_get_b, 404)
        code_trk_b, _ = self._json_req("GET", f"/complaints/track/{tid_b}")
        self.assertEqual(code_trk_b, 404)
        _, comm_after = self._json_req("GET", "/complaints/community?page=1&limit=30")
        self.assertFalse(any(x["tracking_id"] == tid_b for x in comm_after["items"]))
        self.assertFalse(any(x["tracking_id"] == tid_a for x in comm_after["items"]))
        _, map_after = self._json_req("GET", "/complaints/map")
        self.assertFalse(any(x["tracking_id"] == tid_b for x in map_after))
        _, cit_after = self._json_req("GET", "/complaints", headers=cit_headers)
        self.assertFalse(any(x["tracking_id"] == tid_b for x in cit_after))
        self.assertFalse(any(x["tracking_id"] == tid_a for x in cit_after))
        _, sani_after = self._json_req("GET", "/complaints", headers=sani_headers)
        self.assertFalse(any(x["tracking_id"] == tid_a for x in sani_after))

        # Audit logs record both actions
        _, logs = self._json_req("GET", "/admin/audit-logs", headers=adm_headers)
        actions = {l["action"] for l in logs}
        self.assertIn("COMPLAINT_PHOTO_REPLACED", actions)
        self.assertIn("COMPLAINT_DELETED", actions)

    def test_10_three_visibly_different_uploads_across_all_views(self):
        cit_tok, _ = self._login("citizen@civicconnect.in", "Citizen@123")
        cit_headers = {"Authorization": f"Bearer {cit_tok}"}
        adm_tok, _ = self._login("admin@civicconnect.in", "Admin@123")
        adm_headers = {"Authorization": f"Bearer {adm_tok}"}
        road_tok, _ = self._login("officer@civicconnect.in", "Officer@123")
        road_headers = {"Authorization": f"Bearer {road_tok}"}
        sani_tok, _ = self._login("sanitation.officer@civicconnect.in", "Officer@123")
        sani_headers = {"Authorization": f"Bearer {sani_tok}"}

        # 3 visibly different multi-element scenes (Garbage, Water leakage, Pothole)
        img_garbage = np.full((300, 400, 3), (60, 130, 55), dtype=np.uint8)
        cv2.rectangle(img_garbage, (40, 120), (360, 280), (45, 85, 110), -1)
        _, buf_g = cv2.imencode(".png", img_garbage)

        img_water = np.full((320, 440, 3), (200, 150, 40), dtype=np.uint8)
        cv2.line(img_water, (20, 160), (420, 160), (240, 230, 180), 18)
        _, buf_w = cv2.imencode(".png", img_water)

        img_pothole = _make_png_bytes((52, 54, 58), add_pothole_pattern=True)

        cases = [
            ("Garbage accumulation", "KSRTC real garbage pile test", buf_g.tobytes(), sani_headers),
            ("Water leakage", "Basavanahalli real pipe leak test", buf_w.tobytes(), None),
            ("Potholes and road damage", "Market Road real crater test", img_pothole, road_headers),
        ]

        created = []
        for idx, (cat, title, png_bytes, off_hdr) in enumerate(cases):
            code, res = self._multipart_req(
                "/complaints",
                {
                    "title": title,
                    "description": f"Real photo verification for {cat}.",
                    "category": cat,
                    "priority": "High",
                    "latitude": str(13.3140 + idx * 0.002),
                    "longitude": str(75.7730 + idx * 0.002),
                    "address": f"Verified Spot {idx + 1}, Chikkamagaluru",
                    "ward_area": f"Ward {idx + 2}",
                },
                files_list=[("images", (f"scene_{idx}.png", png_bytes, "image/png"))],
                headers=cit_headers,
            )
            self.assertEqual(code, 201)
            self.assertEqual(res["category"], cat)
            self.assertIsNone(res["ai_predicted_category"])
            created.append((res["id"], res["tracking_id"], res["image_path"], png_bytes, off_hdr))

        # Every stored URL & disk file must be unique and match exact bytes
        self.assertEqual(len({c[2] for c in created}), 3)

        _, comm = self._json_req("GET", "/complaints/community?page=1&page_size=50")
        comm_map = {x["tracking_id"]: x["image_path"] for x in comm["items"]}
        _, cit_all = self._json_req("GET", "/complaints", headers=cit_headers)
        cit_map = {x["tracking_id"]: x["image_path"] for x in cit_all}
        _, adm_all = self._json_req("GET", "/complaints", headers=adm_headers)
        adm_map = {x["tracking_id"]: x["image_path"] for x in adm_all}

        for cid, tid, img_path, raw_bytes, off_hdr in created:
            with urllib.request.urlopen(self.base[:-4] + img_path, timeout=10) as resp:
                self.assertEqual(resp.status, 200)
                self.assertEqual(resp.read(), raw_bytes)

            _, det = self._json_req("GET", f"/complaints/{cid}", headers=cit_headers)
            self.assertEqual(det["image_path"], img_path)
            self.assertEqual(comm_map.get(tid), img_path)
            self.assertEqual(cit_map.get(tid), img_path)
            self.assertEqual(adm_map.get(tid), img_path)
            if off_hdr:
                _, off_all = self._json_req("GET", "/complaints", headers=off_hdr)
                off_map = {x["tracking_id"]: x["image_path"] for x in off_all}
                self.assertEqual(off_map.get(tid), img_path)


if __name__ == "__main__":
    unittest.main(verbosity=2)
