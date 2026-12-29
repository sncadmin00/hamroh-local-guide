import { useState } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useI18n, type Lang } from "@/lib/i18n";
import { approveTour, approveTourRevision, listPendingTours, listTourRevisions, rejectTour, rejectTourRevision } from "@/lib/admin-portal.functions";
import { cap } from "@/components/home/cabinet-parts";
import { languageName, paragraphs } from "@/components/home/detail-shared";
import { CITY, from, Photo, plain, type L } from "@/components/home/shared";
import "@/components/home/detail.css";
import { categoryName, cityName } from "@/components/hm/base";
import { count, Empty, own, ownList, R, Row, useOpen, useRun, Why } from "./admin-parts";

export type PendingTour = Awaited<ReturnType<typeof listPendingTours>>[number];
type Edit = Awaited<ReturnType<typeof listTourRevisions>>[number];
type Named = { id: string; slug: string; name: string };

const T = {
  none: { ru: "Все туры проверены", uz: "Barça turlar tekşirilgan", en: "All tours reviewed" },
  returned: { ru: "Ждут правок гида", uz: "Gid tuzatişini kutmoqda", en: "Waiting for the guide's changes" },
  noPlace: { ru: "Нет места встречи", uz: "Uçraşuv joyi yöq", en: "No meeting place" },
  long: { ru: "Длительность", uz: "Davomiyligi", en: "Duration" },
  price: { ru: "Цена", uz: "Narxi", en: "Price" },
  place: { ru: "Место встречи", uz: "Uçraşuv joyi", en: "Meeting place" },
  absent: { ru: "не указано", uz: "körsatilmagan", en: "not set" },
  reason: { ru: "Что исправить", uz: "Nimani tuzatiş kerak", en: "What to fix" },
  publish: { ru: "Опубликовать", uz: "E'lon qiliş", en: "Publish" },
  back: { ru: "Вернуть гиду", uz: "Gidga qaytariş", en: "Return to guide" },
  why: { ru: "Что исправить, это увидит гид", uz: "Nimani tuzatiş kerak, buni gid köradi", en: "What to fix, the guide will see it" },
  site: { ru: "Как на сайте", uz: "Saytdagidek", en: "As on the site" },
  hide: { ru: "Скрыть", uz: "Yaşiriş", en: "Hide" },
  hint: { ru: "Без места встречи опубликовать нельзя.", uz: "Uçraşuv joyisiz e'lon qilib bölmaydi.", en: "A tour cannot be published without a meeting place." },
  published: { ru: "Тур опубликован", uz: "Tur e'lon qilindi", en: "Tour published" },
  sent: { ru: "Тур вернулся гиду", uz: "Tur gidga qaytdi", en: "Tour returned to the guide" },
  see: { ru: "Что увидите", uz: "Nimalarni körasiz", en: "Highlights" },
  inc: { ru: "Включено", uz: "Narxga kiradi", en: "Included" },
  exc: { ru: "Не включено", uz: "Narxga kirmaydi", en: "Not included" },
  edit: { ru: "Правка", uz: "Tuzatiş", en: "Edit" },
  now: { ru: "Сейчас", uz: "Hozir", en: "Now" },
  next: { ru: "Станет", uz: "Yangisi", en: "New" },
  approved: { ru: "Правка опубликована", uz: "Tuzatiş e'lon qilindi", en: "Edit published" },
  editSent: { ru: "Правка вернулась гиду", uz: "Tuzatiş gidga qaytdi", en: "Edit returned to the guide" },
  yes: { ru: "Да", uz: "Ha", en: "Yes" },
  no: { ru: "Нет", uz: "Yöq", en: "No" },
} satisfies Record<string, L>;
/** The parts of an approved tour that wait for the team, in the order of the tour page. */
const PARTS: Array<[string, L]> = [
  ["cover_url", { ru: "Фото", uz: "Surat", en: "Photo" }], ["title", { ru: "Название", uz: "Nomi", en: "Title" }], ["short_description", { ru: "Описание", uz: "Tavsif", en: "Description" }],
  ["city_id", { ru: "Город", uz: "Şahar", en: "City" }], ["category_ids", { ru: "Темы", uz: "Mavzular", en: "Topics" }], ["highlights", T.see], ["included", T.inc], ["not_included", T.exc],
  ["wear", { ru: "Что надеть", uz: "Nima kiyiş kerak", en: "What to wear" }], ["transport_included", { ru: "Транспорт включён", uz: "Transport kiradi", en: "Transport included" }], ["base_language", { ru: "Язык текста", uz: "Matn tili", en: "Text language" }],
];

