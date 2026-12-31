import { lazy, Suspense, useState } from "react";
import type { Lang } from "@/lib/i18n";
import { MeetMap } from "@/components/home/MeetMap";
import { Icon } from "@/components/hm/base";
import type { L } from "@/components/home/shared";
import type { Rec } from "./Drawer";

const TourMapPicker = lazy(() => import("@/components/TourMapPicker"));
const l = (ru: string, uz: string, en: string): L => ({ ru, uz, en });
const T = {
  point: l("Точка на карте", "Xaritadagi nuqta", "Point on the map"), clear: l("убрать", "olib taşlaş", "remove"), find: l("Адрес или место", "Manzil yoki joy", "Address or place"), go: l("Найти", "Topiş", "Find"), none: l("Не нашли", "Topilmadi", "Nothing found"),
  days: l("Дни недели", "Hafta kunlari", "Days of the week"), times: l("Начало", "Boşlaniş vaqti", "Start time"), add: l("Добавить время", "Vaqt qöşiş", "Add time"),
};
const DAY: Record<Lang, string[]> = { ru: ["вс", "пн", "вт", "ср", "чт", "пт", "сб"], uz: ["Ya", "Du", "Se", "Ço", "Pa", "Ju", "Şa"], en: ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"] };
const WEEK = [1, 2, 3, 4, 5, 6, 0], HOURS = ["09:00", "11:00", "14:00", "16:00", "17:30"];
const flip = <X,>(list: X[], x: X) => (list.includes(x) ? list.filter((v) => v !== x) : [...list, x]).sort();

/** Where a tour starts and when it runs. The same rules as in the guide's own form: every chosen day has every chosen time. */
export function TourWhere({ d, set, lang, center }: { d: Rec; set: (p: Rec) => void; lang: Lang; center: { lat: number; lng: number } }) {
  const [map, setMap] = useState(false), [time, setTime] = useState("");
  const days = d.days as number[], times = d.times as string[], pin = d.pin as { lat: number; lng: number } | null;
  return (
    <>
      <div className="mo tw">
        <span>{T.point[lang]}</span>
        {map ? (
          <Suspense fallback={null}>
            <TourMapPicker center={center} meeting={pin} end={null} endSameAsMeeting labels={{ pickMeeting: T.point[lang], pickEnd: "", meetingSet: T.point[lang], endSet: "", clear: T.clear[lang], hint: "", searchPh: T.find[lang], searchBtn: T.go[lang], searching: T.go[lang], noResults: T.none[lang] }} onChange={({ meeting }) => set({ pin: meeting })} />
          </Suspense>
        ) : <button type="button" className="tw_m" aria-label={T.point[lang]} onClick={() => setMap(true)}>{pin ? <div className="hm-map" inert><MeetMap lat={pin.lat} lng={pin.lng} lang={lang} /></div> : <Icon n="pin" />}</button>}
      </div>
      <div className="mo" role="group" aria-label={T.days[lang]}><span>{T.days[lang]}</span><div className="pc">{WEEK.map((w) => <button type="button" key={w} aria-pressed={days.includes(w)} onClick={() => set({ days: flip(days, w) })}>{DAY[lang][w]}</button>)}</div></div>
      <div className="mo" role="group" aria-label={T.times[lang]}>
        <span>{T.times[lang]}</span><div className="pc">{[...new Set([...HOURS, ...times])].sort().map((h) => <button type="button" key={h} aria-pressed={times.includes(h)} onClick={() => set({ times: flip(times, h) })}>{h.replace(/^0/, "")}</button>)}</div>
        <div className="tw_t"><input type="time" aria-label={T.times[lang]} value={time} onChange={(e) => setTime(e.target.value)} /><button type="button" className="hc-ln" disabled={!time} onClick={() => { if (!times.includes(time)) set({ times: flip(times, time) }); setTime(""); }}>{T.add[lang]}</button></div>
      </div>
    </>
  );
}
