import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useNavigate } from "@tanstack/react-router";
import { supabase } from "@/integrations/supabase/client";
import { Icon, Obj, Pic, useWords } from "./base";
import { titleWord, type Bell } from "./Bells";
import { useCabWords } from "./cab-words";
import { coming, loadGuide } from "./guide-data";
import { coverOf, GoLink, nameOf, useDesk, whenOf, type Any, type At } from "./GuideParts";
import { SupportPage } from "./Help";

export function GuideHelp() {
  const { g, lang } = useDesk();
  const { w } = useWords();
  const { c } = useCabWords();
  const own = useQuery({
    queryKey: ["emergency-numbers"], staleTime: 3600000,
    queryFn: async () => (await supabase.from("emergency_contacts").select("phone,label,label_ru,label_uz,label_en").eq("category", "emergency").is("city_id", null).in("kind", ["emergency", "ambulance", "tourist_police", "police"]).order("sort_order").limit(4)).data ?? [],
  });
  const more = (own.data ?? []).map((x) => ({ phone: x.phone, text: x[`label_${lang}`] || x.label })).filter((x) => !["112", "103", "1173"].includes(x.phone.replace(/\D/g, "")));
  const numbers = [{ phone: "112", text: c("n112") }, { phone: "103", text: c("n103") }, { phone: "1173", text: c("n1173") }, ...more];
  const b: Any = coming(g)[0];
  return (
    <div className="scr"><div className="in c2">
      <h2>{w("help")}</h2>
      <div className="cL"><div className="uT">{numbers.map((x) => <a key={x.phone} href={`tel:${x.phone.replace(/[^\d+]/g, "")}`}><span><b>{x.phone}</b><small>{x.text}</small></span><i><Icon n="tel" /></i></a>)}</div></div>
      <div className="cR">
        <GoLink className="uR" to={{ view: "support" }}><i className="o_"><Obj n="pismo" /></i><span><b>{c("writeUs")}</b></span><Icon n="go" /></GoLink>
        {b ? <GoLink className="uR" to={{ view: "bookings", id: b.id }}><i className="o_"><Obj n="klyuch" /></i><span><b>{nameOf(b, lang)}</b><small>{whenOf(b, lang)}</small></span><Icon n="go" /></GoLink> : null}
      </div>
    </div></div>
  );
}

export function GuideSupport() {
  const { uid, say } = useDesk();
  const { c } = useCabWords();
  return <SupportPage uid={uid} topics={[say("sBook"), say("sPay"), say("docs"), say("sTour"), c("topic4")]} help={<GoLink className="bt s" to={{ view: "help" }} replace><Icon n="tel" />{c("numbers")}</GoLink>} />;
}

export function GuideBells({ go }: { go: (to: At) => void }) {
  const { g, uid, lang, say, cities } = useDesk();
  const { w } = useWords();
  const { c } = useCabWords();
  const navigate = useNavigate(), client = useQueryClient(), key = ["my-notifications", uid];
  const q = useQuery({ queryKey: key, refetchInterval: 30_000, queryFn: async () => { const { data, error } = await supabase.from("notifications").select("id,title,body,link,type,entity_id,entity_type,read,created_at").eq("user_id", uid).order("created_at", { ascending: false }).limit(60); if (error) throw error; return (data ?? []) as Bell[]; } });
  const mark = async (ids?: string[]) => {
    client.setQueryData<Bell[]>(key, (old) => old?.map((x) => (!ids || ids.includes(x.id) ? { ...x, read: true } : x)));
    let r = supabase.from("notifications").update({ read: true, read_at: new Date().toISOString() }).eq("user_id", uid).eq("read", false);
    if (ids) r = r.in("id", ids);
    await r;
    void loadGuide();
  };
  const follow = (n: Bell, b: Any) => {
    if (!n.read) void mark([n.id]);
    if (n.type === "support_reply") go({ view: "support" });
    else if (b) go({ view: "bookings", id: b.id });
    else if (n.link && /^\/(?!\/)/.test(n.link)) void navigate({ href: n.link } as never);
  };
  return (
    <div className="scr"><div className="in c1">
      <h2>{w("notifications")}</h2>
      {q.isError ? <p className="nt" role="alert">{w("loadError")}</p> : q.data && !q.data.length ? <div className="tr0"><Obj n="kolokol" /><p>{c("noBells")}</p></div> : null}
      {(q.data ?? []).map((n) => {
        const b: Any = g.bookings.find((x) => x.id === n.entity_id), word = titleWord(n);
        // The guide receives requests, while the shared word says «sent».
        const title = b && word === "sent" ? say("newReq") : word && word !== "nBooking" && (b || lang !== "ru") ? c(word) : n.title;
        return (
          <button type="button" className={`row hm-bell ${n.read ? "" : "un_"}`} key={n.id} onClick={() => follow(n, b)}>
            {b ? <Pic src={coverOf(b.tours, cities)} name={nameOf(b, lang)} /> : <i><Obj n={n.type === "support_reply" ? "pismo" : "kolokol"} /></i>}
            <span><b>{title}</b><small>{b ? `${nameOf(b, lang)}, ${whenOf(b, lang)}` : n.body}</small></span>
            {n.read ? null : <em className="hm-new" role="img" aria-label={w("isNew")} />}
          </button>
        );
      })}
      {q.data?.some((n) => !n.read) ? <button type="button" className="nB" onClick={() => void mark()}>{c("readAll")}</button> : null}
    </div></div>
  );
}
