# Civic Connect — AI-Based Smart Civic Issue Reporting and Management System

> **Pilot Coverage:** Chikkamagaluru, Karnataka, India  
> **Architecture:** FastAPI + SQLAlchemy 2.0 + React 18 + Tailwind CSS + OpenStreetMap (Leaflet) + OpenCV / YOLOv8n Pipeline

---

## 1. Overview & Governance Purpose

**Civic Connect** is an end-to-end civic governance and grievance management platform enabling citizens, municipal department officers, and city administrators to report, verify, route, resolve, and audit public infrastructure issues transparently.

### Supported Roles
1. **Citizen**: Report issues (with photo, map pin/GPS, voice input in EN/KN/HI), upvote nearby duplicate complaints, track status timelines, confirm resolution with star ratings/feedback, or reopen unresolved issues.
2. **Department Officer**: View priority-ordered department queue, inspect coordinates/photos, accept or reject (with mandatory reason), update status/remarks, upload after-repair proof photos, and inspect SLA overdue flags.
3. **Super Admin**: Monitor live KPIs, category/priority/area/monthly/daily Recharts analytics, department resolution times, SLA escalations, user/department/system-setting management, audit logs, and CSV export.

---

## 2. Technology Stack

- **Frontend**: React 18, Vite, Tailwind CSS, Motion (`motion/react` with `reducedMotion="user"`), React Router v6, Axios, Lucide React, Recharts, Leaflet & React Leaflet (OpenStreetMap).
- **Backend**: Python 3.11, FastAPI, Uvicorn, SQLAlchemy 2.0, Pydantic v2, PyJWT, `bcrypt`, sliding-window rate limiter, Pillow/magic-byte upload validation, AuditLog tracking, asynchronous SLA escalation scheduler.
- **Database**: 16 normalized tables (`users`, `departments`, `department_members`, `complaints`, `complaint_media`, `complaint_assignments`, `complaint_status_history`, `complaint_supports`, `complaint_comments`, `complaint_notifications`, `complaint_verifications`, `ai_analysis_results`, `complaint_escalations`, `complaint_flags`, `audit_logs`, `system_settings`) supporting SQLite (`backend/civic_connect_demo.db`) and MySQL 8.4 (`PyMySQL`), managed via idempotent versioned migrations (`app/migrations/runner.py`) + Alembic config (`alembic.ini`, `alembic/env.py`).
- **AI / Computer Vision**: Backend Google Gemini integration (`GEMINI_API_KEY`, optional, never exposed to client) + deterministic safety priority floor + OpenCV (`opencv-python-headless`) spatial/texture analyzer + complete `YOLOv8n` dataset-prep, deduplication, training, evaluation, and ONNX/PyTorch inference pipeline (`backend/ai_pipeline/`).

---

## 3. Folder Structure

```text
civil connect1/
├── .gitignore
├── README.md
├── backend/
│   ├── .env.example
│   ├── alembic.ini
│   ├── alembic/env.py
│   ├── requirements.txt
│   ├── ai_pipeline/
│   │   ├── requirements-ai.txt
│   │   ├── dataset_registry.py
│   │   ├── prepare_dataset.py
│   │   ├── train_yolo.py
│   │   ├── evaluate_model.py
│   │   └── inference.py
│   ├── tests/
│   │   └── test_civic_connect.py
│   ├── uploads/
│   └── app/
│       ├── main.py
│       ├── api/ (deps.py, routes/*)
│       ├── core/ (config.py, database.py, security.py, rate_limit.py, upload_security.py)
│       ├── migrations/ (runner.py)
│       ├── models/ (16 normalized models: user, department, department_member, complaint, complaint_media, complaint_assignment, complaint_comment, complaint_verification, ai_analysis_result, complaint_escalation, complaint_flag, complaint_support, status_history, notification, audit_log, system_setting)
│       ├── schemas/
│       ├── services/ (ai_service, gemini_service, audit_service, chatbot_service, department_service, duplicate_service, notification_service)
│       ├── workers/ (sla_scheduler)
│       └── utils/seed.py
└── frontend/
    ├── .env.example
    ├── package.json
    ├── vite.config.js
    ├── tailwind.config.js
    ├── tests/frontend.test.mjs
    └── src/
        ├── App.jsx
        ├── components/ (AIAnalysisCard, ChatbotWidget, CivicMap, ComplaintDetailModal, CountUpNumber, VoiceReporter, etc.)
        ├── context/ (AuthContext, LanguageContext, ThemeContext, ToastContext)
        ├── layouts/ (PublicLayout, DashboardLayout)
        ├── pages/ (LandingPage, CommunityFeedPage, CivicMapPage, LoginPage, RegisterPage, CitizenDashboard, ReportIssuePage, OfficerDashboard, AdminDashboard, TrackComplaintPage, NotificationsPage, ProfilePage)
        ├── services/
        └── utils/ (constants.js, formatters.js, translations.js)
```

