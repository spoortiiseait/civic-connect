import { createContext, useCallback, useState } from 'react';
import { TRANSLATIONS } from '../utils/translations';

export const LanguageContext = createContext(null);

export function LanguageProvider({ children }) {
  const [language, setLanguageState] = useState(() => {
    const saved = localStorage.getItem('civic_lang');
    return ['en', 'kn', 'hi'].includes(saved) ? saved : 'en';
  });

  const setLanguage = useCallback((lang) => {
    if (['en', 'kn', 'hi'].includes(lang)) {
      setLanguageState(lang);
      localStorage.setItem('civic_lang', lang);
    }
  }, []);

  const t = TRANSLATIONS[language] || TRANSLATIONS.en;

  return (
    <LanguageContext.Provider value={{ language, setLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}
