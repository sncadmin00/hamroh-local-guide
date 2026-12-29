import { useNavigate } from "@tanstack/react-router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { Obj, Pic, useWords } from "./base";
import { nameOf, whenOf } from "./Bookings";
import { useCabWords, type CabWord } from "./cab-words";
import type { Room } from "./Cabinet";

export type Bell = { id: string; title: string; body: string | null; link: string | null; type: string | null; entity_id: string | null; entity_type: string | null; read: boolean; created_at: string };

/** Notices are stored in one language; the known ones are said in the visitor's own. */
export function titleWord(n: Bell): CabWord | null {
  const t = `${n.title} ${n.type ?? ""}`.toLowerCase();
  if (n.type === "support_reply") return "nSupport";
  if (n.type === "chat_message") return "nMessage";
  if (n.type === "booking_proposal" || /другое время|another time/.test(t)) return "nTime";
  if (n.type === "booking_reminder") return "soon";
  if (!n.type?.startsWith("booking")) return null;
  if (/отправлен|sent/.test(t)) return "sent";
  if (/подтверд|confirmed/.test(t)) return "confirmed";
  if (/не ответил|истек|истёк|expired/.test(t)) return "nExpired";
  if (/не смож|отклон|declin/.test(t)) return "nDeclined";
  if (/отмен|cancel/.test(t)) return "nCancelled";
  if (/заверш|пройден|completed/.test(t)) return "nDone";
  return "nBooking";
}

export function BellsPage({ uid, data: { mine }, go }: Room) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  const navigate = useNavigate();
  const client = useQueryClient(), key = ["my-notifications", uid];
  const q = useQuery({
    queryKey: key, refetchInterval: 30_000,
    queryFn: async () => { const { data, error } = await supabase.from("notifications").select("id,title,body,link,type,entity_id,entity_type,read,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(60); if (error) throw error; return (data ?? []) as Bell[]; },
  });
  const mark = async (ids?: string[]) => {
    client.setQueryData<Bell[]>(key, (old) => old?.map((x) => (!ids || ids.includes(x.id) ? { ...x, read: true } : x)));
    let r = supabase.from("notifications").update({ read: true, read_at: new Date().toISOString() }).eq("user_id", uid).eq("read", false);
    if (ids) r = r.in("id", ids);
    await r;
    void client.invalidateQueries({ queryKey: ["unread-notifications"] });
  };
  const follow = (n: Bell, trip: boolean) => {
    if (!n.read) void mark([n.id]);
    if (n.type === "support_reply") go({ page: "sup" });
    else if (trip) go({ page: "trip", b: n.entity_id! });
    else if (n.link && /^\/(?!\/)/.test(n.link)) void navigate({ href: n.link } as never);
  };
  return (
    <div className="scr"><div className="in c1">
      <h2>{w("notifications")}</h2>
      {q.isError ? <p className="nt" role="alert">{w("loadError")}</p> : q.data && !q.data.length ? <div className="tr0"><Obj n="kolokol" /><p>{c("noBells")}</p></div> : null}
      {(q.data ?? []).map((n) => {
        const b = mine.all.find((x) => x.id === n.entity_id), key_ = titleWord(n);
        return (
          <button type="button" className={`row hm-bell ${n.read ? "" : "un_"}`} key={n.id} onClick={() => follow(n, !!b)}>
            {b ? <Pic src={b.status === "confirmed" ? b.guide.photo_url : b.tour?.cover_url ?? b.guide.photo_url} name={b.guide.name} /> : <i><Obj n={n.type === "support_reply" ? "pismo" : "kolokol"} /></i>}
            <span><b>{key_ && (b || lang !== "ru") ? c(key_) : n.title}</b><small>{b ? `${nameOf(b, lang)}, ${whenOf(b, lang)}` : n.body}</small></span>
            {n.read ? null : <em className="hm-new" role="img" aria-label={w("isNew")} />}
          </button>
        );
      })}
      {q.data?.some((n) => !n.read) ? <button type="button" className="nB" onClick={() => void mark()}>{c("readAll")}</button> : null}
    </div></div>
  );
}
