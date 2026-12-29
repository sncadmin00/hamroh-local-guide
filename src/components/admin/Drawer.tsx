import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";
import { badUpload } from "@/lib/upload-check";
import { useI18n, type Lang } from "@/lib/i18n";
import type { L } from "@/components/home/shared";
import { Icon } from "@/components/hm/base";
import { errorText } from "./admin-parts";

/* The editor on the right of every admin list: preview, fields in three languages, place in the list, show or hide. */

export type Words = Partial<Record<Lang, string>>;
export type Option = { id: string; name: string };
// eslint-disable-next-line @typescript-eslint/no-explicit-any -- rows of many tables go through one form
export type Rec = Record<string, any>;
export type Field = {
  k: string; label: L; type?: "text" | "area" | "num" | "date" | "url" | "tel" | "one" | "many" | "lines" | "switch" | "time" | "per";
  options?: Option[]; must?: boolean; max?: number;
  /** Written in three languages. The draft keeps { ru, en, uz }. */
  tr?: boolean;
  /** "per": one small value for each item chosen in the field `of`. */
  of?: string; levels?: string[];
};
export const D = {
  save: { ru: "Сохранить", uz: "Saqlaş", en: "Save" }, del: { ru: "Удалить", uz: "Öçiriş", en: "Delete" }, drop: { ru: "Не сохранять", uz: "Saqlamaslik", en: "Discard" }, back: { ru: "Назад", uz: "Orqaga", en: "Back" },
  close: { ru: "Закрыть", uz: "Yopiş", en: "Close" }, lang: { ru: "Язык", uz: "Til", en: "Language" }, photo: { ru: "Добавить фото", uz: "Surat qöşiş", en: "Add a photo" }, other: { ru: "Другое фото", uz: "Boşqa surat", en: "Another photo" },
  noPhoto: { ru: "Убрать фото", uz: "Suratni olib taşlaş", en: "Remove the photo" }, place: { ru: "Место", uz: "Örni", en: "Position" }, before: { ru: "Раньше", uz: "Oldinroq", en: "Earlier" }, after: { ru: "Позже", uz: "Keyinroq", en: "Later" },
  show: { ru: "Показывать туристам", uz: "Sayyohlarga körsatiş", en: "Show to travellers" }, sure: { ru: "Удалить навсегда?", uz: "Butunlay öçirilsinmi?", en: "Delete for good?" }, fill: { ru: "Заполните поле", uz: "Maydonni töldiring", en: "Fill in this field" },
  saved: { ru: "Сохранено", uz: "Saqlandi", en: "Saved" }, deleted: { ru: "Удалено", uz: "Öçirildi", en: "Deleted" }, preview: { ru: "Как в приложении", uz: "Ilovadagidek", en: "As in the app" },
} satisfies Record<string, L>;
const TONGUES: Array<[Lang, string]> = [["ru", "Русский"], ["en", "English"], ["uz", "Özbekcha"]];
const OF: L = { ru: "из", uz: "/", en: "of" };

/** A smaller copy for the site; anything the browser cannot draw goes up as it is. */
async function small(file: File): Promise<Blob> {
  try {
    const bitmap = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(bitmap.width, bitmap.height)), c = document.createElement("canvas");
    c.width = Math.round(bitmap.width * k); c.height = Math.round(bitmap.height * k);
    c.getContext("2d")!.drawImage(bitmap, 0, 0, c.width, c.height);
    return await new Promise<Blob>((done) => c.toBlob((b) => done(b ?? file), "image/webp", 0.85));
  } catch { return file; }
}
export async function sendPhoto(file: File, folder: string) {
  const blob = await small(file), type = blob.type || file.type || "image/jpeg";
  const path = `${folder}/${crypto.randomUUID()}.${type.split("/")[1]!.replace("jpeg", "jpg")}`;
  const { error } = await supabase.storage.from("guide-photos").upload(path, blob, { contentType: type });
  if (error) throw new Error(error.message);
  return supabase.storage.from("guide-photos").getPublicUrl(path).data.publicUrl;
}

