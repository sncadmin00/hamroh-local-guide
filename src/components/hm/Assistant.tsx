import { useEffect, useMemo, useRef, type ReactNode } from "react";
import { useServerFn } from "@tanstack/react-start";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useChat } from "@ai-sdk/react";
import { DefaultChatTransport, type UIMessage } from "ai";
import { supabase } from "@/integrations/supabase/client";
import { createThread, deleteThread, getThreadMessages, listThreads } from "@/lib/ai-threads.functions";
import { Icon, languagesLong, Pic, smooth, useWords } from "./base";
import { CabLink } from "./cab";
import type { Room } from "./Cabinet";
import { placeHours, priceText, soft, type Open } from "./Cards";
import type { Catalog } from "./catalog";
import { MsgForm } from "./MsgForm";

/** As long as the server takes. */
const MAX = 300;
const KEY = "hm-ai";
/** The conversation started by a question: coming back from a tour, or a reload, opens it again and asks nothing twice. */
const kept = (q: string) => { try { const x = JSON.parse(sessionStorage.getItem(KEY) ?? "null") as { q: string; id: string } | null; return x?.q === q ? x.id : null; } catch { return null; } };
const keep = (q: string, id: string) => { try { sessionStorage.setItem(KEY, JSON.stringify({ q, id })); } catch { /* private mode */ } };

/** The assistant over the home page: `b` is an old conversation, `f` a question to begin with. */
export function AssistantPage({ cab, data: { catalog }, open, go }: Room) {
  if (cab.b || cab.f) return <Talk key={cab.b ?? cab.f} id={cab.b} ask={cab.f} catalog={catalog} open={open} />;
  return <Start ask={(q) => go({ page: "ai", f: q }, true)} />;
}

function Start({ ask }: { ask: (q: string) => void }) {
  const { w } = useWords();
  const client = useQueryClient(), list = useServerFn(listThreads), drop = useServerFn(deleteThread);
  const q = useQuery({ queryKey: ["ai-threads"], queryFn: () => list() });
  const old = (q.data ?? []).filter((t) => t.title !== "New search").slice(0, 5);
  const remove = async (id: string) => { await drop({ data: { threadId: id } }).catch(() => {}); await client.invalidateQueries({ queryKey: ["ai-threads"] }); };
  return (
    <>
      <div className="scr hm-chat"><div className="in c1 hm-ai">
        <h2>{w("assistant")}</h2>
        <div className="aiq">{(["ask1", "ask2", "ask3", "ask4"] as const).map((k) => <button key={k} type="button" onClick={() => ask(w(k))}>{w(k)}<Icon n="go" /></button>)}</div>
        {old.length ? <div className="aio">{old.map((t) => <div key={t.id}><CabLink to={{ page: "ai", b: t.id }}><Icon n="clk" /><span>{t.title}</span></CabLink><button type="button" aria-label={`${w("remove")}: ${t.title}`} onClick={() => void remove(t.id)}><Icon n="x" /></button></div>)}</div> : null}
      </div></div>
      <MsgForm max={MAX} hint={w("askHint")} send={async (body) => ask(body)} />
    </>
  );
}

function Talk({ id, ask, catalog, open }: { id?: string; ask?: string; catalog: Catalog; open: Open }) {
  const { w } = useWords();
  const load = useServerFn(getThreadMessages), create = useServerFn(createThread);
  const q = useQuery({
    queryKey: ["ai-talk", id ?? ask], staleTime: 0, gcTime: 0, retry: false, refetchOnWindowFocus: false, refetchOnReconnect: false,
    queryFn: async () => {
      const was = id ?? kept(ask!);
      if (was) { const messages = ((await load({ data: { threadId: was } })) as UIMessage[]).filter((m) => textOf(m).trim()); if (id || messages.length) return { id: was, messages }; }
      const { id: made } = await create();
      keep(ask!, made);
      return { id: made, messages: [] as UIMessage[] };
    },
  });
  if (q.data) return <Chat key={q.data.id} id={q.data.id} start={q.data.messages} ask={ask} catalog={catalog} open={open} />;
  return <div className="scr hm-chat"><div className="in c1 hm-ai"><h2>{w("assistant")}</h2>{q.isError ? <div className="aie"><p>{w("loadError")}</p><button type="button" className="nB" onClick={() => void q.refetch()}>{w("retry")}</button></div> : <div className="ms">{ask ? <p className="me">{ask}</p> : null}<Dots /></div>}</div></div>;
}

const Dots = () => { const { w } = useWords(); return <span className="aid" role="status" aria-label={w("thinking")}><i /><i /><i /></span>; };
const textOf = (m: UIMessage) => m.parts.map((p) => (p.type === "text" ? p.text : "")).join("");

