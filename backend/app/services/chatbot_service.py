from app.schemas.chatbot import ChatbotResponse


def answer_civic_query(message: str, language: str = "en") -> ChatbotResponse:
    text = message.lower().strip()

    if any(k in text for k in ["reopen", "unresolved", "not fixed", "escalation", "overdue", "sla", "ಮರು", "ಬಾಕಿ", "पुनः", "समाधान नहीं"]):
        topic = "unresolved"
    elif any(k in text for k in ["report", "submit", "complaint", "issue", "file", "voice", "ದೂರು", "ವರದಿ", "शिकायत", "दर्ज"]):
        topic = "report"
    elif any(k in text for k in ["track", "tracking", "status check", "id", "ಟ್ರ್ಯಾಕ್", "ಸ್ಥಿತಿ", "ट्रैक"]):
        topic = "track"
    elif any(k in text for k in ["categor", "type", "pothole", "garbage", "streetlight", "waterlog", "ವರ್ಗ", "श्रेणी"]):
        topic = "categories"
    elif any(k in text for k in ["status", "mean", "verified", "reviewed", "assigned", "resolved", "rejected", "ಹಂತ", "स्थिति"]):
        topic = "statuses"
    elif any(k in text for k in ["department", "officer", "road", "sanitation", "water", "drainage", "ವಿಭಾಗ", "विभाग"]):
        topic = "departments"
    elif any(k in text for k in ["ai", "yolo", "opencv", "detect", "image", "photo", "ಎಐ", "एआई"]):
        topic = "ai"
    else:
        topic = "help"

    replies = {
        "en": {
            "report": (
                "To submit a complaint: 1) Log in as a Citizen and open 'Report an Issue'. "
                "2) Choose a category, enter or speak (mic button) the title & description, and optionally upload a photo. "
                "3) Pin the location on the Chikkamagaluru map or click 'Use GPS'. "
                "4) Review and submit to receive a unique Tracking ID like CC-2026-0001."
            ),
            "track": (
                "Enter your Tracking ID (e.g., CC-2026-0001) on the 'Track Complaint' page from the top menu "
                "or in your Citizen Dashboard to view status history and department updates."
            ),
            "categories": (
                "Supported categories: Potholes and road damage, Garbage accumulation, Broken streetlights, "
                "Drainage problems, Water leakage, Waterlogging, Sanitation problems, Damaged footpaths, "
                "and Other public infrastructure problems."
            ),
            "statuses": (
                "Status meanings: Submitted -> Reviewed -> Assigned -> Accepted -> In Progress -> Resolved. "
                "If an issue is invalid, it may be marked Rejected with a reason; if unresolved after repair, it can be Reopened."
            ),
            "departments": (
                "Department routing: Potholes & Footpaths -> Road Dept; Garbage & Sanitation -> Sanitation Dept; "
                "Streetlights -> Electrical Dept; Water Leakage -> Water Supply Dept; Drainage & Waterlogging -> Drainage Dept."
            ),
            "unresolved": (
                "If a resolved complaint is still not fixed, open it in your Citizen Dashboard and click 'Issue Remains Unresolved' "
                "to reopen it with a reason. Overdue complaints beyond their department SLA target are escalated to Super Admins."
            ),
            "ai": (
                "Civic Connect supports a YOLOv8n detection pipeline and currently runs preliminary OpenCV spatial/texture analysis "
                "when trained model weights are not loaded. Always confirm or edit the suggested category before submitting."
            ),
            "help": (
                "Hello! I am the Civic Connect FAQ Assistant. Ask me about: submitting complaints (including voice input), "
                "tracking IDs, categories, department routing, status meanings, or what to do if an issue remains unresolved."
            ),
        },
        "kn": {
            "report": (
                "ದೂರು ಸಲ್ಲಿಸಲು: 1) ನಾಗರಿಕರಾಗಿ ಲಾಗಿನ್ ಆಗಿ 'ದೂರು ಸಲ್ಲಿಸಿ' ತೆರೆಯಿರಿ. "
                "2) ವಿಭಾಗ ಆರಿಸಿ, ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಧ್ವನಿ (ಮೈಕ್) ಬಳಸಿ ವಿವರಿಸಿ, ಬೇಕಿದ್ದರೆ ಫೋಟೋ ಸೇರಿಸಿ. "
                "3) ಚಿಕ್ಕಮಗಳೂರು ನಕ್ಷೆಯಲ್ಲಿ ಸ್ಥಳ ಗುರುತಿಸಿ ಅಥವಾ GPS ಬಳಸಿ. 4) ಸಲ್ಲಿಸಿದ ನಂತರ CC-2026-XXXX ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ ಪಡೆಯಿರಿ."
            ),
            "track": (
                "ಮೇಲಿನ ಮೆನುವಿನಲ್ಲಿರುವ 'ದೂರು ಟ್ರ್ಯಾಕ್' ಪುಟದಲ್ಲಿ ನಿಮ್ಮ ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ (ಉದಾ: CC-2026-0001) ನಮೂದಿಸಿ ಹಂತಗಳ ಇತಿಹಾಸ ನೋಡಬಹುದು."
            ),
            "categories": (
                "ವಿಭಾಗಗಳು: ರಸ್ತೆ ಗುಂಡಿಗಳು ಮತ್ತು ಹಾನಿ, ಕಸದ ರಾಶಿ, ಹಾಳಾದ ಬೀದಿ ದೀಪಗಳು, ಒಳಚರಂಡಿ ಸಮಸ್ಯೆಗಳು, "
                "ನೀರಿನ ಸೋರಿಕೆ, ನೀರು ನಿಲ್ಲುವಿಕೆ (Waterlogging), ನೈರ್ಮಲ್ಯ ಸಮಸ್ಯೆಗಳು, ಹಾಳಾದ ಪಾದಚಾರಿ ಮಾರ್ಗಗಳು ಮತ್ತು ಇತರೆ ಮೂಲಸೌಕರ್ಯ."
            ),
            "statuses": (
                "ಹಂತಗಳು: ಸಲ್ಲಿಸಲಾಗಿದೆ (Submitted) -> ಪರಿಶೀಲಿಸಲಾಗಿದೆ (Reviewed) -> ನಿಯೋಜಿಸಲಾಗಿದೆ (Assigned) -> "
                "ಅಂಗೀಕರಿಸಲಾಗಿದೆ (Accepted) -> ಪ್ರಗತಿಯಲ್ಲಿದೆ (In Progress) -> ಪರಿಹರಿಸಲಾಗಿದೆ (Resolved)."
            ),
            "departments": (
                "ವಿಭಾಗ ಹಂಚಿಕೆ: ರಸ್ತೆ ಗುಂಡಿ/ಪಾದಚಾರಿ ಮಾರ್ಗ -> ರಸ್ತೆ ವಿಭಾಗ; ಕಸ/ನೈರ್ಮಲ್ಯ -> ನೈರ್ಮಲ್ಯ ವಿಭಾಗ; ಬೀದಿ ದೀಪ -> ವಿದ್ಯುತ್ ವಿಭಾಗ; "
                "ನೀರಿನ ಸೋರಿಕೆ -> ನೀರು ಸರಬರಾಜು ವಿಭಾಗ; ಒಳಚರಂಡಿ/ನೀರು ನಿಲ್ಲುವಿಕೆ -> ಒಳಚರಂಡಿ ವಿಭಾಗ."
            ),
            "unresolved": (
                "ದೂರು ಇನ್ನೂ ಪರಿಹಾರವಾಗದಿದ್ದರೆ, ನಿಮ್ಮ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ದೂರನ್ನು ತೆರೆದು 'ಸಮಸ್ಯೆ ಬಗೆಹರಿದಿಲ್ಲ (Reopen)' ಆಯ್ಕೆಯನ್ನು ಬಳಸಿ. "
                "SLA ಗಡುವು ಮೀರಿದ ದೂರುಗಳನ್ನು ನಿರ್ವಾಹಕರಿಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ."
            ),
            "ai": (
                "ತರಬೇತಿ ಪಡೆದ YOLO ಮಾದರಿ ಇಲ್ಲದಾಗ OpenCV ಪ್ರಾಥಮಿಕ ವಿಶ್ಲೇಷಣೆ ಬಳಸಲಾಗುತ್ತದೆ. ಸಲ್ಲಿಸುವ ಮೊದಲು ದಯವಿಟ್ಟು ವಿಭಾಗವನ್ನು ಖಚಿತಪಡಿಸಿ."
            ),
            "help": (
                "ನಮಸ್ಕಾರ! ನಾನು ಸಿವಿಕ್ ಕನೆಕ್ಟ್ ಸಹಾಯಕ. ದೂರು ಸಲ್ಲಿಕೆ, ಧ್ವನಿ ವರದಿ, ಟ್ರ್ಯಾಕಿಂಗ್, ವಿಭಾಗಗಳು ಅಥವಾ ಬಗೆಹರಿಯದ ದೂರುಗಳ ಬಗ್ಗೆ ಕೇಳಿ."
            ),
        },
        "hi": {
            "report": (
                "शिकायत दर्ज करने के लिए: 1) Citizen के रूप में लॉगिन करके 'Report an Issue' खोलें। "
                "2) श्रेणी चुनें, टाइप या वॉइस (माइक बटन) से विवरण दें और फोटो जोड़ें। "
                "3) चिक्कमगलुरु मैप पर स्थान चुनें या GPS का उपयोग करें। 4) सबमिट करने पर CC-2026-XXXX ट्रैकिंग आईडी मिलेगा।"
            ),
            "track": (
                "ऊपर मेनू से 'Track Complaint' पेज पर जाकर अपना ट्रैकिंग आईडी (जैसे CC-2026-0001) डालें और पूरा स्टेटस इतिहास देखें।"
            ),
            "categories": (
                "उपलब्ध श्रेणियाँ: गड्ढे और सड़क क्षति, कचरा जमाव, खराब स्ट्रीटलाइट, ड्रेनेज समस्या, "
                "पानी का रिसाव, जलभराव (Waterlogging), स्वच्छता समस्या, क्षतिग्रस्त फुटपाथ और अन्य सार्वजनिक बुनियादी ढांचा।"
            ),
            "statuses": (
                "स्थितियाँ: Submitted -> Reviewed -> Assigned -> Accepted -> In Progress -> Resolved. "
                "समाधान न होने पर Reopened और अमान्य होने पर कारण सहित Rejected किया जा सकता है।"
            ),
            "departments": (
                "विभाग आवंटन: गड्ढे/फुटपाथ -> रोड विभाग; कचरा/स्वच्छता -> स्वच्छता विभाग; "
                "स्ट्रीटलाइट -> इलेक्ट्रिकल विभाग; पानी का रिसाव -> जल विभाग; ड्रेनेज/जलभराव -> ड्रेनेज विभाग।"
            ),
            "unresolved": (
                "यदि Resolved होने के बाद भी समस्या बनी हुई है, तो अपने Citizen Dashboard में 'Issue Remains Unresolved' चुनकर शिकायत को Reopen करें। "
                "SLA समय सीमा पार करने वाली शिकायतें Super Admin को एस्केलेट होती हैं।"
            ),
            "ai": (
                "जब तक प्रशिक्षित YOLOv8n वेट्स लोड नहीं होते, तब तक OpenCV प्रारंभिक विश्लेषण सुझाव देता है। सबमिट से पहले श्रेणी की पुष्टि अवश्य करें।"
            ),
            "help": (
                "नमस्ते! मैं सिविक कनेक्ट FAQ सहायक हूँ। मुझसे शिकायत दर्ज करने, वॉइस रिपोर्टिंग, ट्रैकिंग, श्रेणियों या समाधान न होने पर क्या करें, पूछें।"
            ),
        },
    }

    lang_map = replies.get(language, replies["en"])
    suggestions_map = {
        "en": [
            "How do I submit a complaint?",
            "How do I track my complaint?",
            "What categories are supported?",
            "What if an issue remains unresolved?",
        ],
        "kn": [
            "ದೂರು ಸಲ್ಲಿಸುವುದು ಹೇಗೆ?",
            "ದೂರು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು ಹೇಗೆ?",
            "ಯಾವ ವಿಭಾಗಗಳಿವೆ?",
            "ಸಮಸ್ಯೆ ಬಗೆಹರಿದಿಲ್ಲ ಎಂದರೆ ಏನು ಮಾಡಬೇಕು?",
        ],
        "hi": [
            "शिकायत कैसे दर्ज करें?",
            "शिकायत ट्रैक कैसे करें?",
            "कौन-सी श्रेणियाँ उपलब्ध हैं?",
            "समस्या हल न हो तो क्या करें?",
        ],
    }
    return ChatbotResponse(
        reply=lang_map[topic],
        language=language,
        suggested_actions=suggestions_map.get(language, suggestions_map["en"]),
        mode="rule_based_faq",
    )
