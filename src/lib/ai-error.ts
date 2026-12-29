const T = { en: "The AI limit for today is used up. Try again tomorrow.", ru: "Лимит ИИ на сегодня исчерпан. Попробуйте завтра.", uz: "Bugungi AI limiti tugadi. Ertaga urinib ko'ring." };

/** The limit code becomes a short text, everything else stays as it came. */
export function aiError(e: unknown, lang: keyof typeof T, other = ""): string {
  const m = e instanceof Error ? e.message : "";
  return m.includes("AI_LIMIT") ? T[lang] : m || other;
}
