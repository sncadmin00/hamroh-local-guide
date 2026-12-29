import { useEffect, useRef, type ReactNode } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";
import { first, Icon, Obj, Pic, useWords } from "./base";
import { CabLink } from "./cab";
import { useCabWords } from "./cab-words";
import type { Room } from "./Cabinet";
import { MsgForm } from "./MsgForm";

export function HelpPage({ data: { mine } }: Room) {
  const { lang, w } = useWords();
  const { c } = useCabWords();
  // The team can change the numbers in the admin; these three are the country's own.
  const own = useQuery({
    queryKey: ["emergency-numbers"], staleTime: 3600000,
    queryFn: async () => (await supabase.from("emergency_contacts").select("phone,label,label_ru,label_uz,label_en").eq("category", "emergency").is("city_id", null).in("kind", ["emergency", "ambulance", "tourist_police", "police"]).order("sort_order").limit(4)).data ?? [],
  });
  const more = (own.data ?? []).map((x) => ({ phone: x.phone, text: x[`label_${lang}`] || x.label })).filter((x) => !["112", "103", "1173"].includes(x.phone.replace(/\D/g, "")));
  const numbers = [{ phone: "112", text: c("n112") }, { phone: "103", text: c("n103") }, { phone: "1173", text: c("n1173") }, ...more];
  const b = mine.next.find((x) => x.status === "confirmed") ?? mine.next[0];
  return (
    <div className="scr"><div className="in c2">
      <h2>{w("help")}</h2>
      <div className="cL"><div className="uT">{numbers.map((x) => <a key={x.phone} href={`tel:${x.phone.replace(/[^\d+]/g, "")}`}><span><b>{x.phone}</b><small>{x.text}</small></span><i><Icon n="tel" /></i></a>)}</div></div>
      <div className="cR">
        <CabLink className="uR" to={{ page: "sup" }}><i className="o_"><Obj n="pismo" /></i><span><b>{c("writeUs")}</b></span><Icon n="go" /></CabLink>
        {b?.tour?.meeting_point ? <CabLink className="uR" to={{ page: "trip", b: b.id, w: "map" }}><i className="o_"><Obj n="metka" /></i><span><b>{w("meeting")}</b><small>{b.tour.meeting_point}</small></span><Icon n="go" /></CabLink> : null}
        {b ? <CabLink className="uR" to={{ page: "trip", b: b.id }}><i><Pic src={b.guide.photo_url} name={b.guide.name} /></i><span><b>{first(b.guide.name)}</b><small>{c("guideChat")}</small></span><Icon n="go" /></CabLink>
          : <CabLink className="uR" to={{ page: "use" }}><i className="o_"><Obj n="sunduk" /></i><span><b>{w("useful")}</b></span><Icon n="go" /></CabLink>}
      </div>
    </div></div>
  );
}

export function SupportPage({ uid, help, topics }: { uid: string; topics?: string[]; /** The link to the numbers, when it leads elsewhere. */ help?: ReactNode }) {
  const { w } = useWords();
  const { c } = useCabWords();
  const client = useQueryClient(), key = ["support", uid];
  const field = useRef<HTMLInputElement>(null), end = useRef<HTMLDivElement>(null);
  const q = useQuery({
    queryKey: key, refetchInterval: 15_000,
    queryFn: async () => {
      const { data, error } = await supabase.from("support_messages").select("id,from_team,body,read_at,created_at").eq("user_id", uid).order("created_at");
      if (error) throw error;
      if (data.some((m) => m.from_team && !m.read_at)) void supabase.from("support_messages").update({ read_at: new Date().toISOString() }).eq("user_id", uid).eq("from_team", true).is("read_at", null).then(() => {});
      return data;
    },
  });
  const n = q.data?.length ?? 0;
  useEffect(() => { if (n) end.current?.scrollIntoView({ block: "end" }); }, [n]);
  const send = async (body: string) => {
    const { error } = await supabase.from("support_messages").insert({ user_id: uid, body });
    if (error) throw error;
    await client.invalidateQueries({ queryKey: key });
  };
  const topic = (t: string) => { const el = field.current; if (el) { el.value = `${t}: `; el.focus(); } };
  return (
    <>
      <div className="scr hm-chat"><div className="in c1">
        <small className="kk">{c("support")}</small>
        <h2>{c("hamrohChat")}</h2>
        <div className="ms" role="log" aria-busy={q.isPending}>
          <p>{c("hello")}</p>
          {q.isError ? <small className="nt" role="alert">{w("loadError")}</small> : q.data?.map((m) => <p key={m.id} className={m.from_team ? undefined : "me"}>{m.body}</p>)}
        </div>
        {q.data && !n ? <div className="chips" role="group" aria-label={c("topic")}>{(topics ?? (["topic1", "topic2", "topic3", "topic4"] as const).map((k) => c(k))).map((k) => <button key={k} type="button" onClick={() => topic(k)}>{k}</button>)}</div> : null}
        {help ?? <CabLink className="bt s" to={{ page: "help" }} replace><Icon n="tel" />{c("numbers")}</CabLink>}
        <div ref={end} />
      </div></div>
      <MsgForm send={send} box={field} />
    </>
  );
}