function Chat({ id, start, ask, catalog, open }: { id: string; start: UIMessage[]; ask?: string; catalog: Catalog; open: Open }) {
  const { lang, w } = useWords();
  const tongue = useRef(lang);
  tongue.current = lang;
  const transport = useMemo(() => new DefaultChatTransport({
    api: "/api/chat",
    headers: async () => ({ Authorization: `Bearer ${(await supabase.auth.getSession()).data.session?.access_token ?? ""}` }),
    body: () => ({ threadId: id, lang: tongue.current }),
  }), [id]);
  const { messages, sendMessage, status, error, regenerate } = useChat({ id, messages: start, transport });
  const busy = status === "submitted" || status === "streaming";
  const asked = useRef(false), mine = useRef<HTMLParagraphElement>(null);
  useEffect(() => { if (asked.current || start.length || !ask) return; asked.current = true; void sendMessage({ text: ask.slice(0, MAX) }); }, [ask, start, sendMessage]);
  // The question stays on top and its answer is read from the beginning.
  const n = messages.length, first = n < 3;
  useEffect(() => { if (!first) mine.current?.scrollIntoView({ block: "start", behavior: smooth() }); }, [n, first]);
  const last = messages.reduce((at, m, i) => (m.role === "user" ? i : at), -1);
  const mute = !busy && !!n && (messages[n - 1]!.role === "user" || !textOf(messages[n - 1]!).trim());
  return (
    <>
      <div className="scr hm-chat"><div className="in c1 hm-ai">
        <h2>{w("assistant")}</h2>
        <div className="ms" role="log" aria-busy={busy}>
          {messages.map((m, i) => (m.role === "user" ? <p key={m.id} className="me" ref={i === last ? mine : undefined}>{textOf(m)}</p> : <Reply key={m.id} text={textOf(m)} catalog={catalog} open={open} />))}
          {busy && !(messages[n - 1]?.role === "assistant" && textOf(messages[n - 1]!)) ? <Dots /> : null}
          {mute ? /лимит/.test(error?.message ?? "") ? <p role="alert">{w("aiLimit")}</p> : <div className="aie" role="alert"><p>{w("aiFailed")}</p><button type="button" className="nB" onClick={() => void regenerate()}>{w("retry")}</button></div> : null}
        </div>
      </div></div>
      <MsgForm max={MAX} hint={w("askHint")} busy={busy} send={async (body) => void sendMessage({ text: body })} />
    </>
  );
}

const HEAD = /^\**(Места в городе|Şahardagi joylar|Places in the city)\**$/;
const slugs = (text: string, key: string) => [...new Set((new RegExp(`^${key}:\\s*(.+)$`, "im").exec(text)?.[1] ?? "").split(",").map((s) => s.trim()).filter(Boolean))];

/** The answer: its words, then what it found as the same rows as everywhere on the site. Everything opens over the page. */
function Reply({ text, catalog, open }: { text: string; catalog: Catalog; open: Open }) {
  const { lang, w } = useWords();
  const tours = slugs(text, "TOURS").flatMap((s) => catalog.tours.find((t) => t.slug === s) ?? []);
  const guides = slugs(text, "GUIDES").flatMap((s) => catalog.guides.find((g) => g.slug === s) ?? []);
  const place = (name: string) => catalog.places.find((p) => p.label === name || p.name === name || Object.values(p.name_i18n ?? {}).includes(name));
  const lines = text.replace(/^(GUIDES|TOURS|PLACES):.*$/gim, "").trim().split("\n"), cut = lines.findIndex((l) => HEAD.test(l.trim()));
  const names = cut < 0 ? [] : [...lines.slice(cut + 1).join("\n").matchAll(/\[([^\]]+)\]\(([^)\s]+)\)/g)];
  const words = (cut < 0 ? lines : lines.slice(0, cut)).join("\n").trim();

  const inline = (s: string): ReactNode[] => s.split(/(\[[^\]]+\]\([^)\s]+\)|\*\*[^*]+\*\*)/).map((x, i) => {
    if (!(i % 2)) return x;
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(x);
    if (!link) return <b key={i}>{x.slice(2, -2)}</b>;
    const [, label, url] = link as unknown as [string, string, string], story = /^\/explore\/([\w-]+)$/.exec(url)?.[1], here = place(label);
    if (story) return <CabLink key={i} to={{ page: "book", b: `art.${story}` }}>{label}</CabLink>;
    if (here) return <CabLink key={i} to={{ page: "book", b: `place.${here.slug}` }}>{label}</CabLink>;
    return /^https:/.test(url) ? <a key={i} href={url} target="_blank" rel="noopener noreferrer">{label}</a> : label;
  });
  const blocks = words.split(/\n\s*\n/).filter((b) => b.trim());
  const item = /^\s*(?:[-*•]|\d+[.)])\s+/;
  return (
    <div className="air">
      {words ? <div className="aiw">{blocks.map((b, i) => {
        const rows = b.split("\n").filter((l) => l.trim());
        return rows.map((l, j) => (item.test(l) ? <p key={`${i}.${j}`} className="li_">{inline(l.replace(item, ""))}</p> : <p key={`${i}.${j}`}>{inline(l.replace(/^#+\s*/, ""))}</p>));
      })}</div> : null}
      {tours.length || guides.length || names.length ? (
        <div className="aic">
          {tours.map((t) => <a key={t.id} className="trh" href={`/tours/${t.slug}`} onClick={soft(() => open({ tour: t }))}><Pic src={t.cover} name={t.name} /><span><b>{t.name}</b><small>{placeHours(t, lang)}</small>{priceText(t, lang) ? <small className="xpr">{priceText(t, lang)}</small> : null}</span><Icon n="go" /></a>)}
          {guides.map((g) => <a key={g.id} className="trh o_" href={`/guides/${g.slug}`} onClick={soft(() => open({ guide: g }))}><Pic src={g.photo} name={g.name} /><span><b>{g.name}</b><small>{[w("guide"), g.city].filter(Boolean).join(", ")}</small><small>{languagesLong(g.langs, lang)}</small></span><Icon n="go" /></a>)}
          {names.map(([, name, url]) => { const p = place(name!); return p ? <CabLink key={name} className="trh" to={{ page: "book", b: `place.${p.slug}` }}><Pic src={p.photo_url} name={p.label} /><span><b>{p.label}</b><small>{p.city}</small></span><Icon n="go" /></CabLink> : <a key={name} className="trh" href={url} target="_blank" rel="noopener noreferrer"><Pic src={null} name={name!} /><span><b>{name}</b></span><Icon n="pin" /></a>; })}
        </div>
      ) : null}
    </div>
  );
}