const SLOW: Record<string, string> = { а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "zh", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f", х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sch", ы: "y", э: "e", ю: "yu", я: "ya", ö: "o", ğ: "g", ş: "sh", ç: "ch" };
/** The page address of a new row. */
export const slugOf = (s: string) => s.toLowerCase().split("").map((c) => SLOW[c] ?? c).join("").normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || crypto.randomUUID().slice(0, 8);
export const text = (v: unknown, lang: Lang): string => (!v ? "" : typeof v === "string" ? v : (v as Words)[lang] || (v as Words).ru || (v as Words).en || (v as Words).uz || "");

export type Spot = { at: number; total: number };
type Props = {
  title: string; fields: Field[] | ((d: Rec) => Field[]); start: Rec; isNew?: boolean; folder: string;
  photo?: "plain" | "face" | "maybe"; needPhoto?: boolean; spot?: Spot; shown?: boolean; held?: string;
  preview?: (d: Rec, lang: Lang) => ReactNode; extra?: (d: Rec, set: (part: Rec) => void) => ReactNode;
  save: (d: Rec, at: number) => Promise<void>; remove?: () => Promise<void>; close: () => void;
};

export function Drawer({ title, fields: f, start, isNew, folder, photo, needPhoto, spot, shown, held, preview, extra, save, remove, close }: Props) {
  const { lang } = useI18n();
  const box = useRef<HTMLDialogElement>(null), was = useRef(document.activeElement as HTMLElement | null);
  const [d, setD] = useState<Rec>(start), [tongue, setTongue] = useState<Lang>("ru"), [at, setAt] = useState(spot?.at ?? 0);
  const [file, setFile] = useState<{ file: File; url: string } | null>(null);
  const [ask, setAsk] = useState<"" | "leave" | "del">(""), [bad, setBad] = useState(""), [err, setErr] = useState(""), [busy, setBusy] = useState(false);
  const fields = typeof f === "function" ? f(d) : f;
  const set = (part: Rec) => { setD((x) => ({ ...x, ...part })); setBad(""); setErr(""); };
  const changed = file || at !== (spot?.at ?? 0) || JSON.stringify(d) !== JSON.stringify(start);
  const leave = () => (busy ? undefined : changed && ask !== "leave" ? setAsk("leave") : close());

  useEffect(() => {
    const el = box.current!, back = was.current;
    el.showModal();
    document.documentElement.style.overflow = "hidden";
    return () => { document.documentElement.style.overflow = ""; back?.focus?.(); };
  }, []);
  useEffect(() => () => { if (file) URL.revokeObjectURL(file.url); }, [file]);
  useEffect(() => { if (bad) box.current?.querySelector<HTMLElement>("[aria-invalid=true]")?.focus(); }, [bad]);

  const num = (v: unknown) => (String(v ?? "").trim() === "" ? NaN : Number(String(v).replace(/\s/g, "").replace(",", ".")));
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (busy) return;
    const valueOf = (r: Rec, x: Field) => (x.tr ? (r[x.k] as Words)?.ru : r[x.k]), filled = (v: unknown) => (Array.isArray(v) ? v.length > 0 : String(v ?? "").trim() !== "");
    const wrong = fields.find((x) => {
      const v = valueOf(d, x);
      // An older row may lack a field that is needed now: its other fields can still be saved.
      if (!filled(v)) return x.must && (isNew || filled(valueOf(start, x)));
      return x.type === "url" ? !/^https:\/\/\S+\.\S+/.test(v) : x.type === "num" ? !Number.isFinite(num(v)) : false;
    });
    if (wrong) { if (wrong.tr) setTongue("ru"); setBad(wrong.k); return; }
    if (needPhoto && !d.photo && !file) { setBad("photo"); return; }
    setBusy(true); setErr("");
    try {
      const out = { ...d };
      for (const x of fields) if (x.type === "num") out[x.k] = Number.isFinite(num(d[x.k])) ? num(d[x.k]) : null;
      if (file) { out.photo = await sendPhoto(file.file, folder); out.photo_new = true; }
      await save(out, at);
      close();
    } catch (x) { setErr(errorText(x, lang)); setBusy(false); setAsk(""); }
  };
  const drop = async () => {
    setBusy(true); setErr("");
    try { await remove!(); close(); } catch (x) { setErr(errorText(x, lang)); setBusy(false); setAsk(""); }
  };
  const pick = (files: FileList | null) => {
    const x = files?.[0];
    if (!x) return;
    const no = badUpload(x, lang);
    if (no) { setErr(no); return; }
    setErr(""); setBad(""); setAsk(""); setFile({ file: x, url: URL.createObjectURL(x) });
  };
  const src = file?.url ?? (d.photo as string | null) ?? "", live: Rec = { ...d, photo: src };
  const any = fields.some((x) => x.tr);

  return (
    <dialog ref={box} className="ha-dw" aria-label={title} onCancel={(e) => { e.preventDefault(); leave(); }} onMouseDown={(e) => { if (e.target === box.current) leave(); }}>
      <form noValidate onSubmit={submit}>
        <header><h2>{title}</h2><button type="button" className="px" aria-label={D.close[lang]} onClick={leave}><Icon n="x" /></button></header>
        <div className={photo || preview ? "pg" : "pg np"}>
          {photo || preview ? (
            <div className="pv" aria-label={preview ? D.preview[lang] : undefined}>
              {preview ? preview(live, tongue) : <div className={photo === "face" ? "mp av" : "mp"}>{src ? <img src={src} alt="" /> : null}</div>}
              {photo ? (
                <div className="pp">
                  <label className="hc-ln"><Icon n="cam" />{(src ? D.other : D.photo)[lang]}<input type="file" accept="image/*" aria-invalid={bad === "photo" || undefined} onChange={(e) => { pick(e.target.files); e.target.value = ""; }} /></label>
                  {src && photo === "maybe" ? <button type="button" className="hc-ln" onClick={() => { setFile(null); set({ photo: null }); }}>{D.noPhoto[lang]}</button> : null}
                </div>
              ) : null}
            </div>
          ) : null}
          <div className="ha-f">
            {any ? <div className="ha-fl" role="group" aria-label={D.lang[lang]}>{TONGUES.map(([k, t]) => <button type="button" key={k} aria-pressed={tongue === k} onClick={() => setTongue(k)}>{t}</button>)}</div> : null}
            {fields.filter((x) => tongue === "ru" || !any || x.tr).map((x) => <One key={x.tr ? x.k + tongue : x.k} x={x} d={d} tongue={tongue} lang={lang} bad={bad === x.k} set={(v) => set({ [x.k]: x.tr ? { ...(d[x.k] as Words), [tongue]: v as string } : v })} />)}
            {tongue === "ru" || !any ? extra?.(d, set) : null}
            {spot && spot.total > 1 ? (
              <div className="ps"><span>{D.place[lang]}</span><div className="pn">
                <button type="button" aria-label={D.before[lang]} disabled={at < 1} onClick={() => setAt(at - 1)}><Icon n="mns" /></button>
                <b aria-live="polite">{at + 1} {OF[lang]} {spot.total}</b>
                <button type="button" aria-label={D.after[lang]} disabled={at > spot.total - 2} onClick={() => setAt(at + 1)}><Icon n="plus" /></button>
              </div></div>
            ) : null}
            {shown ? <label className="ps"><span>{D.show[lang]}</span><input type="checkbox" role="switch" checked={!!d.on} onChange={(e) => set({ on: e.target.checked })} /></label> : null}
          </div>
        </div>
        {err ? <p className="er" role="alert">{err}</p> : ask === "del" ? <p className="er" role="alert">{D.sure[lang]}</p> : null}
        <footer>
          {ask === "leave" ? <button type="button" className="hc-ln" onClick={close}>{D.drop[lang]}</button>
            : ask === "del" ? <button type="button" className="hc-ln" autoFocus onClick={() => setAsk("")}>{D.back[lang]}</button>
            : held ? <span className="mh">{held}</span>
            : remove && !isNew ? <button type="button" className="hc-ln" disabled={busy} onClick={() => setAsk("del")}>{D.del[lang]}</button> : <i />}
          {ask === "del" ? <button type="button" className="hc-no" disabled={busy} onClick={() => void drop()}>{D.del[lang]}</button> : <button className="hh-btn" disabled={busy} aria-busy={busy}>{D.save[lang]}</button>}
        </footer>
      </form>
    </dialog>
  );
}

