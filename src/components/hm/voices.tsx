import { useEffect, useSyncExternalStore } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { supabase } from "@/integrations/supabase/client";
import { Icon, useWords } from "./base";

/** Voice hellos of guides, only the checked ones. While they are not known, no button is shown. */
const useVoice = (id?: string | null) => useQuery({
  queryKey: ["guide-voices"], staleTime: 10 * 60_000,
  queryFn: async () => {
    const { data, error } = await supabase.from("guides").select("id,voice_url").not("voice_url", "is", null).eq("published", true).eq("verified", true);
    if (error) throw error;
    return Object.fromEntries((data ?? []).map((x) => [x.id, x.voice_url as string]));
  },
}).data?.[id ?? ""] ?? null;

/* One sound at a time on the whole site. */
let sound: HTMLAudioElement | null = null, now: string | null = null;
const subs = new Set<() => void>();
const sub = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
const tell = () => subs.forEach((f) => f());

export function hush(url?: string | null) {
  if (url && url !== now) return;
  const a = sound;
  sound = null;
  if (now) { now = null; tell(); }
  if (a) { a.onended = a.onerror = null; a.pause(); a.removeAttribute("src"); }
}
function play(url: string, failed: () => void) {
  if (now === url) { hush(); return; }
  hush();
  const a = (sound = new Audio(url)), miss = () => { if (sound === a) { hush(url); failed(); } };
  now = url;
  tell();
  a.onended = () => hush(url);
  a.onerror = miss;
  a.play().catch(miss);
}

function useSound(url: string | null) {
  const { w } = useWords();
  const on = useSyncExternalStore(sub, () => !!url && now === url, () => false);
  // Leaving the page or the card stops the voice.
  useEffect(() => () => { if (url) hush(url); }, [url]);
  return { on, tap: () => { if (url) play(url, () => toast.error(w("noSound"))); } };
}
const Wave = () => <i className="wv" aria-hidden="true">{Array.from({ length: 9 }, (_, i) => <u key={i} />)}</i>;

/** A line with a wave: on the guide's page and in the guide's own profile. */
export function VoiceLine({ url, title, label }: { url: string; title: string; label?: string }) {
  const { on, tap } = useSound(url);
  return <button type="button" className={`bt s say2 ${on ? "on-air" : ""}`} aria-label={label} aria-pressed={on} onClick={tap}><Wave />{title}<Icon n={on ? "pz" : "pl"} /></button>;
}
/** The guide's voice in public places: `line` on the page, `small` beside the name, `dot` on the card. */
export function GuideVoice({ id, name, kind }: { id: string; name: string; kind: "line" | "small" | "dot" }) {
  const { w } = useWords();
  const url = useVoice(id), { on, tap } = useSound(kind === "line" ? null : url);
  if (!url) return null;
  if (kind === "line") return <VoiceLine url={url} title={w("voice10")} label={w("voiceOf", name)} />;
  return <button type="button" className={`${kind === "dot" ? "pl" : "say"} ${on ? "on-air" : ""}`} aria-label={w("voiceOf", name)} aria-pressed={on} onClick={tap}>{kind === "small" ? <Wave /> : null}<Icon n={on ? "pz" : "pl"} /></button>;
}
