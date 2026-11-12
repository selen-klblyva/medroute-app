import { createContext, useContext, useMemo, useState } from "react";
import az, { type TKey } from "./az";

export type { TKey };
import en from "./en";
import { trServer } from "./server";

export type Lang = "az" | "en";
const DICTS = { az, en };

type Ctx = {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: TKey, vars?: Record<string, string | number>) => string;
  /** Dynamic key lookup (e.g. status codes); falls back to the raw value. */
  tx: (prefix: string, value: string) => string;
  /** Translate backend-generated text (reasons, assessments); az returns it unchanged. */
  ts: (text: string) => string;
};

const I18nContext = createContext<Ctx | null>(null);

export function I18nProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLang] = useState<Lang>("az");
  const value = useMemo<Ctx>(() => {
    const dict = DICTS[lang];
    return {
      lang,
      setLang,
      t: (key, vars) => {
        let s = dict[key] ?? az[key] ?? key;
        if (vars) for (const [k, v] of Object.entries(vars)) s = s.replace(`{${k}}`, String(v));
        return s;
      },
      tx: (prefix, v) => (dict as Record<string, string>)[`${prefix}.${v}`] ?? v,
      ts: (text) => trServer(text, lang),
    };
  }, [lang]);
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): Ctx {
  const ctx = useContext(I18nContext);
  if (!ctx) throw new Error("useI18n must be used inside <I18nProvider>");
  return ctx;
}
