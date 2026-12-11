import logging
import smtplib
from email.message import EmailMessage
from typing import Optional

from sqlalchemy.orm import Session

from app.core.config import settings
from app.models.notification import Notification
from app.models.user import User

logger = logging.getLogger("civic_connect.notifications")


class EmailNotificationAdapter:
    """SMTP email service; disabled when SMTP_HOST is not configured."""

    @staticmethod
    def is_configured() -> bool:
        return bool(settings.SMTP_HOST.strip())

    @staticmethod
    def send(recipient_email: str, subject: str, body: str) -> str:
        if not settings.SMTP_HOST.strip():
            return "not_configured"
        try:
            msg = EmailMessage()
            msg["Subject"] = subject
            msg["From"] = settings.SMTP_FROM
            msg["To"] = recipient_email
            msg.set_content(body)
            with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT, timeout=5) as server:
                server.starttls()
                if settings.SMTP_USER and settings.SMTP_PASSWORD:
                    server.login(settings.SMTP_USER, settings.SMTP_PASSWORD)
                server.send_message(msg)
            return "sent"
        except Exception as exc:
            logger.warning("Email delivery error for %s: %s", recipient_email, exc)
            return "delivery_failed"


def create_notification(
    db: Session,
    user: User,
    title: str,
    message: str,
    notif_type: str = "info",
    complaint_id: Optional[int] = None,
) -> Notification:
    notif = Notification(
        user_id=user.id,
        complaint_id=complaint_id,
        title=title,
        message=message,
        type=notif_type,
        channel="in_app",
        is_read=False,
    )
    db.add(notif)

    if EmailNotificationAdapter.is_configured():
        EmailNotificationAdapter.send(user.email, f"[Civic Connect] {title}", message)

    return notif


def notify_admins(
    db: Session,
    title: str,
    message: str,
    notif_type: str = "warning",
    complaint_id: Optional[int] = None,
) -> None:
    admins = db.query(User).filter(User.role == "admin", User.is_active.is_(True)).all()
    for adm in admins:
        create_notification(
            db=db,
            user=adm,
            title=title,
            message=message,
            notif_type=notif_type,
            complaint_id=complaint_id,
        )
