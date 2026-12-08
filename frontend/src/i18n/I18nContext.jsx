import { createContext, useContext, useEffect, useState } from "react";
import { translations } from "./translations.js";

const I18nContext = createContext(null);

export function I18nProvider({ children }) {
  const [lang, setLang] = useState(() => localStorage.getItem("lang") || "en");
  const dir = lang === "ar" ? "rtl" : "ltr";

  useEffect(() => {
    document.documentElement.lang = lang;
    document.documentElement.dir = dir;
    localStorage.setItem("lang", lang);
  }, [lang, dir]);

  const t = (key) => translations[lang][key] ?? key;
  const toggleLang = () => setLang((l) => (l === "en" ? "ar" : "en"));

  return (
    <I18nContext.Provider value={{ lang, dir, t, toggleLang }}>
      {children}
    </I18nContext.Provider>
  );
}

export const useI18n = () => useContext(I18nContext);