---

## 4. Database Setup & Migrations (SQLite & MySQL 8.4)

### Active Development Mode (SQLite)
- `backend/.env` is currently configured with `DB_MODE=sqlite` pointing to `backend/civic_connect_demo.db` so existing records stay intact and no database password is exposed.
- On startup, `app/migrations/runner.py` checks `schema_migrations` and safely upgrades columns/tables without overwriting existing records.

### Switching to MySQL 8.4 (Production / Target)
1. Create the database in MySQL 8.4:
   ```sql
   CREATE DATABASE IF NOT EXISTS civic_connect CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Edit `backend/.env`:
   ```env
   DB_MODE=mysql
   DATABASE_URL=mysql+pymysql://root:YOUR_ACTUAL_PASSWORD@localhost:3306/civic_connect
   ```
3. Run initialization and seeding:
   ```powershell
   cd "c:\Users\SPOORTHI M S\Desktop\civil connect1\backend"
   .\.venv\Scripts\python.exe -m app.utils.seed
   ```
   *(Alembic config is also provided in `backend/alembic.ini` and `backend/alembic/env.py` for standard Alembic workflows when `alembic` is installed.)*

### Optional Google Gemini API & SLA Scheduler (`backend/.env`)
- `GEMINI_API_KEY=your_gemini_api_key_here` *(leave blank to run in offline local OpenCV + rule-based fallback mode without interruption; use `POST /api/ai/retry/{complaint_id}` to re-run analysis)*
- `GEMINI_MODEL=gemini-2.0-flash`
- `SLA_CHECK_INTERVAL_SECONDS=300` *(periodic background SLA check interval)*

---

## 5. AI Pipeline & Dataset Preparation (`backend/ai_pipeline/`)

Civic Connect **strictly separates** preliminary OpenCV heuristic analysis from trained YOLOv8n object detection:
- **No trained weights loaded by default**: Until you train/place `backend/ai_pipeline/weights/civic_yolov8n.onnx` (or `.pt`), `GET /api/health` reports `weights_loaded: false`, `POST /api/ai/analyze` returns `is_preliminary: true`, `confidence: null`, `detections: []`, and displays a **Preliminary Heuristic** badge requiring citizen confirmation.
- **Pothole vs Waterlogging fix**: Uses ground-ROI Laplacian roughness, dark cavity contour contrast, specular smoothness, and wet-pothole sky-reflection guards instead of naive global blue HSV pixel ratios, with non-mutually-exclusive scoring and uncertainty flagging.

### Public Datasets & Licenses Documented in `dataset_registry.py`
- **RDD2022** (`https://github.com/sekilab/RoadDamageDetector`, ~12.36 GB, 47,420 images, CC BY-SA 4.0 / MIT): maps `D00`, `D10`, `D20`, `D40` → `Potholes and road damage`.
- **TACO** (`https://zenodo.org/records/3354286`, ~1.1 GB, ~1,500 images, CC BY 4.0): maps litter annotations → `Garbage accumulation`.
- **Kaggle / Roboflow Universe**: supplemental community datasets required for `Broken streetlights`, `Drainage problems`, `Water leakage`, `Waterlogging`, `Sanitation problems`, and `Damaged footpaths`.

### Training Commands (Free GPU e.g. Google Colab T4 Recommended)
```powershell
pip install -r backend/ai_pipeline/requirements-ai.txt
python -m ai_pipeline.prepare_dataset --rdd-dir ./datasets/RDD2022/India --taco-json ./datasets/TACO/annotations.json --taco-images ./datasets/TACO/data --out-dir ./datasets/yolo_civic
python -m ai_pipeline.train_yolo --data ./datasets/yolo_civic/data.yaml --epochs 50 --batch 16 --device 0
python -m ai_pipeline.evaluate_model --weights ./ai_pipeline/weights/civic_yolov8n.pt --data ./datasets/yolo_civic/data.yaml --split test
```

