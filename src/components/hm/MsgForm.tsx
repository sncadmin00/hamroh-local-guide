import { useRef, useState, type FormEvent, type RefObject } from "react";
import { toast } from "sonner";
import { Icon, useWords } from "./base";
import { useCabWords } from "./cab-words";
import { Mic } from "./dictate";

/** The message field of a chat. `text` may be filled from outside by a topic chip. */
export function MsgForm({ send, box, className = "", max = 4000, hint, busy: wait }: { send: (body: string) => Promise<unknown>; box?: RefObject<HTMLInputElement | null>; className?: string; max?: number; hint?: string; /** An answer is on its way. */ busy?: boolean }) {
  const { c } = useCabWords(), { w } = useWords();
  const [busy, setBusy] = useState(false);
  const own = useRef<HTMLInputElement>(null), field = box ?? own;
  const go = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem("message") as HTMLInputElement, body = input.value.trim();
    if (!body || busy || wait) return;
    setBusy(true);
    try { await send(body); input.value = ""; } catch { toast.error(w("notSent")); } finally { setBusy(false); }
  };
  return (
    <form className={`hm-msg ${className}`} onSubmit={go}>
      <input name="message" ref={field} aria-label={hint ?? c("message")} placeholder={hint ?? c("message")} maxLength={max} autoComplete="off" enterKeyHint="send" />
      <Mic disabled={busy} text={() => field.current?.value ?? ""} set={(v) => { if (field.current) field.current.value = v.slice(0, max); }} />
      <button className="hm-send" aria-label={c("send")} disabled={busy || wait}><Icon n="go" /></button>
    </form>
  );
}
