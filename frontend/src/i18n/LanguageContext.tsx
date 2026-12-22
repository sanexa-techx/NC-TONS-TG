import React, { createContext, useContext, useState, useEffect, useMemo } from 'react';
import { TRANSLATIONS, LanguageCode, LanguagePreference, TranslationDict } from './translations.js';

const STORAGE_KEY = 'nc_gram_lang_pref_v1';

export function detectSystemLanguage(): LanguageCode {
  try {
    const tgLang = (window as any)?.Telegram?.WebApp?.initDataUnsafe?.user?.language_code;
    const raw = String(tgLang || navigator.language || 'en').toLowerCase();
    if (raw.startsWith('ru')) return 'ru';
    if (raw.startsWith('ur')) return 'ur';
    if (raw.startsWith('bn')) return 'bn';
  } catch {}
  return 'en';
}

interface LanguageContextValue {
  preference: LanguagePreference;
  resolvedLang: LanguageCode;
  t: TranslationDict;
  setPreference: (pref: LanguagePreference) => void;
}

const LanguageContext = createContext<LanguageContextValue>({
  preference: 'system',
  resolvedLang: 'en',
  t: TRANSLATIONS.en,
  setPreference: () => {},
});

export const LanguageProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [preference, setPreferenceState] = useState<LanguagePreference>(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as LanguagePreference | null;
      if (saved && ['system', 'en', 'ru', 'ur', 'bn'].includes(saved)) return saved;
    } catch {}
    return 'system';
  });

  const resolvedLang: LanguageCode = useMemo(
    () => (preference === 'system' ? detectSystemLanguage() : preference),
    [preference]
  );

  const t = TRANSLATIONS[resolvedLang];

  const setPreference = (pref: LanguagePreference) => {
    setPreferenceState(pref);
    try { localStorage.setItem(STORAGE_KEY, pref); } catch {}
  };

  useEffect(() => {
    document.documentElement.lang = resolvedLang;
    document.documentElement.dir = t.dir;
  }, [resolvedLang, t.dir]);

  return (
    <LanguageContext.Provider value={{ preference, resolvedLang, t, setPreference }}>
      {children}
    </LanguageContext.Provider>
  );
};

export function useLanguage() {
  return useContext(LanguageContext);
}
