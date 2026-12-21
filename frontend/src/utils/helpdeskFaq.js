export const HELPDESK_SUGGESTIONS = {
  en: [
    'How do I submit a complaint?',
    'How do I track my complaint?',
    'What categories are supported?',
    'What if an issue remains unresolved?',
  ],
  kn: [
    'ದೂರು ಸಲ್ಲಿಸುವುದು ಹೇಗೆ?',
    'ದೂರು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು ಹೇಗೆ?',
    'ಯಾವ ವಿಭಾಗಗಳಿವೆ?',
    'ಸಮಸ್ಯೆ ಬಗೆಹರಿದಿಲ್ಲ ಎಂದರೆ ಏನು ಮಾಡಬೇಕು?',
  ],
  hi: [
    'शिकायत कैसे दर्ज करें?',
    'शिकायत ट्रैक कैसे करें?',
    'कौन-सी श्रेणियाँ उपलब्ध हैं?',
    'समस्या हल न हो तो क्या करें?',
  ],
};

const FAQ_ENTRIES = {
  submit: {
    exact: {
      en: ['how do i submit a complaint', 'how to submit a complaint', 'how do i report an issue'],
      kn: ['ದೂರು ಸಲ್ಲಿಸುವುದು ಹೇಗೆ'],
      hi: ['शिकायत कैसे दर्ज करें'],
    },
    patterns: [
      /\bsubmit\b.*\bcomplaint\b/i,
      /\breport\b.*\b(issue|complaint|problem)\b/i,
      /\bfile\b.*\bcomplaint\b/i,
      /ದೂರು\s*ಸಲ್ಲಿಸ/,
      /शिकायत.*दर्ज/,
    ],
    answers: {
      en: "To submit a complaint: 1) Log in as a Citizen and open 'Report an Issue'. 2) Choose a category, enter or speak (mic button) the title and description, and optionally upload a photograph. 3) Pin the location on the Chikkamagaluru map or click 'Use GPS'. 4) Review and submit to receive a Tracking ID like CC-2026-0001.",
      kn: "ದೂರು ಸಲ್ಲಿಸಲು: 1) ನಾಗರಿಕರಾಗಿ ಲಾಗಿನ್ ಆಗಿ 'ದೂರು ಸಲ್ಲಿಸಿ' (Report an Issue) ತೆರೆಯಿರಿ. 2) ವಿಭಾಗ ಆರಿಸಿ, ಟೈಪ್ ಮಾಡಿ ಅಥವಾ ಧ್ವನಿ (ಮೈಕ್ ಬಟನ್) ಬಳಸಿ ಶೀರ್ಷಿಕೆ ಮತ್ತು ವಿವರ ನೀಡಿ, ಬೇಕಿದ್ದರೆ ಫೋಟೋ ಅಪ್‌ಲೋಡ್ ಮಾಡಿ. 3) ಚಿಕ್ಕಮಗಳೂರು ನಕ್ಷೆಯಲ್ಲಿ ಸ್ಥಳ ಗುರುತಿಸಿ ಅಥವಾ 'Use GPS' ಕ್ಲಿಕ್ ಮಾಡಿ. 4) ಪರಿಶೀಲಿಸಿ ಸಲ್ಲಿಸಿದ ನಂತರ CC-2026-0001 ಮಾದರಿಯ ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ ಪಡೆಯಿರಿ.",
      hi: "शिकायत दर्ज करने के लिए: 1) Citizen के रूप में लॉगिन करके 'Report an Issue' खोलें। 2) श्रेणी चुनें, टाइप या वॉइस (माइक बटन) से शीर्षक व विवरण भरें और चाहें तो फोटो अपलोड करें। 3) चिक्कमगलुरु मैप पर स्थान चुनें या 'Use GPS' दबाएं। 4) समीक्षा करके सबमिट करें और CC-2026-0001 जैसा ट्रैकिंग आईडी प्राप्त करें।",
    },
  },
  track: {
    exact: {
      en: ['how do i track my complaint', 'how to track my complaint'],
      kn: ['ದೂರು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು ಹೇಗೆ'],
      hi: ['शिकायत ट्रैक कैसे करें'],
    },
    patterns: [
      /\btrack\b.*\b(complaint|issue|status|id)\b/i,
      /\btracking id\b/i,
      /ದೂರು\s*ಟ್ರ್ಯಾಕ್/,
      /शिकायत\s*ट्रैक/,
    ],
    answers: {
      en: "Open 'Track Complaint' from the top navigation menu (or inside your Citizen Dashboard) and enter your Tracking ID (for example, CC-2026-0001) to view real-time status history, assigned department, and officer updates.",
      kn: "ಮೇಲಿನ ಮೆನುವಿನಲ್ಲಿರುವ 'ದೂರು ಟ್ರ್ಯಾಕ್' (Track Complaint) ಪುಟದಲ್ಲಿ ಅಥವಾ ನಿಮ್ಮ ನಾಗರಿಕ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್‌ನಲ್ಲಿ ನಿಮ್ಮ ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ (ಉದಾ: CC-2026-0001) ನಮೂದಿಸಿ ಪ್ರಸ್ತುತ ಹಂತ, ನಿಯೋಜಿತ ವಿಭಾಗ ಮತ್ತು ಅಧಿಕಾರಿಗಳ ನವೀಕರಣಗಳನ್ನು ನೋಡಬಹುದು.",
      hi: "ऊपर नेविगेशन मेनू से 'Track Complaint' पेज (या अपने Citizen Dashboard) पर जाएं और अपना ट्रैकिंग आईडी (जैसे CC-2026-0001) दर्ज करके लाइव स्टेटस इतिहास, आवंटित विभाग और अधिकारी अपडेट देखें।",
    },
  },
  categories: {
    exact: {
      en: ['what categories are supported', 'supported categories'],
      kn: ['ಯಾವ ವಿಭಾಗಗಳಿವೆ'],
      hi: ['कौन-सी श्रेणियाँ उपलब्ध हैं', 'कौन सी श्रेणियाँ उपलब्ध हैं'],
    },
    patterns: [
      /\b(what|which)\b.*\bcategories\b/i,
      /\bcategories\b.*\bsupported\b/i,
      /ಯಾವ\s*ವಿಭಾಗ/,
      /कौन[-\s]?सी\s*श्रेणि/,
    ],
    answers: {
      en: 'Civic Connect supports 9 civic categories: Potholes and road damage, Garbage accumulation, Broken streetlights, Drainage problems, Water leakage, Waterlogging, Sanitation problems, Damaged footpaths, and Other public infrastructure problems.',
      kn: 'ಸಿವಿಕ್ ಕನೆಕ್ಟ್ 9 ನಾಗರಿಕ ವಿಭಾಗಗಳನ್ನು ಬೆಂಬಲಿಸುತ್ತದೆ: ರಸ್ತೆ ಗುಂಡಿಗಳು ಮತ್ತು ಹಾನಿ, ಕಸದ ರಾಶಿ, ಹಾಳಾದ ಬೀದಿ ದೀಪಗಳು, ಒಳಚರಂಡಿ ಸಮಸ್ಯೆಗಳು, ನೀರಿನ ಸೋರಿಕೆ, ನೀರು ನಿಲ್ಲುವಿಕೆ (Waterlogging), ನೈರ್ಮಲ್ಯ ಸಮಸ್ಯೆಗಳು, ಹಾಳಾದ ಪಾದಚಾರಿ ಮಾರ್ಗಗಳು ಮತ್ತು ಇತರೆ ಸಾರ್ವಜನಿಕ ಮೂಲಸೌಕರ್ಯ ಸಮಸ್ಯೆಗಳು.',
      hi: 'सिविक कनेक्ट 9 नागरिक श्रेणियों का समर्थन करता है: गड्ढे और सड़क क्षति, कचरा जमाव, खराब स्ट्रीटलाइट, ड्रेनेज समस्या, पानी का रिसाव, जलभराव (Waterlogging), स्वच्छता समस्या, क्षतिग्रस्त फुटपाथ और अन्य सार्वजनिक बुनियादी ढांचा समस्याएं।',
    },
  },
  unresolved: {
    exact: {
      en: ['what if an issue remains unresolved', 'what if my complaint is unresolved'],
      kn: ['ಸಮಸ್ಯೆ ಬಗೆಹರಿದಿಲ್ಲ ಎಂದರೆ ಏನು ಮಾಡಬೇಕು'],
      hi: ['समस्या हल न हो तो क्या करें'],
    },
    patterns: [
      /\b(remains?\s*unresolved|not\s*resolved|not\s*fixed|reopen)\b/i,
      /ಬಗೆಹರಿದಿಲ್ಲ/,
      /हल\s*न\s*हो/,
    ],
    answers: {
      en: "If a complaint marked Resolved is still not fixed on site, open it in your Citizen Dashboard or Track page and select 'Issue Remains Unresolved' with remarks to reopen it. Complaints overdue past their department SLA are also escalated to Super Admins.",
      kn: "ಪರಿಹರಿಸಲಾಗಿದೆ (Resolved) ಎಂದು ಗುರುತಿಸಿದ ನಂತರವೂ ಸಮಸ್ಯೆ ಬಗೆಹರಿಯದಿದ್ದರೆ, ನಿಮ್ಮ ನಾಗರಿಕ ಡ್ಯಾಶ್‌ಬೋರ್ಡ್ ಅಥವಾ ಟ್ರ್ಯಾಕ್ ಪುಟದಲ್ಲಿ ದೂರನ್ನು ತೆರೆದು ಕಾರಣದೊಂದಿಗೆ 'ಸಮಸ್ಯೆ ಬಗೆಹರಿದಿಲ್ಲ (Issue Remains Unresolved)' ಆಯ್ಕೆಮಾಡಿ ಮರುತೆರೆಯಬಹುದು. SLA ಗಡುವು ಮೀರಿದ ದೂರುಗಳನ್ನು Super Admin ಗೆ ತಿಳಿಸಲಾಗುತ್ತದೆ.",
      hi: "यदि Resolved चिह्नित होने के बाद भी समस्या ठीक नहीं हुई है, तो अपने Citizen Dashboard या Track पेज में शिकायत खोलें और कारण लिखकर 'Issue Remains Unresolved' चुनकर उसे Reopen करें। SLA समय सीमा पार करने वाली शिकायतें Super Admin को एस्केलेट की जाती हैं।",
    },
  },
};

function normalizeFaqQuery(text) {
  return String(text || '')
    .trim()
    .toLowerCase()
    .replace(/[?!.,।]+$/g, '')
    .replace(/\s+/g, ' ');
}

export function matchLocalHelpdeskFaq(query, language = 'en') {
  const normalized = normalizeFaqQuery(query);
  if (!normalized) return null;

  const lang = HELPDESK_SUGGESTIONS[language] ? language : 'en';

  for (const entry of Object.values(FAQ_ENTRIES)) {
    const allExact = [...entry.exact.en, ...entry.exact.kn, ...entry.exact.hi];
    if (allExact.includes(normalized) || entry.patterns.some((re) => re.test(query))) {
      return {
        reply: entry.answers[lang] || entry.answers.en,
        language: lang,
        suggested_actions: HELPDESK_SUGGESTIONS[lang] || HELPDESK_SUGGESTIONS.en,
        source: 'local_faq',
      };
    }
  }

  return null;
}
