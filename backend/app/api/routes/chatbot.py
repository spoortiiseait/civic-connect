from fastapi import APIRouter

from app.schemas.chatbot import ChatbotRequest, ChatbotResponse
from app.services.chatbot_service import answer_civic_query

router = APIRouter(prefix="/chatbot", tags=["Civic AI Assistant"])


@router.post("/ask", response_model=ChatbotResponse)
def ask_chatbot(payload: ChatbotRequest):
    return answer_civic_query(payload.message, payload.language)