---

## 6. Startup & Testing Commands (Windows PowerShell)

### Start Backend
```powershell
cd "c:\Users\SPOORTHI M S\Desktop\civil connect1\backend"
.\.venv\Scripts\uvicorn.exe app.main:app --reload --host 127.0.0.1 --port 8000
```

### Start Frontend
```powershell
cd "c:\Users\SPOORTHI M S\Desktop\civil connect1\frontend"
npm run dev
```

### Run Tests & Production Build
```powershell
# Backend integration & unit tests
cd "c:\Users\SPOORTHI M S\Desktop\civil connect1\backend"
.\.venv\Scripts\python.exe -m unittest tests/test_civic_connect.py -v

# Frontend unit tests & Vite build
cd "c:\Users\SPOORTHI M S\Desktop\civil connect1\frontend"
node --test tests/frontend.test.mjs
npm run build
```

### Key Local URLs
- **Web App**: `http://127.0.0.1:5173/` (also `/community`, `/map`, `/track`, `/citizen`, `/report`, `/officer`, `/admin`)
- **API Docs (Swagger)**: `http://127.0.0.1:8000/docs`
- **Health Check**: `http://127.0.0.1:8000/api/health`

---

## 7. Demo Accounts

| Role | Email | Password |
| --- | --- | --- |
| **Citizen** | `citizen@civicconnect.in` | `Citizen@123` |
| **Road Officer** | `officer@civicconnect.in` | `Officer@123` |
| **Sanitation Officer** | `sanitation.officer@civicconnect.in` | `Officer@123` |
| **Super Admin** | `admin@civicconnect.in` | `Admin@123` |

---

## 8. Production Deployment Guide (GitHub Pages + FastAPI Backend)

> **Important:** GitHub Pages hosts **only static frontend files (`frontend/dist`)** and cannot run Python/FastAPI or host a database. To enable online login, registration, live municipal metrics, and complaint submissions on `https://spoortiiseait.github.io/civic-connect/`, deploy `backend/` separately and connect it via `VITE_API_BASE_URL`.

### Step A — Deploy FastAPI Backend & Persistent Database (Render)
1. Sign in to [Render](https://dashboard.render.com) → **New + → Blueprint** and select `spoortiiseait/civic-connect` (automatically reads `render.yaml`, creating a managed PostgreSQL database `civic-connect-db` and FastAPI web service `civic-connect-api`).
2. Manual Web Service settings (if not using Blueprint):
   - **Root Directory:** `backend`
   - **Build Command:** `pip install -r requirements.txt`
   - **Start Command:** `uvicorn app.main:app --host 0.0.0.0 --port $PORT`
   - **Health Check Path:** `/api/health`
3. Required Backend Environment Variables:
   - `APP_ENV=production`
   - `DEBUG=false`
   - `DB_MODE=postgresql` *(or `mysql` for MySQL 8.4; Neon/Render `postgresql://...` URLs are auto-detected)*
   - `DATABASE_URL=<your PostgreSQL (Render/Neon) or MySQL connection string>`
   - `SECRET_KEY=<long random secret>`
   - `CORS_ORIGINS=https://spoortiiseait.github.io,https://sportiiseait.github.io,http://localhost:5173,http://127.0.0.1:5173`
   - Optional: `GEMINI_API_KEY`, `UPLOAD_DIR` (persistent disk mount path for production photos), and `SMTP_*` variables.
4. Verify your backend URL returns `{"status": "ok"}` at `https://<your-backend-url>/api/health`.

### Step B — Connect GitHub Pages Frontend to Deployed Backend
1. In GitHub repo **Settings → Pages → Build and deployment → Source**, ensure **GitHub Actions** is selected.
2. In **Settings → Secrets and variables → Actions → Variables**, add:
   - Name: `VITE_API_BASE_URL`
   - Value: `https://<your-backend-url>` *(no trailing `/` or `/api`)*
3. Open **Actions → Deploy Civic Connect Frontend to GitHub Pages → Run workflow (`main`)**.
4. Once complete, visit `https://spoortiiseait.github.io/civic-connect/` and verify live municipal metrics and Citizen Login.
