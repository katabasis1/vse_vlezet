import en from "./en.json";
import ru from "./ru.json";

/** Player-facing texts live only in ru.json / en.json (PLAN §4.3); code knows keys. */
export type Lang = "ru" | "en";
export type TextKey = keyof typeof ru;

const TEXTS: Record<Lang, Record<TextKey, string>> = { ru, en };

/** Browser language preferences, best first (navigator.languages). The Yandex SDK language replaces this in S1.8. */
export function pickLang(prefs: readonly string[]): Lang {
  return prefs[0]?.toLowerCase().startsWith("ru") ? "ru" : "en";
}

export function t(lang: Lang, key: TextKey): string {
  return TEXTS[lang][key];
}
