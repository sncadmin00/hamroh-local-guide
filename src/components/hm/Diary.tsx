import { useState, type FormEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { send as share, site } from "@/components/home/share";
import { supabase } from "@/integrations/supabase/client";
import { cityName, count, Icon, list as join, Obj, todayIso, useWords } from "./base";
import { useCabWords } from "./cab-words";
import type { Room } from "./Cabinet";
import { userName } from "./Header";
import { useStore } from "./store";

const BUCKET = "traveler-media", MOST = 6;
/** The same shape the app writes, so a diary started on the phone goes on here. */
type Note = { day?: number; date?: string; notes?: string; photos?: string[] };
type Diary = { id: string; title: string; city: string | null; start_date: string | null; is_public: boolean; updated_at: string; days: Note[] };

/** 1600 px is enough for a screen and keeps the upload short on hotel Wi-Fi. */
async function shrink(file: File): Promise<Blob> {
  const img = await createImageBitmap(file), k = Math.min(1, 1600 / Math.max(img.width, img.height));
  const el = document.createElement("canvas");
  el.width = Math.round(img.width * k); el.height = Math.round(img.height * k);
  el.getContext("2d")!.drawImage(img, 0, 0, el.width, el.height);
  img.close();
  return new Promise((ok, no) => el.toBlob((b) => (b ? ok(b) : no(new Error("photo"))), "image/jpeg", 0.85));
}

export function useDiaries(uid: string) {
  return useQuery({
    queryKey: ["my-diaries", uid], enabled: !!uid,
    queryFn: async () => {
      const { data, error } = await supabase.from("travel_diaries").select("id,title,city,start_date,is_public,updated_at,days").eq("user_id", uid).order("created_at", { ascending: false });
      if (error) throw error;
      return (data ?? []).map((d) => ({ ...d, days: Array.isArray(d.days) ? (d.days as Note[]) : [] })) as Diary[];
    },
  });
}

export function DiaryPage({ uid, cab, data: { catalog, user }, go }: Room) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const { plan } = useStore();
  const client = useQueryClient();
  const q = useDiaries(uid);
  const [at, setAt] = useState(""), [text, setText] = useState(""), [files, setFiles] = useState<{ file: File; url: string }[]>([]), [busy, setBusy] = useState(false);
  const d = q.data?.find((x) => x.id === at) ?? q.data?.[0];
  const notes = (d?.days ?? []).map((n, i) => ({ n, i, photos: (n.photos ?? []).filter((p) => typeof p === "string" && p) })).filter((x) => x.n.notes?.trim() || x.photos.length);
  const paths = notes.flatMap((x) => x.photos).filter((p) => !/^https?:/.test(p));
  const urls = useQuery({
    queryKey: ["diary-photos", paths.join()], enabled: paths.length > 0, staleTime: 30 * 60_000,
    queryFn: async () => new Map(((await supabase.storage.from(BUCKET).createSignedUrls(paths, 3600)).data ?? []).flatMap((x) => (x.path && x.signedUrl ? [[x.path, x.signedUrl] as const] : []))),
  });
  const src = (p: string) => (/^https?:/.test(p) ? p : urls.data?.get(p));
  const cities = catalog.cities.filter((x) => x.id in plan).map((x) => cityName(x.slug, x.name, lang));
  // The name given to a diary without a plan is only a word, so it follows the language of the page.
  const named = (x: Diary) => (["Узбекистан", "Özbekiston", "Oʻzbekiston", "Uzbekistan"].includes(x.title) ? c("uz") : x.title || x.city || c("uz"));
  const where = d?.days.length ? named(d) : cities.length ? join(cities, lang) : c("uz");
  const pictures = notes.reduce((n, x) => n + x.photos.length, 0);
  const total = notes.length ? [count(notes.length, "note", lang), pictures ? count(pictures, "picture", lang) : ""].filter(Boolean).join(", ") : "";
  const refresh = () => client.invalidateQueries({ queryKey: ["my-diaries", uid] });

  /** Reads the days again just before writing, so a note added on the phone a minute ago is not lost. */
  const change = async (id: string, f: (days: Note[]) => Note[]) => {
    for (let i = 0; i < 3; i++) {
      const now = await supabase.from("travel_diaries").select("days,updated_at").eq("id", id).single();
      if (now.error) throw now.error;
      const r = await supabase.from("travel_diaries").update({ days: f(Array.isArray(now.data.days) ? (now.data.days as Note[]) : []) as never }).eq("id", id).eq("updated_at", now.data.updated_at).select("id");
      if (r.error) throw r.error;
      if (r.data.length) return refresh();
    }
    throw new Error("changed");
  };
  const add = async (e: FormEvent) => {
    e.preventDefault();
    const body = text.trim();
    if (busy || (!body && !files.length)) return;
    setBusy(true);
    const photos: string[] = [];
    try {
      for (const { file } of files) {
        const path = `${uid}/diary/${crypto.randomUUID()}.jpg`;
        const { error } = await supabase.storage.from(BUCKET).upload(path, await shrink(file), { contentType: "image/jpeg" });
        if (error) throw new Error("photo");
        photos.push(path);
      }
      const date = todayIso(), note: Note = { date, notes: body, photos };
      if (d) await change(d.id, (days) => [...days, { day: d.start_date ? Math.max(1, Math.round((Date.parse(date) - Date.parse(d.start_date)) / 86400000) + 1) : days.length + 1, ...note }]);
      else {
        const { error } = await supabase.from("travel_diaries").insert({ user_id: uid, title: where, city: cities[0] ?? null, start_date: date, days: [{ day: 1, ...note }] as never });
        if (error) throw error;
        await refresh();
      }
      files.forEach((x) => URL.revokeObjectURL(x.url));
      setText(""); setFiles([]);
    } catch (err) {
      if (photos.length) void supabase.storage.from(BUCKET).remove(photos);
      toast.error(c((err as Error).message === "photo" ? "photoBig" : "failed"));
    } finally { setBusy(false); }
  };
  const remove = async (i: number, note: Note) => {
    if (!d) return;
    const same = JSON.stringify(note);
    try {
      await change(d.id, (days) => { const n = JSON.stringify(days[i]) === same ? i : days.findIndex((x) => JSON.stringify(x) === same); return n < 0 ? days : days.filter((_, k) => k !== n); });
      let kept = false;
      const wipe = () => { if (!kept && note.photos?.length) void supabase.storage.from(BUCKET).remove(note.photos.filter((p) => !/^https?:/.test(p))); };
      toast(c("noteGone"), { action: { label: c("undo"), onClick: () => { kept = true; void change(d.id, (days) => [...days.slice(0, i), note, ...days.slice(i)]).catch(() => toast.error(c("failed"))); } }, onAutoClose: wipe, onDismiss: wipe });
    } catch { toast.error(c("failed")); }
  };
  const pick = (fs: File[]) => setFiles((old) => [...old, ...fs.filter((x) => x.type.startsWith("image/")).map((file) => ({ file, url: URL.createObjectURL(file) }))].slice(0, MOST));

  if (cab.w === "share" && d) {
    const name = user ? userName(user) : "", cover = notes.flatMap((x) => x.photos).map(src).find(Boolean);
    const open = async (on: boolean) => { const { error } = await supabase.from("travel_diaries").update({ is_public: on }).eq("id", d.id); if (error) throw error; await refresh(); };
    const text_ = name ? `${c("inUz", name)}: ${c("tripDiary").toLowerCase()}` : c("tripDiary");
    return (
      <div className="scr"><div className="in c2">
        <h2>{c("friends")}</h2>
        <div className="cL">
          <p className="nt">{c("friendsNote")}</p>
          <button type="button" className="bt" onClick={() => void (async () => { try { if (!d.is_public) await open(true); await share(lang, { text: text_, url: `${site()}/diary/${d.id}` }); } catch { toast.error(c("failed")); } })()}><Icon n="shr" />{c("sendLink")}</button>
          {d.is_public ? <button type="button" className="trl r" onClick={() => void open(false).then(() => toast(c("linkOff")), () => toast.error(c("failed")))}>{c("closeLink")}</button> : null}
        </div>
        <div className="cR">
          <small className="pv_n">{c("willSee")}</small>
          <div className="pv_">
            <div className={`pv_h ${cover ? "" : "no_"}`}>{cover ? <img src={cover} alt="" /> : null}<img className="pv_l" src="/hm/logo-t.svg" alt="" /><div><small>{c("tripDiary")}</small><h3>{name ? c("inUz", name) : c("uz")}</h3><p>{total}</p></div></div>
            <div className="pv_b">{notes.map(({ n, i, photos }) => <div className="pv_e" key={i}>{photos.map(src).filter(Boolean).map((u) => <img key={u} src={u} alt="" />)}{n.notes?.trim() ? <p>{n.notes.trim()}</p> : null}</div>)}</div>
            <div className="pv_f"><img src="/hm/logo-t.svg" alt="" /><span>{c("findGuide")}</span></div>
          </div>
        </div>
      </div></div>
    );
  }
  return (
    <div className="scr"><div className="in c2">
      <h2>{w("diary")}</h2>
      <div className="cL">
        <div className="uH"><Obj n="dnevnik" /><span><b>{where}</b><small>{total}</small></span></div>
        {(q.data?.length ?? 0) > 1 ? <div className="chips" role="group" aria-label={w("diary")}>{q.data!.map((x) => <button key={x.id} type="button" aria-pressed={x === d} onClick={() => setAt(x.id)}>{named(x)}</button>)}</div> : null}
        <form className="fm uF" onSubmit={add}>
          <textarea rows={3} maxLength={4000} value={text} onChange={(e) => setText(e.target.value)} placeholder={c("note")} aria-label={c("note")} />
          {files.length ? <div className="thb">{files.map((x) => <span key={x.url}><img src={x.url} alt="" /><button type="button" aria-label={c("dropPhoto")} onClick={() => { URL.revokeObjectURL(x.url); setFiles(files.filter((y) => y !== x)); }}><Icon n="x" /></button></span>)}</div> : null}
          <div className="uA"><label><Icon n="img" /><input className="vh" type="file" accept="image/*" multiple aria-label={c("addPhoto")} onChange={(e) => { pick([...(e.target.files ?? [])]); e.target.value = ""; }} /></label><button className="bt" disabled={busy || q.isPending}>{c("writeIt")}</button></div>
        </form>
        {notes.length ? <button type="button" className="nB" onClick={() => go({ page: "diary", w: "share" })}><Icon n="shr" />{c("shareDiary")}</button> : null}
      </div>
      <div className="cR">
        {q.isError ? <p className="nt" role="alert">{w("loadError")}</p> : null}
        {[...notes].reverse().map(({ n, i, photos }) => (
          <article className="uD" key={i}>
            {photos.length ? <div className={photos.length === 2 ? "uP two" : "uP"}>{photos.slice(0, 3).map((p) => <img key={p} src={src(p)} alt={c("diaryPhoto")} />)}</div> : null}
            <div><p>{n.notes?.trim()}</p><button type="button" aria-label={c("dropNote")} onClick={() => void remove(i, n)}><Icon n="x" /></button></div>
          </article>
        ))}
      </div>
    </div></div>
  );
}
