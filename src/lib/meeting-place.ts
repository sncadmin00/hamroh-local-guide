import type { Lang } from "@/lib/i18n";
import { uzText } from "@/lib/uz-letters";

type Met = { meeting_point?: string | null; meeting_point_i18n?: unknown };
/** The meeting place in the reader's language. The translation remembers the text it was made from, so an old one is never shown. */
export function meetingPlace(t: Met | null | undefined, lang: Lang): string {
  const own = t?.meeting_point?.trim() ?? "", tr = t?.meeting_point_i18n as Partial<Record<Lang | "src", string>> | null | undefined;
  const text = own && tr?.src === own ? tr[lang] : "";
  return !text ? own : lang === "uz" ? uzText(text, [own, tr!.en]) : text;
}