const city = (t: PendingTour, lang: Lang) => { const c = t.cities as { name: string; slug: string } | null; return c ? CITY[c.slug]?.name[lang] ?? c.name : ""; };
const long = (n: number, lang: Lang) => (Number.isInteger(n) ? count(n, lang, ["час", "часа", "часов"], "soat", ["hour", "hours"]) : `${String(n).replace(".", lang === "en" ? "." : ",")} ${{ ru: "часа", uz: "soat", en: "hours" }[lang]}`);

export function TourModerationPanel({ tours, edits, cities, categories }: { tours: PendingTour[]; edits: Edit[]; cities: Named[]; categories: Named[] }) {
  const { lang } = useI18n();
  const o = useOpen();
  const pending = tours.filter((t) => t.moderation_status === "pending_review"), returned = tours.filter((t) => t.moderation_status === "rejected");
  const row = (t: PendingTour) => (
    <Row key={t.id} open={o.open === t.id} toggle={() => o.toggle(t.id)} title={own(t, "title", lang)} sub={[(t.guides as { name: string } | null)?.name, city(t, lang)].filter(Boolean).join(", ")} em={t.meeting_point?.trim() ? undefined : T.noPlace[lang]} img={t.cover_url}>
      <Box t={t} form={o.form} setForm={o.setForm} close={o.close} lang={lang} />
    </Row>
  );
  const change = (e: Edit) => (
    <Row key={e.tour_id} open={o.open === e.tour_id} toggle={() => o.toggle(e.tour_id)} title={own(e.live, "title", lang)} sub={[e.guide?.name, e.live_city && cityName(e.live_city.slug, e.live_city.name, lang)].filter(Boolean).join(", ")} em={T.edit[lang]} img={e.live.cover_url}>
      <Change key={e.version} e={e} form={o.form} setForm={o.setForm} close={o.close} cities={cities} categories={categories} lang={lang} />
    </Row>
  );
  const wait = edits.filter((e) => e.status === "pending"), back = edits.filter((e) => e.status === "rejected");
  return (
    <>
      {pending.length || wait.length ? <>{pending.map(row)}{wait.map(change)}</> : <Empty text={T.none[lang]} />}
      {returned.length || back.length ? <><h2>{T.returned[lang]}</h2>{returned.map(row)}{back.map(change)}</> : null}
    </>
  );
}

function Box({ t, form, setForm, close, lang }: { t: PendingTour; form: boolean; setForm: (v: boolean) => void; close: () => void; lang: Lang }) {
  const { busy, run } = useRun(lang, "moderation", "counts");
  const approve = useServerFn(approveTour), reject = useServerFn(rejectTour);
  const [view, setView] = useState(false);
  const at = t.meeting_point?.trim();
  const text = paragraphs(own(t, "description_md", lang) || own(t, "short_description", lang), plain);
  const end = (ok: boolean) => { if (ok) close(); };
  return (
    <>
      <div className="ha-bx">
        <Photo src={t.cover_url} name={own(t, "title", lang)} />
        <div>
          {text.length ? <p className="ha-ab">{text.join("\n\n")}</p> : null}
          {t.duration_hours ? <R k={T.long[lang]}>{long(Number(t.duration_hours), lang)}</R> : null}
          {t.price_from ? <R k={T.price[lang]}>{from(Number(t.price_from), lang)}</R> : null}
          <R k={T.place[lang]}>{at && t.meeting_lat && t.meeting_lng ? <a href={`https://www.google.com/maps?q=${t.meeting_lat},${t.meeting_lng}`} target="_blank" rel="noreferrer">{at}</a> : at || T.absent[lang]}</R>
          {t.moderation_status === "rejected" && t.rejection_reason ? <R k={T.reason[lang]}><span className="v">{t.rejection_reason}</span></R> : null}
          {form ? <Why label={T.why[lang]} button={T.back[lang]} busy={busy} lang={lang} back={() => setForm(false)} send={(reason) => void run(() => reject({ data: { id: t.id, reason } }), T.sent[lang]).then(end)} /> : (
            <>
              <div className="ha-two">
                <button type="button" className="hh-btn w" disabled={!at || busy} onClick={() => void run(() => approve({ data: { id: t.id } }), T.published[lang]).then(end)}>{T.publish[lang]}</button>
                <button type="button" className="hc-ln" onClick={() => setForm(true)}>{T.back[lang]}</button>
                <button type="button" className="hc-ln" aria-expanded={view} onClick={() => setView(!view)}>{view ? T.hide[lang] : T.site[lang]}</button>
              </div>
              {at ? null : <p className="ha-hint">{T.hint[lang]}</p>}
            </>
          )}
        </div>
      </div>
      {view ? <Preview t={t} text={text} lang={lang} /> : null}
    </>
  );
}

