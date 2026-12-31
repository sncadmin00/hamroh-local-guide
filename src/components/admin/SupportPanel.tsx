import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { useI18n } from "@/lib/i18n";
import { listAppUsers } from "@/lib/admin-users.functions";
import { Photo, type L } from "@/components/home/shared";
import type { AdminBooking } from "./BookingsDesk";
import { A, errorText, stamp, Tabs } from "./admin-parts";

const T = {
  open: { ru: "Открытые", uz: "Oçiqlar", en: "Open" }, done: { ru: "Закрытые", uz: "Yopilganlar", en: "Closed" },
  none: { ru: "Вопросов нет", uz: "Savollar yöq", en: "No questions" },
  answer: { ru: "Ответ", uz: "Javob", en: "Answer" }, send: { ru: "Отправить", uz: "Yuboriş", en: "Send" },
  nobody: { ru: "Без имени", uz: "Ismsiz", en: "No name" }, guide: { ru: "Гид", uz: "Gid", en: "Guide" }, tourist: { ru: "Турист", uz: "Sayyoh", en: "Traveller" }, wants: { ru: "Подал заявку гида", uz: "Gid bölişga ariza bergan", en: "Applied to be a guide" },
  booking: { ru: "Бронь", uz: "Bron", en: "Booking" }, close: { ru: "Закрыть вопрос", uz: "Savolni yopiş", en: "Close question" }, again: { ru: "Открыть снова", uz: "Qayta oçiş", en: "Reopen" },
} satisfies Record<string, L>;
export const SUPPORT_KEY = ["admin", "support"];
type Line = { id: string; user_id: string; from_team: boolean; body: string; read_at: string | null; created_at: string };

export function useSupport(enabled: boolean) {
  return useQuery({
    queryKey: SUPPORT_KEY, enabled, refetchInterval: 30_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("support_messages").select("id,user_id,from_team,body,read_at,created_at").order("created_at", { ascending: false }).limit(1000);
      if (error) throw error;
      const ids = [...new Set(data.map((m) => m.user_id))];
      const [people, guides, closed, wants] = ids.length ? await Promise.all([
        supabase.from("profiles").select("id,full_name").in("id", ids), supabase.from("guides").select("user_id,name,photo_url").in("user_id", ids), supabase.from("support_threads").select("user_id,closed_at").in("user_id", ids), supabase.from("guide_applications").select("user_id,full_name").in("user_id", ids),
      ]) : [];
      if (closed?.error) throw closed.error;
      const lines = [...data].reverse() as Line[];
      return ids.map((id) => {
        const own = lines.filter((m) => m.user_id === id), g = guides?.data?.find((x) => x.user_id === id), want = wants?.data?.find((x) => x.user_id === id), at = closed?.data?.find((x) => x.user_id === id)?.closed_at, last = own.filter((m) => !m.from_team).at(-1)?.created_at ?? own[0]!.created_at;
        return { id, name: people?.data?.find((p) => p.id === id)?.full_name || g?.name || want?.full_name || "", photo: g?.photo_url ?? null, guide: !!g, wants: !g && !!want, lines: own, fresh: own.filter((m) => !m.from_team && !m.read_at).length, closed: !!at && Date.parse(at) >= Date.parse(last) };
      });
    },
  });
}

/** A person who has not written yet: the team opens the chat first. */
async function newcomer(id: string) {
  const [p, g, w] = await Promise.all([
    supabase.from("profiles").select("full_name").eq("id", id).maybeSingle(), supabase.from("guides").select("name,photo_url").eq("user_id", id).maybeSingle(),
    supabase.from("guide_applications").select("full_name").eq("user_id", id).order("created_at", { ascending: false }).limit(1),
  ]);
  const want = w.data?.[0]?.full_name;
  return { id, name: want || g.data?.name || p.data?.full_name || "", photo: g.data?.photo_url ?? null, guide: !!g.data, wants: !g.data && !!want, lines: [] as Line[], fresh: 0, closed: false };
}

