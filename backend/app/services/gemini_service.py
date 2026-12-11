import json
import logging
import urllib.error
import urllib.request
from typing import Optional

from app.core.config import settings
from app.schemas.complaint import COMPLAINT_CATEGORIES

logger = logging.getLogger("civic_connect.gemini")

SAFETY_HIGH_KEYWORDS = [
    "live wire",
    "sparking",
    "electric shock",
    "open manhole",
    "collapsed",
    "sinkhole",
    "sewage overflow",
    "submerged",
    "gas leak",
    "flooded road",
]


def enforce_safety_priority_floor(text_blob: str, suggested_priority: str) -> tuple[str, bool]:
    """Deterministic safety rule ensuring hazardous incidents never stay Low/Medium."""
    lower = text_blob.lower()
    if any(kw in lower for kw in SAFETY_HIGH_KEYWORDS):
        if suggested_priority in ("Low", "Medium"):
            return "High", True
        if any(w in lower for w in ("live wire", "electric shock", "collapsed", "sinkhole")):
            return "Critical", True
    return suggested_priority, False


def analyze_with_gemini(
    title: str,
    description: str,
    selected_category: Optional[str] = None,
) -> Optional[dict]:
    """
    Calls Google Gemini REST API from the backend only when GEMINI_API_KEY is configured.
    Returns None cleanly if unconfigured or unreachable so local fallback executes seamlessly.
    """
    api_key = settings.GEMINI_API_KEY.strip()
    if not api_key:
        return None

    categories_list = ", ".join(COMPLAINT_CATEGORIES)
    prompt = (
        "You are a municipal civic grievance classifier for Chikkamagaluru, India.\n"
        f"Classify this issue into exactly one of: [{categories_list}].\n"
        "Respond ONLY with valid JSON containing keys:\n"
        '{"category": string, "priority": "Low"|"Medium"|"High"|"Critical", '
        '"summary": string, "recommended_action": string, "explanation": string}\n\n'
        f"Title: {title}\n"
        f"Description: {description}\n"
        f"Citizen Selected Category Hint: {selected_category or 'None'}\n"
    )

    url = (
        f"https://generativelanguage.googleapis.com/v1beta/models/"
        f"{settings.GEMINI_MODEL}:generateContent?key={api_key}"
    )
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"temperature": 0.1, "responseMimeType": "application/json"},
    }

    req = urllib.request.Request(
        url,
        data=json.dumps(payload).encode("utf-8"),
        headers={"Content-Type": "application/json"},
        method="POST",
    )

    try:
        with urllib.request.urlopen(req, timeout=10) as resp:
            body = json.loads(resp.read().decode("utf-8"))
        text_out = (
            body.get("candidates", [{}])[0]
            .get("content", {})
            .get("parts", [{}])[0]
            .get("text", "")
            .strip()
        )
        if not text_out:
            return None
        parsed = json.loads(text_out)
        cat = parsed.get("category")
        if cat not in COMPLAINT_CATEGORIES:
            cat = selected_category if selected_category in COMPLAINT_CATEGORIES else "Other public infrastructure problems"
        prio = parsed.get("priority", "Medium")
        if prio not in ("Low", "Medium", "High", "Critical"):
            prio = "Medium"
        return {
            "category": cat,
            "priority": prio,
            "summary": str(parsed.get("summary", ""))[:400],
            "recommended_action": str(parsed.get("recommended_action", ""))[:400],
            "explanation": str(parsed.get("explanation", ""))[:600],
        }
    except (urllib.error.URLError, TimeoutError, ValueError, KeyError, IndexError) as exc:
        logger.warning("Gemini API unavailable/failed, falling back to local classifier: %s", exc)
        return None
