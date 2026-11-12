"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import az, { type TKey } from "./az";
import en from "./en";
import { trServer } from "./server";

export type Lang = "az" | "en";
export const LANGS: Lang[] = ["az", "en"];
const DICTS = { az, en };
const STORAGE_KEY = "medroute.lang";

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  /** Translate a dynamic key such as `status.${s}`; falls back to the raw value. */
  tx: (prefix: string, value: string) => string;
  /** Translate backend-generated text (reasons, assessments); az returns it unchanged. */
  ts: (text: string) => string;
};

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>("az");

  useEffect(() => {
    const saved = localStorage.getItem(STORAGE_KEY);
    if (saved === "az" || saved === "en") setLangState(saved);
  }, []);

  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  const setLang = useCallback((l: Lang) => {
    localStorage.setItem(STORAGE_KEY, l);
    setLangState(l);
  }, []);

  const value = useMemo<Ctx>(() => {
    const dict = DICTS[lang];
    const t: Ctx["t"] = (key, vars) => {
      let s = dict[key] ?? az[key] ?? key;
      if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
      return s;
    };
    const tx: Ctx["tx"] = (prefix, v) => (dict as Record<string, string>)[`${prefix}.${v}`] ?? v;
    const ts: Ctx["ts"] = (text) => trServer(text, lang);
    return { lang, setLang, t, tx, ts };
  }, [lang, setLang]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