/** An edit of an approved tour: what tourists see now next to what the guide sends. */
function Change({ e, form, setForm, close, cities, categories, lang }: { e: Edit; form: boolean; setForm: (v: boolean) => void; close: () => void; cities: Named[]; categories: Named[]; lang: Lang }) {
  const { busy, run } = useRun(lang, "edits", "counts");
  const approve = useServerFn(approveTourRevision), reject = useServerFn(rejectTourRevision);
  const at = { tour_id: e.tour_id, version: e.version }, end = (ok: boolean) => { if (ok) close(); };
  const text = (k: string, row: Edit["live"]): string => {
    const v = row[k];
    if (k === "city_id") { const c = cities.find((q) => q.id === v); return c ? cityName(c.slug, c.name, lang) : ""; }
    if (k === "category_ids") return categories.filter((c) => (v ?? []).includes(c.id)).map((c) => categoryName(c.slug, c.name, lang)).join(", ");
    if (k === "transport_included") return T[v ? "yes" : "no"][lang];
    if (k === "base_language") return v ? languageName(v, lang) : "";
    // The same column on both sides, the admin's language first: the change may be in one translation only.
    const say = (q: string) => [row[q]].flat().filter(Boolean).join("\n"), other = row === e.live ? e.next : e.live;
    const names = [k, ...(k === "short_description" ? ["description_md"] : [])].flatMap((n) => [`${n}_${lang}`, n, `${n}_ru`, `${n}_uz`, `${n}_en`]);
    return say(names.find((n) => say(n) !== [other[n]].flat().filter(Boolean).join("\n")) ?? k);
  };
  return (
    <div className="ha-ch">
      <div className="h"><b>{T.now[lang]}</b><b>{T.next[lang]}</b></div>
      {PARTS.filter(([k]) => e.changed.includes(k)).map(([k, name]) => (
        <section key={k}>
          <h3>{name[lang]}</h3>
          {[e.live, e.next].map((row, i) => <div key={i}>{k === "cover_url" ? <Photo src={row.cover_url} name={own(row, "title", lang)} /> : <p>{text(k, row) || T.absent[lang]}</p>}</div>)}
        </section>
      ))}
      <div className="e">
        {e.status === "rejected" ? (e.reason ? <R k={T.reason[lang]}><span className="v">{e.reason}</span></R> : null)
          : form ? <Why label={T.why[lang]} button={T.back[lang]} busy={busy} lang={lang} back={() => setForm(false)} send={(reason) => void run(() => reject({ data: { ...at, reason } }), T.editSent[lang]).then(end)} /> : (
            <div className="ha-two">
              <button type="button" className="hh-btn" disabled={busy} onClick={() => void run(() => approve({ data: at }), T.approved[lang]).then(end)}>{T.publish[lang]}</button>
              <button type="button" className="hc-ln" onClick={() => setForm(true)}>{T.back[lang]}</button>
            </div>
          )}
      </div>
    </div>
  );
}

/** The public page shows only published tours, so the admin sees the same content here. */
function Preview({ t, text, lang }: { t: PendingTour; text: string[]; lang: Lang }) {
  const lead = plain(own(t, "short_description", lang));
  const meta = [city(t, lang), t.duration_hours ? long(Number(t.duration_hours), lang) : "", (t.languages ?? []).map((l: string) => languageName(l, lang)).join(", ")].filter(Boolean).join(", ");
  const list = (title: L, items: string[]) => (items.length ? <><h3>{title[lang]}</h3><ul>{items.map((x) => <li key={x}>{x}</li>)}</ul></> : null);
  return (
    <div className="ha-pv hd" style={{ marginBottom: 38 }}>
      <div className="hd-hero">
        {t.cover_url ? <img src={t.cover_url} alt="" /> : null}
        <div><h1>{own(t, "title", lang)}</h1><p className="hd-pl">{cap(meta)}</p></div>
      </div>
      <div className="b">
        {lead ? <p className="hd-lead">{lead}</p> : null}
        {text.filter((p) => p !== lead).map((p, i) => <p key={i} style={{ marginBottom: 14 }}>{p}</p>)}
        {list(T.see, ownList(t, "highlights", lang))}
        {list(T.inc, ownList(t, "included", lang))}
        {list(T.exc, ownList(t, "not_included", lang))}
        {t.meeting_point?.trim() ? <><h3>{T.place[lang]}</h3><p>{t.meeting_point}</p></> : null}
      </div>
    </div>
  );
}
