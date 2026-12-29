import { useEffect, useRef, useState } from "react";
import type { Lang } from "@/lib/i18n";
import type { L } from "./shared";
import "./meet-map.css";

const T = {
  open: { en: "Open the meeting place on a map", ru: "Открыть место встречи на карте", uz: "Uchrashuv joyini xaritada ochish" },
  google: { en: "Google Maps", ru: "Google Карты", uz: "Google Xarita" },
  yandex: { en: "Yandex Maps", ru: "Яндекс Карты", uz: "Yandex Xarita" },
} satisfies Record<string, L>;

const Z = 16, S = 256;

/** Shows nothing when the tour has no pin; the text address stays next to it. */
export function MeetMap({ lat, lng, lang }: { lat: number | string | null | undefined; lng: number | string | null | undefined; lang: Lang }) {
  const [on, setOn] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!on) return;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOn(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOn(false); };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", esc); };
  }, [on]);
  const la = Number(lat), lo = Number(lng);
  if (lat == null || lng == null || !Number.isFinite(la) || !Number.isFinite(lo)) return null;

  const n = 2 ** Z, r = (la * Math.PI) / 180;
  const x = ((lo + 180) / 360) * n, y = ((1 - Math.asinh(Math.tan(r)) / Math.PI) / 2) * n;
  const tiles = [-2, -1, 0, 1, 2].flatMap((dx) => [-1, 0, 1].map((dy) => ({ tx: Math.floor(x) + dx, ty: Math.floor(y) + dy })));
  return (
    <div className="mm" ref={box}>
      <div className="mm-t" aria-hidden="true">
        {tiles.map(({ tx, ty }) => <img key={`${tx}-${ty}`} src={`https://tile.openstreetmap.org/${Z}/${tx}/${ty}.png`} alt="" loading="lazy" draggable={false} style={{ left: Math.round((tx - x) * S), top: Math.round((ty - y) * S) }} />)}
      </div>
      <svg className="mm-pin" viewBox="0 0 32 42" aria-hidden="true"><path d="M16 41S30 25.5 30 15.5a14 14 0 10-28 0C2 25.5 16 41 16 41z" /><circle cx="16" cy="15.5" r="5" /></svg>
      <button type="button" className="mm-b" aria-expanded={on} aria-label={T.open[lang]} onClick={() => setOn(!on)} />
      <small>© <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a></small>
      {on ? (
        <div className="mm-c">
          <a href={`https://www.google.com/maps/search/?api=1&query=${la},${lo}`} target="_blank" rel="noreferrer">{T.google[lang]}</a>
          <a href={`https://yandex.com/maps/?ll=${lo},${la}&pt=${lo},${la}&z=17&l=map`} target="_blank" rel="noreferrer">{T.yandex[lang]}</a>
        </div>
      ) : null}
    </div>
  );
}
