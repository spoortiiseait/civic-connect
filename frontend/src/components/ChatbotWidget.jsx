import { useEffect, useState } from 'react';
import { HelpCircle, Loader2, MessageSquare, RefreshCw, Send, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../hooks/useLanguage';
import { chatbotService } from '../services/chatbotService';

const GREETINGS = {
  en: {
    title: 'Civic Helpdesk Assistant',
    sub: 'FAQ Guidance • EN / KN / HI',
    hello:
      'Hello! Ask me how to submit a complaint, use voice reporting, track a Tracking ID, or reopen an unresolved issue.',
    suggestions: [
      'How do I submit a complaint?',
      'How to track my complaint?',
      'What categories are supported?',
      'What if an issue remains unresolved?',
    ],
    placeholder: 'Ask a civic question...',
    btn: 'Civic Helpdesk',
  },
  kn: {
    title: 'ನಾಗರಿಕ ಸಹಾಯವಾಣಿ',
    sub: 'FAQ ಮಾರ್ಗದರ್ಶಿ • EN / KN / HI',
    hello:
      'ನಮಸ್ಕಾರ! ದೂರು ಸಲ್ಲಿಸುವುದು, ಧ್ವನಿ ವರದಿ, ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ ಅಥವಾ ಬಗೆಹರಿಯದ ದೂರುಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
    suggestions: [
      'ದೂರು ಸಲ್ಲಿಸುವುದು ಹೇಗೆ?',
      'ದೂರು ಟ್ರ್ಯಾಕ್ ಮಾಡುವುದು ಹೇಗೆ?',
      'ಯಾವ ವಿಭಾಗಗಳಿವೆ?',
      'ಸಮಸ್ಯೆ ಬಗೆಹರಿದಿಲ್ಲ ಎಂದರೆ ಏನು ಮಾಡಬೇಕು?',
    ],
    placeholder: 'ಪ್ರಶ್ನೆ ಕೇಳಿ...',
    btn: 'ಸಹಾಯವಾಣಿ',
  },
  hi: {
    title: 'नागरिक सहायता डेस्क',
    sub: 'FAQ मार्गदर्शन • EN / KN / HI',
    hello:
      'नमस्ते! शिकायत दर्ज करने, वॉइस रिपोर्टिंग, ट्रैकिंग आईडी या अनसुलझी शिकायत को पुनः खोलने के बारे में पूछें।',
    suggestions: [
      'शिकायत कैसे दर्ज करें?',
      'शिकायत ट्रैक कैसे करें?',
      'कौन-सी श्रेणियाँ उपलब्ध हैं?',
      'समस्या हल न हो तो क्या करें?',
    ],
    placeholder: 'सवाल पूछें...',
    btn: 'सहायता डेस्क',
  },
};

export function ChatbotWidget() {
  const { language } = useLanguage();
  const cfg = GREETINGS[language] || GREETINGS.en;

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [messages, setMessages] = useState([
    { sender: 'bot', text: cfg.hello, suggestions: cfg.suggestions },
  ]);

  useEffect(() => {
    setMessages([{ sender: 'bot', text: cfg.hello, suggestions: cfg.suggestions }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [language]);

  const sendMessage = async (textToSend, { isRetry = false } = {}) => {
    const query = (textToSend ?? input).trim();
    if (!query || loading) return;

    if (!isRetry) {
      setMessages((prev) => [...prev, { sender: 'user', text: query }]);
      setInput('');
    }
    setLoading(true);
    try {
      const res = await chatbotService.ask(query, language);
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: res.reply, suggestions: res.suggested_actions || [] },
      ]);
    } catch (error) {
      const errText =
        error?.response?.data?.detail ||
        error?.friendlyMessage ||
        'Helpdesk server is currently unreachable.';
      setMessages((prev) => [
        ...prev,
        { sender: 'bot', text: errText, isError: true, retryQuery: query },
      ]);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-5 right-5 z-50">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="mb-3 flex h-[430px] w-[330px] sm:w-[370px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white">
              <div className="flex items-center gap-2.5">
                <HelpCircle className="h-5 w-5 text-tealcivic-400" />
                <div>
                  <p className="text-sm font-bold leading-tight">{cfg.title}</p>
                  <p className="text-[10px] text-slate-300">{cfg.sub}</p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setOpen(false)}
                className="rounded-lg p-1 hover:bg-white/15"
                aria-label="Close Helpdesk"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
              {messages.map((msg, idx) => (
                <div
                  key={idx}
                  className={`flex flex-col ${
                    msg.sender === 'user' ? 'items-end' : 'items-start'
                  }`}
                >
                  <div
                    className={`max-w-[85%] rounded-xl px-3.5 py-2.5 leading-relaxed ${
                      msg.sender === 'user'
                        ? 'bg-navy-900 text-white'
                        : msg.isError
                        ? 'border border-rose-200 bg-rose-50 text-rose-800 dark:border-rose-900/50 dark:bg-rose-950/40 dark:text-rose-200'
                        : 'bg-slate-100 text-slate-800 dark:bg-slate-800 dark:text-slate-100'
                    }`}
                  >
                    <p>{msg.text}</p>
                    {msg.isError && msg.retryQuery && (
                      <button
                        type="button"
                        disabled={loading}
                        onClick={() => sendMessage(msg.retryQuery, { isRetry: true })}
                        className="mt-2 inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200"
                      >
                        <RefreshCw className="h-3 w-3" />
                        Retry
                      </button>
                    )}
                  </div>
                  {msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() => sendMessage(s)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:bg-slate-100 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              ))}
              {loading && (
                <div className="inline-flex items-center gap-1.5 rounded-xl bg-slate-100 px-3 py-2 text-xs text-slate-500 dark:bg-slate-800 dark:text-slate-300">
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-civic-600" />
                  <span>Connecting to Helpdesk...</span>
                </div>
              )}
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-center gap-2 border-t border-slate-200 p-2.5 dark:border-slate-800"
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder={cfg.placeholder}
                className="flex-1 rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={loading}
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg bg-navy-900 text-white hover:bg-navy-800 disabled:opacity-50 dark:bg-civic-600"
                aria-label="Send message"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="flex items-center gap-2 rounded-full bg-navy-900 px-4 py-3 text-xs font-bold text-white shadow-xl transition hover:bg-navy-800 dark:bg-civic-600"
      >
        <MessageSquare className="h-4 w-4 text-tealcivic-400" />
        <span className="hidden sm:inline">{cfg.btn}</span>
      </button>
    </div>
  );
}
