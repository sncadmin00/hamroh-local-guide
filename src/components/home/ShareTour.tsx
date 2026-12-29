import { useRef } from "react";
import { Share } from "lucide-react";
import { useI18n } from "@/lib/i18n";
import { S } from "./GuideShare";
import { hours, plain } from "./shared";
import { send, site, titleOf } from "./share";

type Tour = {
  slug: string; title: string; title_ru?: string | null; title_uz?: string | null; title_en?: string | null; cover_url: string | null; duration_hours: number | string | null;
  short_description?: string | null; short_description_ru?: string | null; short_description_uz?: string | null; short_description_en?: string | null;
};
type Face = { name: string; photo?: string | null; photo_url?: string | null } | null;

/** Sends the tour with a picture that has the guide on it. No price: it changes, the picture stays. */
export function useShareTour(tour: Tour, guide: Face) {
  const { lang } = useI18n();
  const ready = useRef<{ key: string; file: Promise<File | null> } | null>(null);
  const title = titleOf(tour, lang), name = guide?.name.trim().split(/\s+/)[0] ?? "";
  // Drawn as soon as the finger touches the button, so the share sheet opens without a wait.
  const picture = () => {
    const key = `${tour.slug}|${lang}|${title}|${name}`;
    if (ready.current?.key !== key) {
      const file = import("./cards")
        .then((m) => m.tourCard({ title, cover: tour.cover_url, face: guide?.photo ?? guide?.photo_url ?? null, line: [name, Number(tour.duration_hours) > 0 ? hours(Number(tour.duration_hours), lang) : ""].filter(Boolean).join(", ") }))
        .then((b) => new File([b], "hamroh.jpg", { type: "image/jpeg" })).catch(() => null);
      ready.current = { key, file };
    }
    return ready.current!.file;
  };
  const go = async () => {
    // Without a share sheet only the text is copied: no picture needed.
    const file = "share" in navigator ? await Promise.race([picture(), new Promise<null>((r) => setTimeout(() => r(null), 3000))]) : null;
    const hook = plain(tour[`short_description_${lang}`] || tour.short_description || "").trim();
    await send(lang, { text: [title, hook !== title ? hook : ""].filter(Boolean).join("\n"), url: `${site()}/tours/${tour.slug}`, file });
  };
  const warm = () => { if ("share" in navigator) void picture(); };
  return { onPointerDown: warm, onClick: () => void go() };
}

export function ShareTour({ tour, guide, icon }: { tour: Tour; guide: Face; icon?: boolean }) {
  const { lang } = useI18n();
  const share = useShareTour(tour, guide);
  return icon
    ? <button type="button" className="hd-share" aria-label={S.share[lang]} {...share}><Share size={22} strokeWidth={2} aria-hidden /></button>
    : <button type="button" className="hc-ln" {...share}>{S.share[lang]}</button>;
}
