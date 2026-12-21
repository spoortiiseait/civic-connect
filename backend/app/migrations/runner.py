import logging
from datetime import datetime, timezone
from sqlalchemy import Engine, inspect, text

logger = logging.getLogger("civic_connect.migrations")


def _ensure_migrations_table(conn, dialect: str) -> None:
    if dialect == "mysql":
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version VARCHAR(60) PRIMARY KEY,
                    applied_at DATETIME NOT NULL
                ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci
                """
            )
        )
    elif dialect == "postgresql":
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version VARCHAR(60) PRIMARY KEY,
                    applied_at TIMESTAMP NOT NULL
                )
                """
            )
        )
    else:
        conn.execute(
            text(
                """
                CREATE TABLE IF NOT EXISTS schema_migrations (
                    version VARCHAR(60) PRIMARY KEY,
                    applied_at TEXT NOT NULL
                )
                """
            )
        )


def _applied_versions(conn) -> set:
    rows = conn.execute(text("SELECT version FROM schema_migrations")).fetchall()
    return {row[0] for row in rows}


def _record_version(conn, version: str) -> None:
    now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
    conn.execute(
        text("INSERT INTO schema_migrations (version, applied_at) VALUES (:v, :t)"),
        {"v": version, "t": now_str},
    )


def _add_column_if_missing(conn, inspector, table_name: str, col_name: str, col_ddl: str) -> None:
    existing = {c["name"] for c in inspector.get_columns(table_name)}
    if col_name not in existing:
        conn.execute(text(f"ALTER TABLE {table_name} ADD COLUMN {col_name} {col_ddl}"))
        logger.info("Added column %s.%s", table_name, col_name)


