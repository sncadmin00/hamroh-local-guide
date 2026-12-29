import { useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { Lang } from "@/lib/i18n";
import { Icon, useWords } from "./base";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Any = any;
const SPEECH: Record<Lang, string> = { ru: "ru-RU", uz: "uz-UZ", en: "en-US" };
const engine = (): (new () => Any) | undefined => (typeof window === "undefined" ? undefined : (window as Any).SpeechRecognition ?? (window as Any).webkitSpeechRecognition);

/** The microphone of a field. A browser that cannot hear shows no button. `long`: keeps listening through pauses. */
export function Mic({ className = "", text, set, done, live, long, disabled }: { className?: string; /** What is already written: speech is added to it. */ text: () => string; set: (v: string) => void; done?: (v: string) => void; live?: (on: boolean) => void; long?: boolean; disabled?: boolean }) {
  const { lang, w } = useWords();
  const [can, setCan] = useState(false), [on, show] = useState(false);
  const setOn = (x: boolean) => { show(x); live?.(x); };
  const now = useRef<Any>(null);
  useEffect(() => { setCan(!!engine()); return () => { const r = now.current; now.current = null; r?.abort(); }; }, []);
  // The text went away (sent): what is still being heard must not come back into the field.
  useEffect(() => { if (disabled && now.current) { const r = now.current; now.current = null; setOn(false); r.abort(); } }, [disabled]);
  if (!can) return null;
  const press = () => {
    if (now.current) { now.current.stop(); return; }
    const r = new (engine()!)(), was = text().trim();
    let said = "";
    now.current = r;
    r.lang = SPEECH[lang]; r.interimResults = true; r.continuous = !!long;
    r.onresult = (e: Any) => { if (now.current !== r) return; said = [...e.results].map((x: Any) => x[0].transcript).join(""); set(was ? `${was} ${said.trim()}` : said); };
    r.onerror = (e: Any) => { if (now.current === r && e.error !== "aborted") toast.error(w(["not-allowed", "service-not-allowed", "audio-capture"].includes(e.error) ? "micOff" : "notHeard")); };
    r.onend = () => { if (now.current !== r) return; now.current = null; setOn(false); if (said.trim()) done?.(said.trim()); };
    setOn(true);
    try { r.start(); } catch { now.current = null; setOn(false); }
  };
  return <button type="button" className={`${className || "hm-mic"} ${on ? "on" : ""}`} aria-label={w(on ? "micStop" : "mic")} aria-pressed={on} disabled={disabled} onClick={press}><Icon n="mic" /></button>;
}
