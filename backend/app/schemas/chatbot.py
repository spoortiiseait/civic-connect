from typing import List, Literal
from pydantic import BaseModel, Field, field_validator


class ChatbotRequest(BaseModel):
    message: str = Field(..., min_length=1, max_length=500)
    language: Literal["en", "kn", "hi"] = "en"

    @field_validator("message")
    @classmethod
    def validate_non_blank_message(cls, value: str) -> str:
        cleaned = value.strip()
        if not cleaned:
            raise ValueError("Message cannot be empty or whitespace only.")
        return cleaned


class ChatbotResponse(BaseModel):
    reply: str
    language: str
    suggested_actions: List[str] = []
    mode: str = "rule_based_faq"