const clock = (m: unknown) => (typeof m === "number" ? `${String(Math.floor(m / 60) % 24).padStart(2, "0")}:${String(m % 60).padStart(2, "0")}` : "");

function One({ x, d, tongue, lang, bad, set }: { x: Field; d: Rec; tongue: Lang; lang: Lang; bad: boolean; set: (v: unknown) => void }) {
  const label = x.label[lang], raw = x.tr ? (d[x.k] as Words)?.[tongue] ?? "" : d[x.k], inv = bad || undefined;
  if (x.type === "one" || x.type === "many") {
    const on = (id: string) => (x.type === "many" ? ((raw as string[]) ?? []).includes(id) : raw === id);
    const press = (id: string) => set(x.type === "many" ? (on(id) ? (raw as string[]).filter((v) => v !== id) : [...((raw as string[]) ?? []), id]) : on(id) && !x.must ? null : id);
    if (!x.options?.length) return null;
    return <div className={bad ? "mo bad" : "mo"} role="group" aria-label={label}><span>{label}</span><div className="pc">{x.options.map((o, i) => <button type="button" key={o.id} aria-pressed={on(o.id)} aria-invalid={bad && !i ? true : undefined} onClick={() => press(o.id)}>{o.name}</button>)}</div></div>;
  }
  if (x.type === "per") {
    const all = (raw as Record<string, unknown>) ?? {}, put = (id: string, v: unknown) => { const n = { ...all }; if (v === "" || v == null) delete n[id]; else n[id] = v; set(n); };
    const items = ((d[x.of!] as string[]) ?? []).map((id) => x.options?.find((o) => o.id === id) ?? { id, name: id });
    if (!items.length) return null;
    return (
      <div className="mo" role="group" aria-label={label}><span>{label}</span>{items.map((o) => (
        <label className="pr" key={o.id}><span>{o.name}</span>{x.levels
          ? <select value={String(all[o.id] ?? "")} onChange={(e) => put(o.id, e.target.value)}><option value="" />{x.levels.map((v) => <option key={v}>{v}</option>)}</select>
          : <input inputMode="numeric" value={all[o.id] ? group(String(all[o.id])) : ""} onChange={(e) => put(o.id, Number(e.target.value.replace(/\D/g, "")) || "")} />}</label>
      ))}</div>
    );
  }
  if (x.type === "switch") return <label className="ps"><span>{label}</span><input type="checkbox" role="switch" checked={!!raw} onChange={(e) => set(e.target.checked)} /></label>;
  if (x.type === "area" || x.type === "lines") return <label>{label}<textarea rows={x.type === "lines" ? 3 : 4} maxLength={x.max} aria-invalid={inv} value={(raw as string) ?? ""} onChange={(e) => set(e.target.value)} /></label>;
  if (x.type === "time") return <label>{label}<input type="time" value={clock(raw)} onChange={(e) => { const [h, m] = e.target.value.split(":").map(Number); set(e.target.value ? h! * 60 + m! : null); }} /></label>;
  const big = x.type === "num" && !/[.,-]/.test(String(raw ?? ""));
  return <label>{label}<input type={x.type === "num" || !x.type ? "text" : x.type} inputMode={x.type === "num" ? "decimal" : undefined} maxLength={x.max} autoComplete="off" aria-invalid={inv} value={big ? group(String(raw ?? "")) : ((raw as string) ?? "")} onChange={(e) => set(big ? e.target.value.replace(/\s/g, "") : e.target.value)} /></label>;
}
const group = (s: string) => (/^\d+$/.test(s) ? s.replace(/\B(?=(\d{3})+$)/g, "\u00a0") : s);
