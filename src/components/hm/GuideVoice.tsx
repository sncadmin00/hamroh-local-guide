import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Icon } from "./base";
import { hook } from "./guide-data";
import { useBusy, useDesk } from "./GuideParts";
import { hush, VoiceLine } from "./voices";

const SECONDS = 10, M4A = "audio/mp4", AAC = `${M4A};codecs=mp4a.40.2`;
export type MyVoice = { url: string | null; pending: string | null; status: "none" | "review" | "approved" | "rejected"; reason: string | null };

/** The guide's own voice; null until the server answers, and the section is hidden then. */
export function useMyVoice(uid: string) {
  const [v, setV] = useState<MyVoice | null>(null);
  useEffect(() => { let on = true; hook("guide-voice", null, "GET").then((r) => { if (on && r.status === 200 && r.json?.status) setV(r.json); }).catch(() => {}); return () => { on = false; }; }, [uid]);
  return [v, setV] as const;
}
const base64 = (b: Blob) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onerror = no; r.onload = () => ok(String(r.result).split(",")[1] ?? ""); r.readAsDataURL(b); });

/** Listen, record ten seconds, delete. Only m4a with AAC sound: the one kind every phone plays; a browser without it cannot record. */
export function VoiceBody({ v, set }: { v: MyVoice; set: (v: MyVoice) => void }) {
  const { say } = useDesk();
  const { busy, run } = useBusy();
  const client = useQueryClient();
  const [left, setLeft] = useState<number | null>(null), [sure, setSure] = useState(false);
  const now = useRef<{ rec: MediaRecorder; stream: MediaStream; timer: number; send: boolean } | null>(null), alive = useRef(true), asking = useRef(false);
  const can = typeof MediaRecorder !== "undefined" && !!navigator.mediaDevices && MediaRecorder.isTypeSupported(AAC);

  const stop = (send = true) => { const r = now.current; if (!r) return; now.current = null; r.send = send; clearInterval(r.timer); if (r.rec.state !== "inactive") r.rec.stop(); r.stream.getTracks().forEach((t) => t.stop()); if (alive.current) setLeft(null); };
  useEffect(() => {
    alive.current = true;
    const away = () => { if (document.hidden) stop(false); };
    document.addEventListener("visibilitychange", away);
    return () => { alive.current = false; document.removeEventListener("visibilitychange", away); stop(false); };
  }, []);

  const start = async () => {
    if (now.current) { stop(); return; }
    if (asking.current) return;
    asking.current = true;
    hush();
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true }).catch(() => null);
      if (!stream) { toast.error(say("micOff")); return; }
      if (!alive.current) { stream.getTracks().forEach((t) => t.stop()); return; }
      const rec = new MediaRecorder(stream, { mimeType: AAC, audioBitsPerSecond: 64000 }), parts: Blob[] = [], began = Date.now();
      const mine = { rec, stream, timer: 0, send: false };
      let long = 0;
      rec.ondataavailable = (e) => { if (e.data.size) parts.push(e.data); };
      rec.onstop = () => {
        long = Date.now() - began;
        if (!mine.send || !alive.current) return;
        if (long < 1500 || !parts.length) { toast.error(say("recShort")); return; }
        void run("send", async () => {
          const r = await hook("guide-voice", { audio: await base64(new Blob(parts, { type: M4A })) });
          if (r.status !== 200 || !r.json?.status) return false;
          set(r.json); toast.success(say("recSent"));
          return;
        });
      };
      rec.start();
      now.current = mine;
      setLeft(SECONDS);
      mine.timer = window.setInterval(() => { const n = SECONDS - Math.floor((Date.now() - began) / 1000); if (n <= 0) stop(); else setLeft(n); }, 200);
    } catch { toast.error(say("failed")); } finally { asking.current = false; }
  };
  const remove = () => run("del", async () => { hush(); const r = await hook("guide-voice", null, "DELETE"); if (r.status !== 200) return false; setSure(false); set(r.json); void client.invalidateQueries({ queryKey: ["guide-voices"] }); return; });
  const own = v.pending || v.url, on = left !== null;
  return (
    <>
      {v.status === "rejected" && v.reason ? <p className="g_w">{v.reason}</p> : null}
      {own && !on ? <VoiceLine url={own} title={say("listen")} /> : null}
      {can ? <><button type="button" className={`bt s mp_r ${on ? "rec" : ""}`} disabled={!!busy} onClick={() => void start()}><Icon n="mic" /><span>{on ? say("recStop", { n: left! }) : say(own ? "recAgain" : "recStart")}</span></button><p className="nt">{say(v.url ? "recHint" : "recHint1")}</p></> : null}
      {own && !on ? sure
        ? <div className="nw_o"><button type="button" className="bt cn_x" disabled={!!busy} onClick={() => void remove()}>{say("remove")}</button><button type="button" className="bt s" onClick={() => setSure(false)}>{say("back")}</button></div>
        : <button type="button" className="trl r" onClick={() => setSure(true)}>{say("recDel")}</button> : null}
    </>
  );
}
