"use client";

import React, { createContext, useContext, useState, useEffect } from "react";

export type Locale = "en" | "km";

interface LanguageContextType {
  locale: Locale;
  setLocale: (locale: Locale) => void;
  toggleLanguage: () => void;
  t: (en: string, km: string) => string;
}

const LanguageContext = createContext<LanguageContextType>({
  locale: "en",
  setLocale: () => {},
  toggleLanguage: () => {},
  t: (en) => en,
});

export const useLanguage = () => useContext(LanguageContext);

export function LanguageProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>("en");

  useEffect(() => {
    // Read from cookie or localStorage
    const saved = localStorage.getItem("NEXT_LOCALE") as Locale | null;
    if (saved === "en" || saved === "km") {
      // eslint-disable-next-line react-hooks/set-state-in-effect -- the saved choice only exists in the browser
      setLocaleState(saved);
      document.cookie = `NEXT_LOCALE=${saved}; path=/; max-age=31536000`;
    } else {
      const match = document.cookie.match(/NEXT_LOCALE=(en|km)/);
      if (match && (match[1] === "en" || match[1] === "km")) {
        setLocaleState(match[1]);
      }
    }
  }, []);

  useEffect(() => {
    document.documentElement.lang = locale;
  }, [locale]);

  const setLocale = (newLocale: Locale) => {
    setLocaleState(newLocale);
    localStorage.setItem("NEXT_LOCALE", newLocale);
    document.cookie = `NEXT_LOCALE=${newLocale}; path=/; max-age=31536000`;
  };

  const toggleLanguage = () => {
    const next = locale === "en" ? "km" : "en";
    setLocale(next);
  };

  const t = (en: string, km: string) => {
    return locale === "km" ? km : en;
  };

  return (
    <LanguageContext.Provider value={{ locale, setLocale, toggleLanguage, t }}>
      {children}
    </LanguageContext.Provider>
  );
}
