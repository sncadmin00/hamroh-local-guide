import { useContext, useRef, useState } from "react";
import type { CityRow } from "@/lib/content-queries";
import { addDays, Band, cap, CITY_PHOTO, cityDrawing, cityName, Icon, longDate, MONTHS, range, shortMonth, todayIso, useWords, WEEK } from "./base";
import { Over } from "./Header";
import { CabContext } from "./cab";
import { useLayer } from "./layers";
import { get, savePlan, set, useStore, type Dates, type Plan } from "./store";
import type { Lang } from "@/lib/i18n";

/** The free days are known this far. */
export const AHEAD = 90;
const MONTH_RU = ["Январь", "Февраль", "Март", "Апрель", "Май", "Июнь", "Июль", "Август", "Сентябрь", "Октябрь", "Ноябрь", "Декабрь"];
const monthTitle = (y: number, m: number, lang: Lang) => `${lang === "ru" ? MONTH_RU[m] : cap(MONTHS[lang][m]!)} ${y}`;
export const monthsAhead = (d: string) => { const t = todayIso(); return (Number(d.slice(0, 4)) - Number(t.slice(0, 4))) * 12 + Number(d.slice(5, 7)) - Number(t.slice(5, 7)); };

/** One month. `allowed` greys out days, `mark` gives the class of a chosen day. */
export function Month({ start = 0, last = 12, className, allowed, mark, pick }: {
  start?: number; last?: number; className?: string; allowed?: (d: string) => boolean; mark: (d: string) => string; pick: (d: string) => void;
}) {
  const { lang, w } = useWords();
  const [m, setM] = useState(start);
  const now = todayIso();
  const base = Number(now.slice(0, 4)) * 12 + Number(now.slice(5, 7)) - 1 + m;
  const y = Math.floor(base / 12), month = base % 12;
  const blank = (new Date(Date.UTC(y, month, 1)).getUTCDay() + 6) % 7, size = new Date(Date.UTC(y, month + 1, 0)).getUTCDate();
  return (
    <div className={`cl_ ${className ?? ""}`}>
      <div className="ch">
        <button type="button" aria-label={w("prevMonth")} disabled={m <= 0} onClick={() => setM(m - 1)}><Icon n="go" /></button>
        <b aria-live="polite">{monthTitle(y, month, lang)}</b>
        <button type="button" aria-label={w("nextMonth")} disabled={m >= last} onClick={() => setM(m + 1)}><Icon n="go" /></button>
      </div>
      <div className="wk" aria-hidden="true">{WEEK[lang].map((d) => <i key={d}>{d}</i>)}</div>
      <div className="mo9">
        {Array.from({ length: blank }, (_, i) => <i key={i} />)}
        {Array.from({ length: size }, (_, i) => {
          const d = `${y}-${String(month + 1).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`, c = mark(d);
          return <button key={d} type="button" className={c || undefined} disabled={d < now || (allowed ? !allowed(d) : false)} aria-label={longDate(d, lang)} aria-pressed={!!c} onClick={() => pick(d)}>{i + 1}</button>;
        })}
      </div>
    </div>
  );
}

/** Class of a day inside a chosen range. */
export const dayMark = (d: string, a?: string, b?: string) => (!a || !b || d < a || d > b ? "" : a === b ? "e" : d === a ? "e e0" : d === b ? "e e1" : "in");

/** Dates of the tour filter: one day or a range. The trip plan is not touched. */
export function DatesSheet({ close }: { close: () => void }) {
  const { w } = useWords(), end = addDays(todayIso(), AHEAD);
  const [z, setZ] = useState<Partial<Dates>>(() => get().when);
  const box = useRef<HTMLElement>(null);
  useLayer(true, close, box, true);
  return (
    <Over>
      <div id="ts" data-hm-modal>
        <button type="button" className="dm" tabIndex={-1} aria-label={w("close")} onClick={close} />
        <section className="sh_" role="dialog" aria-modal="true" aria-label={w("dates")} ref={box}>
          <h2>{w("dates")}</h2>
          <Month start={z.a ? Math.max(0, monthsAhead(z.a)) : 0} last={monthsAhead(end)} allowed={(d) => d <= end} mark={(d) => dayMark(d, z.a, z.b || z.a)} pick={(d) => setZ(z.a && !z.b && d >= z.a ? { a: z.a, b: d } : { a: d })} />
          <div className="ac">
            <button type="button" onClick={() => { set({ when: {} }); close(); }}>{w("clear")}</button>
            <button type="button" className="nB t" onClick={() => { set({ when: z.a ? { a: z.a, b: z.b || z.a } : {} }); close(); }}>{w("done")}</button>
          </div>
        </section>
      </div>
    </Over>
  );
}

/** The tear-off calendar leaf: the first trip day still ahead, or a plus. */
function Leaf({ plan }: { plan: Plan }) {
  const { lang } = useWords();
  const now = todayIso();
  const days = Object.values(plan).flatMap((z) => (z.a && z.b ? [z.a < now ? now : z.a] : [])).sort();
  const d = days[0];
  return <i className="kl"><img src="/hm/o-listok.webp" alt="" />{d ? <><b>{Number(d.slice(8))}</b><small>{shortMonth(d, lang)}</small></> : <Icon n="plus" />}</i>;
}