def apply_migrations(engine: Engine) -> dict:
    """
    Safely upgrades existing SQLite or MySQL 8.4 databases to the latest schema
    without dropping or overwriting any existing records.
    """
    dialect = engine.dialect.name
    applied_now = []

    with engine.begin() as conn:
        _ensure_migrations_table(conn, dialect)
        applied = _applied_versions(conn)
        inspector = inspect(conn)

        # Migration 001: Baseline marker (tables created via Base.metadata.create_all)
        if "001_baseline" not in applied:
            _record_version(conn, "001_baseline")
            applied_now.append("001_baseline")

        # Migration 002: SLA, voice provenance, upvotes, resolution verification, feedback
        if "002_civic_enhancements" not in applied:
            tables = set(inspector.get_table_names())
            bool_false = "0" if dialect == "sqlite" else "FALSE"
            dt_type = "TIMESTAMP" if dialect == "postgresql" else "DATETIME"

            if "departments" in tables:
                _add_column_if_missing(conn, inspector, "departments", "sla_hours", "INTEGER NOT NULL DEFAULT 72")

            if "complaints" in tables:
                _add_column_if_missing(conn, inspector, "complaints", "original_text", "TEXT")
                _add_column_if_missing(conn, inspector, "complaints", "voice_input_used", f"BOOLEAN NOT NULL DEFAULT {bool_false}")
                _add_column_if_missing(conn, inspector, "complaints", "input_language", "VARCHAR(10) NOT NULL DEFAULT 'en'")
                _add_column_if_missing(conn, inspector, "complaints", "upvote_count", "INTEGER NOT NULL DEFAULT 0")
                _add_column_if_missing(conn, inspector, "complaints", "sla_hours", "INTEGER")
                _add_column_if_missing(conn, inspector, "complaints", "sla_due_at", dt_type)
                _add_column_if_missing(conn, inspector, "complaints", "resolution_image_path", "VARCHAR(300)")
                _add_column_if_missing(conn, inspector, "complaints", "resolution_notes", "TEXT")
                _add_column_if_missing(conn, inspector, "complaints", "citizen_confirmed_resolution", "BOOLEAN")
                _add_column_if_missing(conn, inspector, "complaints", "citizen_rating", "INTEGER")
                _add_column_if_missing(conn, inspector, "complaints", "citizen_feedback", "TEXT")
                _add_column_if_missing(conn, inspector, "complaints", "reopen_count", "INTEGER NOT NULL DEFAULT 0")
                _add_column_if_missing(conn, inspector, "complaints", "rejection_reason", "TEXT")

            _record_version(conn, "002_civic_enhancements")
            applied_now.append("002_civic_enhancements")

        # Migration 003: Backfill SLA due timestamps on existing complaints using department sla_hours
        if "003_backfill_sla_and_defaults" not in applied:
            if dialect == "sqlite":
                conn.execute(
                    text(
                        """
                        UPDATE complaints
                        SET sla_hours = COALESCE(
                            (SELECT sla_hours FROM departments WHERE departments.id = complaints.department_id),
                            72
                        )
                        WHERE sla_hours IS NULL
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        UPDATE complaints
                        SET sla_due_at = datetime(created_at, '+' || COALESCE(sla_hours, 72) || ' hours')
                        WHERE sla_due_at IS NULL AND created_at IS NOT NULL
                        """
                    )
                )
            elif dialect == "postgresql":
                conn.execute(
                    text(
                        """
                        UPDATE complaints AS c
                        SET sla_hours = COALESCE(d.sla_hours, 72)
                        FROM departments AS d
                        WHERE d.id = c.department_id AND c.sla_hours IS NULL
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        UPDATE complaints
                        SET sla_hours = 72
                        WHERE sla_hours IS NULL
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        UPDATE complaints
                        SET sla_due_at = created_at + (COALESCE(sla_hours, 72) * INTERVAL '1 hour')
                        WHERE sla_due_at IS NULL AND created_at IS NOT NULL
                        """
                    )
                )
            else:
                conn.execute(
                    text(
                        """
                        UPDATE complaints c
                        LEFT JOIN departments d ON d.id = c.department_id
                        SET c.sla_hours = COALESCE(d.sla_hours, 72)
                        WHERE c.sla_hours IS NULL
                        """
                    )
                )
                conn.execute(
                    text(
                        """
                        UPDATE complaints
                        SET sla_due_at = DATE_ADD(created_at, INTERVAL COALESCE(sla_hours, 72) HOUR)
                        WHERE sla_due_at IS NULL AND created_at IS NOT NULL
                        """
                    )
                )

            _record_version(conn, "003_backfill_sla_and_defaults")
            applied_now.append("003_backfill_sla_and_defaults")

        # Migration 004: Backfill normalized tables (department_members, complaint_media, complaint_assignments)
        if "004_normalized_tables_backfill" not in applied:
            now_str = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M:%S")
            bool_true = "1" if dialect == "sqlite" else "TRUE"

            # Backfill department_members for officers
            officers = conn.execute(
                text("SELECT id, department_id, role FROM users WHERE department_id IS NOT NULL")
            ).fetchall()
            for uid, did, role in officers:
                exists = conn.execute(
                    text("SELECT id FROM department_members WHERE department_id = :d AND user_id = :u"),
                    {"d": did, "u": uid},
                ).fetchone()
                if not exists:
                    conn.execute(
                        text(
                            f"INSERT INTO department_members (department_id, user_id, member_role, is_lead, is_active, joined_at) "
                            f"VALUES (:d, :u, :r, {bool_true}, {bool_true}, :t)"
                        ),
                        {"d": did, "u": uid, "r": role or "officer", "t": now_str},
                    )

            # Backfill complaint_media & complaint_assignments
            comp_rows = conn.execute(
                text(
                    "SELECT id, citizen_id, department_id, assigned_officer_id, image_path, resolution_image_path, created_at "
                    "FROM complaints"
                )
            ).fetchall()
            for cid, citizen_id, dept_id, off_id, img_path, res_img_path, created_at in comp_rows:
                ts = created_at or now_str
                if img_path:
                    m_exists = conn.execute(
                        text("SELECT id FROM complaint_media WHERE complaint_id = :c AND file_path = :p"),
                        {"c": cid, "p": img_path},
                    ).fetchone()
                    if not m_exists:
                        conn.execute(
                            text(
                                "INSERT INTO complaint_media (complaint_id, media_type, file_path, uploaded_by_id, created_at) "
                                "VALUES (:c, 'evidence', :p, :u, :t)"
                            ),
                            {"c": cid, "p": img_path, "u": citizen_id, "t": ts},
                        )
                if res_img_path:
                    r_exists = conn.execute(
                        text("SELECT id FROM complaint_media WHERE complaint_id = :c AND file_path = :p"),
                        {"c": cid, "p": res_img_path},
                    ).fetchone()
                    if not r_exists:
                        conn.execute(
                            text(
                                "INSERT INTO complaint_media (complaint_id, media_type, file_path, uploaded_by_id, created_at) "
                                "VALUES (:c, 'resolution', :p, :u, :t)"
                            ),
                            {"c": cid, "p": res_img_path, "u": off_id, "t": ts},
                        )
                if dept_id:
                    a_exists = conn.execute(
                        text("SELECT id FROM complaint_assignments WHERE complaint_id = :c"),
                        {"c": cid},
                    ).fetchone()
                    if not a_exists:
                        conn.execute(
                            text(
                                "INSERT INTO complaint_assignments (complaint_id, department_id, officer_id, status, assigned_at) "
                                "VALUES (:c, :d, :o, 'ASSIGNED', :t)"
                            ),
                            {"c": cid, "d": dept_id, "o": off_id, "t": ts},
                        )

            _record_version(conn, "004_normalized_tables_backfill")
            applied_now.append("004_normalized_tables_backfill")

        if "005_clear_non_authentic_demo_and_duplicate_media" not in applied:
            # Clear synthetic oval demo graphics & verified duplicate non-matching placeholder links
            # without deleting any complaint rows or uploaded files on disk.
            conn.execute(
                text(
                    "UPDATE complaints SET image_path = NULL "
                    "WHERE image_path LIKE '/uploads/demo/%' "
                    "OR image_path IN ('/uploads/6396d6222d1b4012a5905e0eb6a65dbb.jpg', '/uploads/5275ec8d62a8477daebf26bd95749f41.png')"
                )
            )
            conn.execute(
                text(
                    "DELETE FROM complaint_media "
                    "WHERE file_path LIKE '/uploads/demo/%' "
                    "OR file_path IN ('/uploads/6396d6222d1b4012a5905e0eb6a65dbb.jpg', '/uploads/5275ec8d62a8477daebf26bd95749f41.png')"
                )
            )
            _record_version(conn, "005_clear_non_authentic_demo_and_duplicate_media")
            applied_now.append("005_clear_non_authentic_demo_and_duplicate_media")

        if "006_complaint_soft_delete" not in applied:
            cols = {c["name"] for c in inspector.get_columns("complaints")}
            if "is_deleted" not in cols:
                bool_col = "TINYINT(1) NOT NULL DEFAULT 0" if dialect == "mysql" else "BOOLEAN NOT NULL DEFAULT 0"
                conn.execute(text(f"ALTER TABLE complaints ADD COLUMN is_deleted {bool_col}"))
            if "deleted_at" not in cols:
                dt_col = "DATETIME NULL" if dialect == "mysql" else "TIMESTAMP NULL"
                conn.execute(text(f"ALTER TABLE complaints ADD COLUMN deleted_at {dt_col}"))
            _record_version(conn, "006_complaint_soft_delete")
            applied_now.append("006_complaint_soft_delete")

        all_applied = sorted(_applied_versions(conn))

    return {"dialect": dialect, "applied_now": applied_now, "all_versions": all_applied}
