import { useState, useEffect, useCallback } from 'react';
import { en } from './en';
import { hu } from './hu';

export type Language = 'en' | 'hu';

function getInitialLanguage(): Language {
  try {
    const saved = localStorage.getItem('bimscope_lang');
    if (saved === 'en' || saved === 'hu') return saved;
  } catch {
    // ignore
  }
  if (typeof navigator !== 'undefined' && navigator.language?.toLowerCase().startsWith('hu')) {
    return 'hu';
  }
  return 'en';
}

export function useTranslation() {
  const [lang, setLangState] = useState<Language>(getInitialLanguage);

  useEffect(() => {
    try {
      localStorage.setItem('bimscope_lang', lang);
    } catch {
      // ignore
    }
    if (typeof document !== 'undefined') {
      document.documentElement.lang = lang;
    }
  }, [lang]);

  const setLang = useCallback((newLang: Language) => {
    setLangState(newLang);
  }, []);

  const toggleLang = useCallback(() => {
    setLangState((prev) => (prev === 'en' ? 'hu' : 'en'));
  }, []);

  const dict = lang === 'hu' ? hu : en;

  return {
    lang,
    setLang,
    toggleLang,
    t: dict,
  };
}
