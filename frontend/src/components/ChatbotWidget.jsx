import { useEffect, useRef, useState } from 'react';
import { HelpCircle, Loader2, MessageSquare, RefreshCw, Send, Wifi, WifiOff, X } from 'lucide-react';
import { AnimatePresence, motion } from 'motion/react';
import { useLanguage } from '../hooks/useLanguage';
import { adminService } from '../services/adminService';
import { IS_API_CONFIGURED } from '../services/api';
import { chatbotService } from '../services/chatbotService';
import { HELPDESK_SUGGESTIONS, matchLocalHelpdeskFaq } from '../utils/helpdeskFaq';

const GREETINGS = {
  en: {
    title: 'Civic Helpdesk Assistant',
    sub: 'FAQ Guidance • EN / KN / HI',
    hello:
      'Hello! Ask me how to submit a complaint, use voice reporting, track a Tracking ID, or reopen an unresolved issue.',
    suggestions: HELPDESK_SUGGESTIONS.en,
    placeholder: 'Ask a civic question (Enter to send, Shift+Enter for new line)...',
    btn: 'Civic Helpdesk',
    online: 'Live API',
    offline: 'Offline FAQ Mode',
    offlineNotice:
      'The live Helpdesk server is currently offline or not yet connected. The suggested FAQ questions above still work in English, Kannada, and Hindi.',
    connecting: 'Connecting to Helpdesk...',
    localBadge: 'Built-in FAQ (Offline Ready)',
    backendBadge: 'Live Helpdesk Server',
  },
  kn: {
    title: 'ನಾಗರಿಕ ಸಹಾಯವಾಣಿ',
    sub: 'FAQ ಮಾರ್ಗದರ್ಶಿ • EN / KN / HI',
    hello:
      'ನಮಸ್ಕಾರ! ದೂರು ಸಲ್ಲಿಸುವುದು, ಧ್ವನಿ ವರದಿ, ಟ್ರ್ಯಾಕಿಂಗ್ ಐಡಿ ಅಥವಾ ಬಗೆಹರಿಯದ ದೂರುಗಳ ಬಗ್ಗೆ ಕೇಳಿ.',
    suggestions: HELPDESK_SUGGESTIONS.kn,
    placeholder: 'ಪ್ರಶ್ನೆ ಕೇಳಿ (Enter ಕಳುಹಿಸಲು, Shift+Enter ಹೊಸ ಸಾಲು)...',
    btn: 'ಸಹಾಯವಾಣಿ',
    online: 'ಲೈವ್ API',
    offline: 'ಆಫ್‌ಲೈನ್ FAQ',
    offlineNotice:
      'ಲೈವ್ ಸಹಾಯವಾಣಿ ಸರ್ವರ್ ಪ್ರಸ್ತುತ ಸಂಪರ್ಕದಲ್ಲಿಲ್ಲ. ಮೇಲಿನ FAQ ಪ್ರಶ್ನೆಗಳು ಇಂಗ್ಲಿಷ್, ಕನ್ನಡ ಮತ್ತು ಹಿಂದಿಯಲ್ಲಿ ಲಭ್ಯವಿವೆ.',
    connecting: 'ಸಹಾಯವಾಣಿಗೆ ಸಂಪರ್ಕಿಸಲಾಗುತ್ತಿದೆ...',
    localBadge: 'ಅಂತರ್ನಿರ್ಮಿತ FAQ (ಆಫ್‌ಲೈನ್)',
    backendBadge: 'ಲೈವ್ ಸಹಾಯವಾಣಿ ಸರ್ವರ್',
  },
  hi: {
    title: 'नागरिक सहायता डेस्क',
    sub: 'FAQ मार्गदर्शन • EN / KN / HI',
    hello:
      'नमस्ते! शिकायत दर्ज करने, वॉइस रिपोर्टिंग, ट्रैकिंग आईडी या अनसुलझी शिकायत को पुनः खोलने के बारे में पूछें।',
    suggestions: HELPDESK_SUGGESTIONS.hi,
    placeholder: 'सवाल पूछें (Enter भेजने के लिए, Shift+Enter नई लाइन)...',
    btn: 'सहायता डेस्क',
    online: 'लाइव API',
    offline: 'ऑफ़लाइन FAQ',
    offlineNotice:
      'लाइव हेल्पडेस्क सर्वर अभी ऑफ़लाइन या कनेक्ट नहीं है। ऊपर दिए गए FAQ प्रश्न अंग्रेज़ी, कन्नड़ और हिंदी में अभी भी काम करते हैं।',
    connecting: 'हेल्पडेस्क से कनेक्ट हो रहा है...',
    localBadge: 'इन-बिल्ट FAQ (ऑफ़लाइन)',
    backendBadge: 'लाइव हेल्पडेस्क सर्वर',
  },
};

