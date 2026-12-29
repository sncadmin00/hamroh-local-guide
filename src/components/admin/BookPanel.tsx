import { useState, type DragEvent, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { useI18n, type Lang } from "@/lib/i18n";
import type { L } from "@/components/home/shared";
import { Icon } from "@/components/hm/base";
import { A, count, errorText, say, useReload } from "./admin-parts";
import { D, Drawer, slugOf, text, type Field, type Rec, type Words } from "./Drawer";
import { toast } from "sonner";

/* The guidebook: facts, questions with answers, and cities. Every save can be taken back from the message that follows it. */

const l = (ru: string, uz: string, en: string): L => ({ ru, uz, en });
const T = {
  facts: l("Факты", "Faktlar", "Facts"), questions: l("Вопросы", "Savollar", "Questions"), cities: l("Города", "Şaharlar", "Cities"), fact: l("Факт", "Fakt", "Fact"), question: l("Вопрос", "Savol", "Question"), city: l("Город", "Şahar", "City"), answer: l("Ответ", "Javob", "Answer"), see: l("Что посмотреть", "Nimalarni köriş", "What to see"),
  newFact: l("Новый факт", "Yangi fakt", "New fact"), newQuestion: l("Новый вопрос", "Yangi savol", "New question"), newCity: l("Новый город", "Yangi şahar", "New city"), newAnswer: l("Новый ответ", "Yangi javob", "New answer"),
  hidden: l("Скрытые", "Yaşirilganlar", "Hidden"), hid: l("Скрыт", "Yaşirin", "Hidden"), add: l("Добавить", "Qöşiş", "Add"), editQ: l("Изменить вопрос", "Savolni özgartiriş", "Edit the question"), editC: l("Изменить город", "Şaharni özgartiriş", "Edit the city"), answers: l("Ответы", "Javoblar", "Answers"),
  tours: l("Туры в конце", "Oxiridagi turlar", "Tours at the end"), stories: l("Истории", "Hikoyalar", "Stories"), noRoad: l("Нет дороги", "Yöl yozilmagan", "No directions"), moved: l("Переставлено", "Joyi özgardi", "Moved"), small: l("Маленькая", "Kiçik", "Small"), big: l("Большая", "Katta", "Large"),
} satisfies Record<string, L>;
const F = {
  big: { k: "big", label: l("Крупно", "Yirik", "Large text"), tr: true, must: true, max: 26 }, caption: { k: "caption", label: l("Подпись", "Izoh", "Caption"), tr: true, must: true, max: 60 }, text: { k: "text", label: l("Подробно", "Batafsil", "Details"), tr: true, must: true, type: "area", max: 400 },
  source: { k: "source_name", label: l("Источник", "Manba", "Source"), tr: true, must: true }, url: { k: "source_url", label: l("Ссылка на источник", "Manba havolasi", "Link to the source"), type: "url", must: true },
} satisfies Record<string, Field>;
const PAIR = ["", "t", "", "", "n", "", ""], SINGLE = ["n", "", "t"];
type Tab = "facts" | "questions" | "cities";
const TABLE = { facts: "guide_facts", questions: "guide_questions", cities: "guide_cities" } as const, KEY = { facts: "id", questions: "key", cities: "slug" } as const;
type Open = { kind: Tab | "block"; id: string | null; at?: number; of?: "questions" | "cities" };

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- the guidebook tables are read by name
const db = (table: string) => (supabase as any).from(table);
const clean = (w: Words) => Object.fromEntries(Object.entries(w ?? {}).map(([k, v]) => [k, (v ?? "").trim()]).filter(([, v]) => v));
const NONE: Rec[] = [];

/** The same columns as in the app: a large card alone, small ones in pairs. */
function columns(facts: Rec[]) {
  const out: Rec[][] = []; let pair: Rec[] = [];
  for (const f of facts) if (f.large) out.push([f]); else { pair.push(f); if (pair.length > 1) { out.push(pair); pair = []; } }
  if (pair.length) out.push(pair);
  return out;
}
/** Columns and order for every shown fact; hidden ones only remember their size. */
const laid = (facts: Rec[]) => {
  const at = new Map<string, number>();
  columns(facts.filter((f) => f.published)).forEach((c, i) => c.forEach((f) => at.set(f.id, i)));
  return facts.map((f, i) => ({ ...f, sort_order: i, col: at.get(f.id) ?? (f.large ? -1 : -2) }));
};
const long = (s: string) => (s.length > 9 ? "l" : "");
const Card = ({ f, lang }: { f: Rec; lang: Lang }) => <><b className={long(text(f.big, lang))}>{text(f.big, lang)}</b><span>{text(f.caption, lang)}</span></>;
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export function BookPanel() {
  const { lang } = useI18n();
  const client = useQueryClient(), reload = useReload();
  const [tab, setTab] = useState<Tab>("facts"), [row, setRow] = useState<string | null>(null), [open, setOpen] = useState<Open | null>(null), [drag, setDrag] = useState<string | null>(null), [over, setOver] = useState<string | null>(null), [busy, setBusy] = useState(false);
  const q = useQuery({
    queryKey: ["admin", "book"],
    queryFn: async () => {
      const get = async (table: string, cols = "*", order = "sort_order") => { const { data, error } = await db(table).select(cols).order(order); if (error) throw new Error(error.message); return data as unknown as Rec[]; };
      const [facts, questions, cities, stories, tours, home] = await Promise.all([get("guide_facts"), get("guide_questions"), get("guide_cities"), get("guide_stories", "slug, title, sort_order"), get("tours", "id, title, title_ru, title_uz, title_en, published, sort_order"), get("cities", "id, slug, sort_order")]);
      const shown = facts.filter((f) => f.published), alone = (f: Rec) => (f.published ? shown.filter((x) => x.col === f.col).length === 1 : f.col === -1);
      return { facts: facts.map((f): Rec => ({ ...f, large: alone(f) })).sort((a, b) => Number(!a.published) - Number(!b.published) || (a.published ? a.col - b.col : 0) || a.sort_order - b.sort_order), questions, cities, stories, tours, home };
    },
  });
  const data = q.data;
  if (!data) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;

  /** Writes what changed in one table and offers to take it back. */
  const store = async (kind: Tab, next: Rec[], done: string, undoable = true) => {
    const key = KEY[kind], was = data[kind], strip = (r: Rec) => { const { large: _large, ...x } = r; return x; };
    const changed = next.filter((r) => JSON.stringify(strip(r)) !== JSON.stringify(strip(was.find((x) => x[key] === r[key]) ?? {}))), gone = was.filter((r) => !next.some((x) => x[key] === r[key]));
    if (changed.length) { const { error } = await db(TABLE[kind]).upsert(changed.map(strip) as never, { onConflict: key }); if (error) throw new Error(error.message); }
    if (gone.length) { const { error } = await db(TABLE[kind]).delete().in(key, gone.map((r) => r[key])); if (error) throw new Error(error.message); }
    const fresh = async () => { await Promise.all([reload("book"), client.invalidateQueries({ queryKey: ["guidebook"] })]); };
    await fresh();
    if (!undoable) return void say(done, lang);
    const came = changed.filter((r) => !was.some((x) => x[key] === r[key])).map((r) => r[key]);
    say(done, lang, () => void (async () => {
      const back = [...was.filter((r) => changed.some((x) => x[key] === r[key])), ...gone];
      const { error } = back.length ? await db(TABLE[kind]).upsert(back.map(strip) as never, { onConflict: key }) : { error: null };
      const drop = !error && came.length ? await db(TABLE[kind]).delete().in(key, came) : { error: null };
      if (error || drop.error) toast.error(errorText(error ?? drop.error, lang));
      await fresh();
    })());
  };
  const order = (kind: Tab, rows: Rec[]) => (kind === "facts" ? laid(rows) : rows.map((r, i) => ({ ...r, sort_order: i })));
  const quick = (kind: Tab, next: Rec[], done: string) => { if (busy) return; setBusy(true); void store(kind, next, done).catch((e) => toast.error(errorText(e, lang))).finally(() => setBusy(false)); };
  const drop = (e: DragEvent, id: string) => {
    e.preventDefault(); setOver(null);
    if (!drag || drag === id) return;
    const list = data.facts.filter((f) => f.id !== drag);
    list.splice(data.facts.findIndex((f) => f.id === id), 0, data.facts.find((f) => f.id === drag)!);
    quick("facts", order("facts", list), T.moved[lang]);
  };
  const shown = data.facts.filter((f) => f.published), hidden = data.facts.filter((f) => !f.published);
  let n = 0, g = 0;
  const tile = (f: Rec, cls: string, move = false) => (
    <button type="button" key={f.id} className={`${cls}${drag === f.id ? " dr" : ""}${over === f.id ? " ov" : ""}`} aria-haspopup="dialog" onClick={() => setOpen({ kind: "facts", id: f.id })}
      {...(move && { draggable: true, onDragStart: (e: DragEvent) => { e.dataTransfer.effectAllowed = "move"; setDrag(f.id); }, onDragOver: (e: DragEvent) => { if (drag) { e.preventDefault(); setOver(f.id); } }, onDragLeave: () => setOver(null), onDrop: (e: DragEvent) => drop(e, f.id), onDragEnd: () => { setDrag(null); setOver(null); } })}><Card f={f} lang={lang} /></button>
  );
  const chips = (r: Rec, field: string, label: string, options: Array<[string, string]>) => options.length ? (
    <><h3>{label}</h3><div className="pc">{options.map(([id, name]) => { const on = (r[field] as string[]).includes(id); return <button type="button" key={id} aria-pressed={on} disabled={busy} onClick={() => quick("questions", data.questions.map((x) => (x === r ? { ...x, [field]: on ? x[field].filter((v: string) => v !== id) : [...x[field], id] } : x)), D.saved[lang])}>{name}</button>; })}</div></>
  ) : null;
  const rows = (kind: "questions" | "cities") => data[kind].map((r) => {
    const key = r[KEY[kind]] as string, on = row === kind + key, city = kind === "cities", photo = city ? r.photo : null, blocks = (r.blocks ?? []) as Rec[], title = text(city ? r.name : r.title, lang), days = city ? text(r.days, lang) : "";
    const em = !r.published ? T.hid[lang] : city ? (text(r.how_to_get, lang) ? "" : T.noRoad[lang]) : count(blocks.length, lang, ["ответ", "ответа", "ответов"], "javob", ["answer", "answers"]);
    return (
      <div className="ha-li" key={key}>
        <button type="button" className={`ha-row${photo ? "" : " n q"}${r.published ? "" : " of"}`} aria-expanded={on} onClick={() => setRow(on ? null : kind + key)}>
          {photo ? <img src={photo} alt="" loading="lazy" style={{ objectPosition: r.photo_pos ?? undefined }} /> : null}<span><b>{title}</b>{days ? <span>{days}</span> : null}</span>{em ? <em>{em}</em> : null}
        </button>
        {on ? (
          <div className="pbx">
            <button type="button" className="hc-ln" aria-haspopup="dialog" onClick={() => setOpen({ kind, id: key })}>{(city ? T.editC : T.editQ)[lang]}</button>
            <h3>{(city ? T.see : T.answers)[lang]}</h3>
            {blocks.map((b, i) => <button type="button" key={i} className={b.photo ? "pb" : "pb n"} aria-haspopup="dialog" onClick={() => setOpen({ kind: "block", of: kind, id: key, at: i })}>{b.photo ? <img src={b.photo} alt="" loading="lazy" style={{ objectPosition: b.photo_pos ?? undefined }} /> : null}<span><b>{text(b.title, lang)}</b><span>{text(b.text, lang)}</span></span></button>)}
            <button type="button" className="hc-ln pa" aria-haspopup="dialog" onClick={() => setOpen({ kind: "block", of: kind, id: key })}><Icon n="plus" />{T.add[lang]}</button>
            {city ? null : <>
              {chips(r, "city_slugs", T.cities[lang], data.cities.map((c) => [c.slug, text(c.name, lang)]))}
              {chips(r, "story_slugs", T.stories[lang], data.stories.map((x) => [x.slug, text(x.title, lang)]))}
              {chips(r, "tour_ids", T.tours[lang], data.tours.filter((t) => t.published || r.tour_ids.includes(t.id)).map((t) => [t.id, t[`title_${lang}`] || t.title]))}
            </>}
          </div>
        ) : null}
      </div>
    );
  });

  return (
    <>
      <div className="ha-hh bk">
        <div className="ha-fl">{(["facts", "questions", "cities"] as const).map((k) => <button type="button" key={k} aria-pressed={tab === k} onClick={() => { setTab(k); setRow(null); }}>{T[k][lang]} <i>{data[k].length}</i></button>)}</div>
        <button type="button" className="hh-btn pa" aria-haspopup="dialog" onClick={() => setOpen({ kind: tab, id: null })}><Icon n="plus" />{{ facts: T.fact, questions: T.question, cities: T.city }[tab][lang]}</button>
      </div>
      {tab === "facts" ? (
        <>
          <div className="ha-xfm">{columns(shown).map((c) => <div key={c[0]!.id}>{c.map((f) => tile(f, c.length > 1 ? PAIR[n++ % 7]! : `xb_ ${SINGLE[g++ % 3]}`, true))}</div>)}</div>
          {hidden.length ? <><h2>{T.hidden[lang]}</h2><div className="ha-xfm of">{hidden.map((f) => <div key={f.id}>{tile(f, "")}</div>)}</div></> : null}
        </>
      ) : rows(tab)}
      {open ? <Editor key={JSON.stringify(open)} open={open} data={data} lang={lang} close={() => setOpen(null)} store={store} order={order} opened={(k) => setRow(k)} /> : null}
    </>
  );
}

type Data = Record<Tab, Rec[]> & { home: Rec[] };
function Editor({ open, data, lang, close, store, order, opened }: { open: Open; data: Data; lang: Lang; close: () => void; store: (kind: Tab, next: Rec[], done: string) => Promise<void>; order: (kind: Tab, rows: Rec[]) => Rec[]; opened: (k: string | null) => void }) {
  const block = open.kind === "block", kind = (block ? open.of! : open.kind) as Tab, key = KEY[kind], list = block ? ((data[kind].find((r) => r[key] === open.id)!.blocks ?? NONE) as Rec[]) : data[kind];
  const at = block ? open.at ?? -1 : open.id ? list.findIndex((r) => r[key] === open.id) : -1, row = at < 0 ? null : list[at]!, isNew = !row;
  const fact = open.kind === "facts", question = open.kind === "questions", city = open.kind === "cities";
  const fields: Field[] = fact ? [F.big, F.caption, F.text, F.source, F.url, { k: "size", label: l("Размер", "Ölçam", "Size"), type: "one", must: true, options: [{ id: "small", name: T.small[lang] }, { id: "big", name: T.big[lang] }] }]
    : question ? [{ k: "title", label: T.question, tr: true, must: true, max: 40 }]
    : city ? [{ k: "name", label: l("Название", "Nomi", "Name"), tr: true, must: true, max: 30 }, { k: "days", label: l("Сколько дней", "Neça kun", "How many days"), tr: true, max: 20 }, { k: "how_to_get", label: l("Как доехать", "Qanday boriladi", "How to get there"), tr: true, type: "area" }, { k: "lat", label: l("Широта", "Kenglik", "Latitude"), type: "num", must: true }, { k: "lng", label: l("Долгота", "Uzunlik", "Longitude"), type: "num", must: true }, { k: "credit", label: l("Автор фото", "Surat muallifi", "Photo by"), tr: true }]
    : [{ k: "title", label: l("Заголовок", "Sarlavha", "Heading"), tr: true, must: true, max: 50 }, { k: "text", label: l("Текст", "Matn", "Text"), tr: true, must: true, type: "area" }];
  const start: Rec = { on: row ? row.published !== false : true, photo: row?.photo ?? null, ...(fact && { size: row?.large ? "big" : "small" }) };
  for (const f of fields) if (f.tr) start[f.k] = typeof row?.[f.k] === "string" ? { ru: row[f.k] } : { ...(row?.[f.k] ?? {}) }; else if (f.k !== "size") start[f.k] = row?.[f.k] != null ? String(row[f.k]) : "";

  const write = async (next: Rec[], done: string) => store(kind, block ? data[kind].map((r) => (r[key] === open.id ? { ...r, blocks: next } : r)) : order(kind, next), done);
  const save = async (d: Rec, to: number) => {
    const words = Object.fromEntries(fields.filter((f) => f.tr).map((f) => { const w = clean(d[f.k]); return [f.k, Object.keys(w).length || f.must ? w : null]; })), pic = d.photo_new ? { photo: d.photo, photo_pos: null } : { photo: d.photo };
    const name = (d.title ?? d.name ?? {}) as Words;
    let id = "";
    if (isNew && !block) { const base = slugOf(name.en || name.ru || ""); id = fact ? crypto.randomUUID() : list.some((r) => r[key] === base) ? `${base}-${crypto.randomUUID().slice(0, 4)}` : base; }
    const made: Rec = fact ? { ...(row ?? { id, key: `f-${id.slice(0, 8)}`, sort_order: 0, col: -2 }), ...words, source_url: d.source_url.trim(), published: d.on, large: d.size === "big" }
      : question ? { ...(row ?? { key: id, city_slugs: [], story_slugs: [], tour_ids: [], blocks: [], sort_order: 0 }), ...words, published: d.on }
      : city ? { ...(row ?? { slug: id, city_id: data.home.find((c) => c.slug === id)?.id ?? null, blocks: [], sort_order: 0, photo_pos: null }), ...words, ...pic, lat: d.lat, lng: d.lng, published: d.on }
      : { ...(row ?? { photo_pos: null }), ...words, ...pic };
    const next = list.filter((r) => r !== row);
    next.splice(to, 0, made);
    await write(next, D.saved[lang]);
    if (isNew && (question || city)) opened(kind + id);
  };
  const title = fact ? (isNew ? T.newFact : T.fact) : question ? (isNew ? T.newQuestion : T.question) : city ? (isNew ? T.newCity : T.city) : isNew ? T.newAnswer : open.of === "cities" ? T.see : T.answer;
  const preview = (d: Rec, to: Lang): ReactNode => {
    const x = (k: string) => text(d[k], to);
    if (fact) return <><div className="ha-xfm"><div><button type="button" tabIndex={-1} className={d.size === "big" ? "xb_ n" : ""}><Card f={d} lang={to} /></button></div></div><article className="xfs"><div className={`xfn ${long(x("big"))}`}><b>{x("big")}</b></div><div className="xfd"><h3>{cap(x("caption"))}</h3><p>{x("text")}</p>{x("source_name") ? <u>{x("source_name")}</u> : null}</div></article></>;
    if (question) return <article className="xqv"><b>{x("title")}</b><i><Icon n="plus" /></i></article>;
    return <article className="xbv">{d.photo ? <img src={d.photo} alt="" style={{ objectPosition: (d.photo === row?.photo && row?.photo_pos) || undefined }} /> : null}<h3>{x(city ? "name" : "title")}</h3>{city ? (x("days") || x("how_to_get") ? <div className="xcw"><b>{x("days")}</b><p>{x("how_to_get")}</p></div> : null) : <p>{x("text")}</p>}</article>;
  };
  return <Drawer title={title[lang]} fields={fields} start={start} isNew={isNew} folder="guidebook" photo={city ? "plain" : block ? "maybe" : undefined} needPhoto={city} spot={{ at: isNew ? list.length : at, total: list.length + (isNew ? 1 : 0) }} shown={!block}
    preview={preview} save={save} remove={isNew ? undefined : () => write(list.filter((r) => r !== row), D.deleted[lang])} close={close} />;
}
