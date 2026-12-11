import { useEffect, useRef, useState } from 'react';
import { Check, Mic, MicOff, RotateCcw } from 'lucide-react';
import { motion } from 'motion/react';
import { useLanguage } from '../hooks/useLanguage';

const SPEECH_LANG_MAP = {
  en: 'en-IN',
  kn: 'kn-IN',
  hi: 'hi-IN',
};

export function VoiceReporter({ onApplyTranscript }) {
  const { language, t } = useLanguage();
  const SpeechRecognition =
    typeof window !== 'undefined'
      ? window.SpeechRecognition || window.webkitSpeechRecognition
      : null;

  const [voiceLang, setVoiceLang] = useState(language || 'en');
  const [listening, setListening] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [targetField, setTargetField] = useState('description');
  const [errorMsg, setErrorMsg] = useState('');
  const recognitionRef = useRef(null);

  useEffect(() => {
    setVoiceLang(language || 'en');
  }, [language]);

  useEffect(() => {
    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.stop();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  const startListening = () => {
    if (!SpeechRecognition) return;
    setErrorMsg('');

    try {
      const recognition = new SpeechRecognition();
      recognition.lang = SPEECH_LANG_MAP[voiceLang] || 'en-IN';
      recognition.interimResults = true;
      recognition.continuous = false;

      recognition.onstart = () => setListening(true);
      recognition.onend = () => setListening(false);
      recognition.onerror = (event) => {
        setListening(false);
        if (event.error === 'not-allowed' || event.error === 'service-not-allowed') {
          setErrorMsg('Microphone permission denied. Please enable mic access or type below.');
        } else if (event.error !== 'aborted') {
          setErrorMsg(`Voice input unavailable (${event.error}). Please type directly.`);
        }
      };
      recognition.onresult = (event) => {
        let combined = '';
        for (let i = 0; i < event.results.length; i += 1) {
          combined += event.results[i][0].transcript;
        }
        setTranscript(combined.trim());
      };

      recognitionRef.current = recognition;
      recognition.start();
    } catch {
      setListening(false);
      setErrorMsg('Unable to start speech recognition in this browser.');
    }
  };

  const stopListening = () => {
    if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
    setListening(false);
  };

  const handleConfirmApply = () => {
    const clean = transcript.trim();
    if (!clean) return;
    onApplyTranscript({
      text: clean,
      field: targetField,
      language: voiceLang,
    });
  };

  return (
    <div className="rounded-xl border border-slate-200 bg-slate-50/80 p-4 dark:border-slate-700 dark:bg-slate-800/50">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h3 className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
            <Mic className="h-3.5 w-3.5 text-civic-600" />
            {t.voice.heading}
          </h3>
          <p className="text-[11px] text-slate-500 dark:text-slate-400">{t.voice.subtitle}</p>
        </div>

        <select
          aria-label="Voice recognition language"
          value={voiceLang}
          onChange={(e) => setVoiceLang(e.target.value)}
          disabled={listening}
          className="rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-semibold text-slate-700 outline-none dark:border-slate-700 dark:bg-slate-900 dark:text-slate-200"
        >
          <option value="en">English (en-IN)</option>
          <option value="kn">ಕನ್ನಡ (kn-IN)</option>
          <option value="hi">हिंदी (hi-IN)</option>
        </select>
      </div>

      {!SpeechRecognition ? (
        <p className="mt-2.5 rounded-lg border border-amber-200 bg-amber-50 px-3 py-2 text-[11px] text-amber-800 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-200">
          {t.voice.unsupported}
        </p>
      ) : (
        <div className="mt-3 space-y-3">
          <div className="flex flex-wrap items-center gap-2.5">
            {!listening ? (
              <button
                type="button"
                onClick={startListening}
                className="inline-flex items-center gap-2 rounded-lg bg-navy-900 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-navy-800 dark:bg-civic-600 dark:hover:bg-civic-700"
              >
                <Mic className="h-3.5 w-3.5" />
                {t.voice.startListening}
              </button>
            ) : (
              <button
                type="button"
                onClick={stopListening}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2 text-xs font-bold text-white transition hover:bg-rose-700"
              >
                <motion.span
                  animate={{ scale: [1, 1.25, 1] }}
                  transition={{ repeat: Infinity, duration: 1 }}
                  className="inline-flex"
                >
                  <MicOff className="h-3.5 w-3.5" />
                </motion.span>
                {t.voice.stopListening}
              </button>
            )}

            <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold dark:border-slate-700 dark:bg-slate-900">
              <button
                type="button"
                onClick={() => setTargetField('title')}
                className={`rounded-md px-2.5 py-1 ${
                  targetField === 'title'
                    ? 'bg-civic-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.voice.targetTitle}
              </button>
              <button
                type="button"
                onClick={() => setTargetField('description')}
                className={`rounded-md px-2.5 py-1 ${
                  targetField === 'description'
                    ? 'bg-civic-600 text-white'
                    : 'text-slate-600 dark:text-slate-300'
                }`}
              >
                {t.voice.targetDesc}
              </button>
            </div>

            {listening && (
              <div className="flex items-center gap-1.5 text-[11px] font-semibold text-tealcivic-600 dark:text-tealcivic-400">
                <div className="flex items-end gap-0.5 h-4">
                  {[0.4, 0.9, 0.6, 1, 0.5, 0.8].map((h, i) => (
                    <motion.span
                      key={i}
                      animate={{ scaleY: [0.35, h, 0.35] }}
                      transition={{ repeat: Infinity, duration: 0.65, delay: i * 0.08 }}
                      className="w-1 h-4 origin-bottom rounded-full bg-tealcivic-600 dark:bg-tealcivic-400"
                    />
                  ))}
                </div>
                <span>{t.voice.listening}</span>
              </div>
            )}
          </div>

          {errorMsg && (
            <p className="text-[11px] font-medium text-rose-600 dark:text-rose-400">{errorMsg}</p>
          )}

          {transcript && (
            <div className="space-y-2 rounded-lg border border-slate-200 bg-white p-3 dark:border-slate-700 dark:bg-slate-900">
              <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-300">
                {t.voice.transcriptLabel}
              </label>
              <textarea
                rows={2}
                value={transcript}
                onChange={(e) => setTranscript(e.target.value)}
                className="w-full rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs outline-none focus:border-civic-500 dark:border-slate-700 dark:bg-slate-800"
              />
              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={handleConfirmApply}
                  className="inline-flex items-center gap-1 rounded-lg bg-tealcivic-600 px-3 py-1.5 text-xs font-bold text-white hover:bg-tealcivic-700"
                >
                  <Check className="h-3.5 w-3.5" />
                  {t.voice.applyBtn}
                </button>
                <button
                  type="button"
                  onClick={() => setTranscript('')}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-semibold text-slate-600 hover:bg-slate-50 dark:border-slate-700 dark:text-slate-300"
                >
                  <RotateCcw className="h-3 w-3" />
                  {t.voice.discardBtn}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
