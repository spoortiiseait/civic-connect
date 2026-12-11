from typing import List, Literal
from pydantic import BaseModel, Field


class ChatbotRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    language: Literal["en", "kn", "hi"] = "en"


class ChatbotResponse(BaseModel):
    reply: str
    language: str
    suggested_actions: List[str] = []
    mode: str = "rule_based_faq"