function makeMsgId() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

export function ChatbotWidget() {
  const { language } = useLanguage();
  const cfg = GREETINGS[language] || GREETINGS.en;

  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [serverOnline, setServerOnline] = useState(IS_API_CONFIGURED ? null : false);
  const [messages, setMessages] = useState(() => [
    { id: 'welcome-init', sender: 'bot', text: cfg.hello, suggestions: cfg.suggestions },
  ]);

  const messagesEndRef = useRef(null);
  const prevLangRef = useRef(language);

  useEffect(() => {
    if (prevLangRef.current === language) return;
    prevLangRef.current = language;
    const nextCfg = GREETINGS[language] || GREETINGS.en;
    setMessages((prev) => {
      if (prev.length <= 1) {
        return [{ id: `welcome-${language}`, sender: 'bot', text: nextCfg.hello, suggestions: nextCfg.suggestions }];
      }
      return [
        ...prev,
        { id: `lang-${language}-${Date.now()}`, sender: 'bot', text: nextCfg.hello, suggestions: nextCfg.suggestions },
      ];
    });
  }, [language]);

  useEffect(() => {
    if (!open) return;
    let cancelled = false;
    if (!IS_API_CONFIGURED) {
      setServerOnline(false);
      return undefined;
    }
    adminService
      .getHealth()
      .then(() => {
        if (!cancelled) setServerOnline(true);
      })
      .catch(() => {
        if (!cancelled) setServerOnline(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open]);

  useEffect(() => {
    if (!open) return;
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading, open]);

  const applyBotResult = (botMsg, retryMsgId) => {
    setMessages((prev) => {
      if (retryMsgId) {
        return prev.map((m) => (m.id === retryMsgId ? { ...botMsg, id: retryMsgId } : m));
      }
      return [...prev, botMsg];
    });
  };

  const applyErrorResult = (errText, query, retryMsgId) => {
    setMessages((prev) => {
      if (retryMsgId) {
        return prev.map((m) =>
          m.id === retryMsgId
            ? {
                ...m,
                text: errText,
                isError: true,
                retryQuery: query,
                retryCount: (m.retryCount || 0) + 1,
              }
            : m
        );
      }
      const last = prev[prev.length - 1];
      if (last && last.isError && last.retryQuery === query && last.text === errText) {
        return prev.map((m, i) =>
          i === prev.length - 1 ? { ...m, retryCount: (m.retryCount || 0) + 1 } : m
        );
      }
      return [
        ...prev,
        {
          id: makeMsgId(),
          sender: 'bot',
          text: errText,
          isError: true,
          retryQuery: query,
          retryCount: 0,
        },
      ];
    });
  };

  const sendMessage = async (textToSend, { retryMsgId = null } = {}) => {
    const isFromInput = textToSend === undefined || textToSend === null;
    const query = (isFromInput ? input : textToSend).trim();
    if (!query || loading) return;

    const localMatch = matchLocalHelpdeskFaq(query, language);

    if (!retryMsgId) {
      const lastMsg = messages[messages.length - 1];
      const alreadyPendingSameError =
        lastMsg && lastMsg.isError && lastMsg.retryQuery === query;
      if (!alreadyPendingSameError) {
        setMessages((prev) => [...prev, { id: makeMsgId(), sender: 'user', text: query }]);
      }
    }
    if (isFromInput) {
      setInput('');
    }

    if (!IS_API_CONFIGURED) {
      setServerOnline(false);
      if (localMatch) {
        applyBotResult(
          {
            id: makeMsgId(),
            sender: 'bot',
            text: localMatch.reply,
            suggestions: localMatch.suggested_actions,
            sourceLabel: cfg.localBadge,
          },
          retryMsgId
        );
      } else {
        applyErrorResult(cfg.offlineNotice, query, retryMsgId);
      }
      return;
    }

    setLoading(true);
    try {
      const res = await chatbotService.ask(query, language);
      setServerOnline(true);
      applyBotResult(
        {
          id: makeMsgId(),
          sender: 'bot',
          text: res.reply,
          suggestions: res.suggested_actions || [],
          sourceLabel: cfg.backendBadge,
        },
        retryMsgId
      );
    } catch (error) {
      setServerOnline(false);
      if (localMatch) {
        applyBotResult(
          {
            id: makeMsgId(),
            sender: 'bot',
            text: localMatch.reply,
            suggestions: localMatch.suggested_actions,
            sourceLabel: cfg.localBadge,
          },
          retryMsgId
        );
      } else {
        const detail = error?.response?.data?.detail;
        const errText =
          typeof detail === 'string' && detail.trim()
            ? detail
            : cfg.offlineNotice;
        applyErrorResult(errText, query, retryMsgId);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed bottom-4 right-3 sm:bottom-5 sm:right-5 z-50">
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 14, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 14, scale: 0.96 }}
            transition={{ duration: 0.2 }}
            className="mb-3 flex h-[min(450px,calc(100vh-7rem))] w-[min(375px,calc(100vw-1.5rem))] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-2xl dark:border-slate-800 dark:bg-slate-900"
          >
            <div className="flex items-center justify-between bg-navy-900 px-4 py-3 text-white">
              <div className="flex items-center gap-2.5">
                <HelpCircle className="h-5 w-5 text-tealcivic-400" />
                <div>
                  <p className="text-sm font-bold leading-tight">{cfg.title}</p>
                  <div className="flex items-center gap-2 text-[10px] text-slate-300">
                    <span>{cfg.sub}</span>
                    {serverOnline !== null && (
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-1.5 py-0.5 text-[9px] font-semibold ${
                          serverOnline
                            ? 'bg-emerald-500/20 text-emerald-300'
                            : 'bg-amber-500/20 text-amber-200'
                        }`}
                      >
                        {serverOnline ? (
                          <Wifi className="h-2.5 w-2.5" />
                        ) : (
                          <WifiOff className="h-2.5 w-2.5" />
                        )}
                        {serverOnline ? cfg.online : cfg.offline}
                      </span>
                    )}
                  </div>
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
              {messages.map((msg) => (
                <div
                  key={msg.id}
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
                    <p className="whitespace-pre-wrap">{msg.text}</p>
                    {msg.sourceLabel && !msg.isError && (
                      <p className="mt-1.5 text-[10px] font-medium text-slate-400 dark:text-slate-500">
                        {msg.sourceLabel}
                      </p>
                    )}
                    {msg.isError && msg.retryQuery && (
                      <div className="mt-2 flex items-center gap-2">
                        <button
                          type="button"
                          disabled={loading}
                          onClick={() => sendMessage(msg.retryQuery, { retryMsgId: msg.id })}
                          className="inline-flex items-center gap-1 rounded-md border border-rose-300 bg-white px-2 py-1 text-[11px] font-semibold text-rose-700 transition hover:bg-rose-100 disabled:opacity-50 dark:border-rose-800 dark:bg-slate-900 dark:text-rose-200"
                        >
                          <RefreshCw className="h-3 w-3" />
                          Retry
                        </button>
                        {msg.retryCount > 0 && (
                          <span className="text-[10px] text-rose-600 dark:text-rose-300">
                            Retry attempted ({msg.retryCount})
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                  {msg.suggestions && msg.suggestions.length > 0 && (
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {msg.suggestions.map((s) => (
                        <button
                          key={s}
                          type="button"
                          disabled={loading}
                          onClick={() => sendMessage(s)}
                          className="rounded-full border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-medium text-navy-900 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-200"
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
                  <span>{cfg.connecting}</span>
                </div>
              )}
              <div ref={messagesEndRef} />
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                sendMessage();
              }}
              className="flex items-end gap-2 border-t border-slate-200 p-2.5 dark:border-slate-800"
            >
              <textarea
                rows={1}
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' && !e.shiftKey) {
                    e.preventDefault();
                    sendMessage();
                  }
                }}
                placeholder={cfg.placeholder}
                className="max-h-24 flex-1 resize-none rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-civic-600 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
              />
              <button
                type="submit"
                disabled={loading || !input.trim()}
                className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-navy-900 text-white hover:bg-navy-800 disabled:opacity-50 dark:bg-civic-600"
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
