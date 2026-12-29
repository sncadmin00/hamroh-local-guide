import { useRef, useState, type FormEvent, type RefObject } from "react";
import { toast } from "sonner";
import { Icon, useWords } from "./base";
import { useCabWords } from "./cab-words";
import { Mic } from "./dictate";

/** The message field of a chat. `text` may be filled from outside by a topic chip. */
export function MsgForm({ send, box, className = "" }: { send: (body: string) => Promise<unknown>; box?: RefObject<HTMLInputElement | null>; className?: string }) {
  const { c } = useCabWords(), { w } = useWords();
  const [busy, setBusy] = useState(false);
  const own = useRef<HTMLInputElement>(null), field = box ?? own;
  const go = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const input = e.currentTarget.elements.namedItem("message") as HTMLInputElement, body = input.value.trim();
    if (!body || busy) return;
    setBusy(true);
    try { await send(body); input.value = ""; } catch { toast.error(w("notSent")); } finally { setBusy(false); }
  };
  return (
    <form className={`hm-msg ${className}`} onSubmit={go}>
      <input name="message" ref={field} aria-label={c("message")} placeholder={c("message")} maxLength={4000} autoComplete="off" enterKeyHint="send" />
      <Mic disabled={busy} text={() => field.current?.value ?? ""} set={(v) => { if (field.current) field.current.value = v.slice(0, 4000); }} />
      <button className="hm-send" aria-label={c("send")} disabled={busy}><Icon n="go" /></button>
    </form>
  );
}