export function TripStrip({ cities, live, edit }: { cities: CityRow[]; /** Cities with tours. */ live: CityRow[]; edit: () => void }) {
  const { lang, w } = useWords();
  const s = useStore();
  const mine = cities.filter((c) => c.id in s.plan), cab = useContext(CabContext);
  const toggle = (id: string) => set({ cities: get().cities.includes(id) ? get().cities.filter((x) => x !== id) : [...get().cities.filter((x) => x in s.plan), id], near: false });
  return (
    <section className={`nR ${mine.length ? "on" : ""}`} aria-label={w("myTrip")}>
      <Band />
      {mine.length ? (
        <div className="nRt">
          <div className={`nRs ${mine.length > 3 ? "mo_" : ""}`} role="group" aria-label={w("tripCities")}>
            {mine.map((c) => {
              const z = s.plan[c.id]!;
              return (
                <button key={c.id} type="button" aria-pressed={live.includes(c) ? s.cities.includes(c.id) : undefined} onClick={() => (live.includes(c) ? toggle(c.id) : cab?.open({ page: "book", b: `city.${c.slug}` }))}>
                  <i><img src={cityDrawing(c.slug)} alt="" /></i><b>{cityName(c.slug, c.name, lang)}</b><small>{z.a && z.b ? range(z.a, z.b, lang) : w("dates")}</small>
                </button>
              );
            })}
          </div>
          <button type="button" className="kb" aria-label={w("editTrip")} onClick={edit}><Leaf plan={s.plan} /><b>{w("edit")}</b></button>
        </div>
      ) : (
        <button type="button" className="em" onClick={edit}><span><b>{w("myTrip")}</b><small>{w("citiesDates")}</small></span><Leaf plan={{}} /></button>
      )}
    </section>
  );
}

export function TripSheet({ cities, photo, close }: { cities: CityRow[]; photo: (c: CityRow) => string | null; close: () => void }) {
  const { lang, w } = useWords();
  const [plan, setPlan] = useState<Plan>(() => get().plan);
  const [one, setOne] = useState(() => { const z = Object.values(get().plan); return z.length > 1 && z.every((x) => x.a && x.a === z[0]!.a && x.b === z[0]!.b); });
  const [open, setOpen] = useState("");
  const [from, setFrom] = useState(""); // first tap of a range
  const box = useRef<HTMLElement>(null);
  useLayer(true, close, box, true);

  const mine = cities.filter((c) => c.id in plan);
  const rows = one && mine.length ? [mine[0]!] : mine;
  const toggle = (id: string) => {
    const next = { ...plan };
    if (id in next) delete next[id];
    else next[id] = one ? { ...Object.values(plan)[0] } : {};
    setPlan(next);
    setFrom("");
    setOpen(id in next ? id : "");
  };
  const pick = (id: string, d: string) => {
    if (!from || d < from) { setFrom(d); return; }
    const z: Dates = { a: from, b: d };
    setPlan(one ? Object.fromEntries(Object.keys(plan).map((k) => [k, z])) : { ...plan, [id]: z });
    setFrom("");
    // The next city without dates opens by itself.
    const next = one ? undefined : mine.find((c) => c.id !== id && !plan[c.id]!.a);
    setOpen(next?.id ?? "");
  };
  return (
    <Over>
      <div id="ts" data-hm-modal>
        <button type="button" className="dm" tabIndex={-1} aria-label={w("close")} onClick={close} />
        <section className="sh_" role="dialog" aria-modal="true" aria-label={w("myTrip")} ref={box}>
          <h2>{w("myTrip")}</h2>
          <div className="nC">
            {cities.map((c) => {
              const src = CITY_PHOTO[c.slug] ?? photo(c);
              return <button key={c.id} type="button" aria-pressed={c.id in plan} onClick={() => toggle(c.id)}><i>{src ? <img src={src} alt="" /> : <Icon n="pin" />}</i><b>{cityName(c.slug, c.name, lang)}</b></button>;
            })}
          </div>
          {mine.length > 1 ? (
            <button type="button" className="rw" role="switch" aria-checked={one} onClick={() => {
              const on = !one, z = Object.values(plan).find((x) => x.a) ?? {};
              setOne(on); setFrom(""); setOpen("");
              if (on) setPlan(Object.fromEntries(Object.keys(plan).map((k) => [k, z])));
            }}>{w("sameDates")}<u /></button>
          ) : null}
          {rows.map((c) => {
            const z = plan[c.id]!, on = open === c.id;
            return (
              <div className="rg" key={c.id}>
                <button type="button" className="rw" aria-expanded={on} onClick={() => { setOpen(on ? "" : c.id); setFrom(""); }}>
                  {one ? w("allCities") : cityName(c.slug, c.name, lang)}<em>{on && from ? `${range(from, from, lang)} –` : z.a && z.b ? range(z.a, z.b, lang) : w("dates")}</em>
                </button>
                {on ? <Month key={c.id} start={z.a ? Math.max(0, monthsAhead(z.a)) : 0} last={17} pick={(d) => pick(c.id, d)} mark={(d) => dayMark(d, from || z.a, from || z.b)} /> : null}
              </div>
            );
          })}
          <div className="ac">
            <button type="button" onClick={() => { setPlan({}); setOpen(""); setFrom(""); setOne(false); }}>{w("clear")}</button>
            <button type="button" className="nB t" onClick={() => {
              // One tapped day is a one-day stay.
              const done = from && open ? (one ? Object.fromEntries(Object.keys(plan).map((k) => [k, { a: from, b: from }])) : { ...plan, [open]: { a: from, b: from } }) : plan;
              void savePlan(done); close();
            }}>{w("done")}</button>
          </div>
        </section>
      </div>
    </Over>
  );
}