/** Everybody who wrote to Hamroh on the left, the chat on the right. On a phone the chat takes the whole screen. */
export function SupportPanel({ start = "", bookings, toBooking }: { start?: string; bookings: AdminBooking[]; toBooking: (id: string) => void }) {
  const { lang } = useI18n();
  const client = useQueryClient();
  const q = useSupport(true), usersFn = useServerFn(listAppUsers);
  const users = useQuery({ queryKey: ["admin", "users"], queryFn: () => usersFn() });
  const [done, setDone] = useState(false), [open, setOpen] = useState(start), [text, setText] = useState(""), [busy, setBusy] = useState(false);
  const log = useRef<HTMLDivElement>(null), list = useRef<HTMLDivElement>(null);
  const first = useQuery({ queryKey: ["admin", "newcomer", start], enabled: !!start && !!q.data && !q.data.some((x) => x.id === start), queryFn: () => newcomer(start) });
  const all = q.data && first.data && !q.data.some((x) => x.id === start) ? [first.data, ...q.data] : q.data;
  // The profile can be empty while the account has a name.
  const people = all?.map((x) => { const u = x.name ? null : users.data?.users.find((y) => y.id === x.id); return u ? { ...x, name: u.name || u.email || "" } : x; });
  const t = people?.find((x) => x.id === open), fresh = t?.fresh ?? 0, size = t?.lines.length ?? 0;
  useEffect(() => {
    if (!open || !fresh) return;
    void supabase.from("support_messages").update({ read_at: new Date().toISOString() }).eq("user_id", open).eq("from_team", false).is("read_at", null).then(() => client.invalidateQueries({ queryKey: SUPPORT_KEY }));
  }, [open, fresh, client]);
  useEffect(() => { if (log.current) log.current.scrollTop = log.current.scrollHeight; }, [open, size]);
  const leave = () => { const id = open; setOpen(""); requestAnimationFrame(() => list.current?.querySelector<HTMLElement>(`[data-id="${id}"]`)?.focus()); };
  if (!people) return q.isError ? <p role="alert">{A.failed[lang]}</p> : <p aria-busy="true" />;

  const send = async (e?: FormEvent) => {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    const { error } = await supabase.from("support_messages").insert({ user_id: open, body: text.trim(), from_team: true });
    setBusy(false);
    if (error) { toast.error(errorText(error, lang)); return; }
    setText("");
    await client.invalidateQueries({ queryKey: SUPPORT_KEY });
  };
  const finish = async () => {
    if (!t || busy) return;
    setBusy(true);
    // Never earlier than the person's last message, whatever the clock of this computer says.
    const last = Math.max(Date.now(), ...t.lines.map((m) => Date.parse(m.created_at) + 1));
    const { error } = await supabase.from("support_threads").upsert({ user_id: t.id, closed_at: t.closed ? null : new Date(last).toISOString() });
    setBusy(false);
    if (error) { toast.error(errorText(error, lang)); return; }
    setOpen("");
    await client.invalidateQueries({ queryKey: SUPPORT_KEY });
  };
  const mail = users.data?.users.find((u) => u.id === open)?.email;
  const theirs = t ? bookings.filter((b) => b.user_id === t.id) : [], now = new Date().toISOString().slice(0, 10);
  const booking = [...theirs].sort((a, b) => a.date.localeCompare(b.date)).find((b) => b.date >= now && (b.status === "confirmed" || b.status === "pending")) ?? theirs[0];
  const some = people.filter((x) => x.closed === done);
  return (
    <div className={t ? "ha-sc on" : "ha-sc"} onKeyDown={(e: KeyboardEvent) => { if (e.key === "Escape" && t) leave(); }}>
      <div className="sl" ref={list}>
        <Tabs items={[["open", T.open[lang]], ["done", T.done[lang]]] as const} value={done ? "done" : "open"} pick={(k) => { setDone(k === "done"); setOpen(""); setText(""); }} />
        {some.map((x) => (
          <button type="button" key={x.id} data-id={x.id} className={x.id === open ? "st_ on" : "st_"} aria-pressed={x.id === open} onClick={() => { setOpen(x.id); setText(""); }}>
            <Photo src={x.photo} name={x.name || "•"} /><span><b>{x.name || T.nobody[lang]}</b><span>{x.lines.at(-1)?.body}</span></span>{x.fresh ? <em>{x.fresh}</em> : null}
          </button>
        ))}
        {some.length ? null : <p className="ha-hint">{T.none[lang]}</p>}
      </div>
      {t ? (
        <section className="sd" aria-label={t.name || T.nobody[lang]}>
          <header>
            <button type="button" className="px sbk" aria-label={A.back[lang]} onClick={leave}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" /></svg></button>
            <Photo src={t.photo} name={t.name || "•"} />
            <div><b>{t.name || T.nobody[lang]}</b><span>{(t.guide ? T.guide : t.wants ? T.wants : T.tourist)[lang]}{mail ? <>, <a href={`mailto:${mail}`}>{mail}</a></> : null}</span></div>
            <div className="sa">
              {booking ? <button type="button" className="hc-ln" onClick={() => toBooking(booking.id)}>{T.booking[lang]}</button> : null}
              {t.lines.length ? <button type="button" className="hc-ln" disabled={busy} onClick={() => void finish()}>{(t.closed ? T.again : T.close)[lang]}</button> : null}
            </div>
          </header>
          <div className="sup-log" ref={log} role="log" tabIndex={0} aria-label={t.name || T.nobody[lang]}>{t.lines.map((m) => <p key={m.id} className={m.from_team ? "me" : undefined}>{m.body}<small>{stamp(m.created_at, lang)}</small></p>)}</div>
          <form onSubmit={(e) => void send(e)}>
            <textarea rows={1} maxLength={4000} value={text} aria-label={T.answer[lang]} placeholder={T.answer[lang]} onChange={(e) => setText(e.target.value)} onKeyDown={(e) => { if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); void send(); } }} />
            <button className="hh-btn" disabled={busy} aria-label={T.send[lang]}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M6 11l6-6 6 6" /></svg></button>
          </form>
        </section>
      ) : null}
    </div>
  );
}
