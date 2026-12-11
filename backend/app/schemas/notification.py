from datetime import datetime
from typing import Optional
from pydantic import BaseModel


class NotificationOut(BaseModel):
    id: int
    user_id: int
    complaint_id: Optional[int] = None
    title: str
    message: str
    type: str
    channel: str
    is_read: bool
    created_at: datetime

    model_config = {"from_attributes": True}
