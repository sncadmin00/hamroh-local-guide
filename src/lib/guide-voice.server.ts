import { supabaseAdmin } from "@/integrations/supabase/client.server";

/*
 * A guide's voice hello, 10 seconds.
 *   guide-voice          public: what tourists hear, after a check
 *   guide-voice-review   private: what waits for a check
 * The previous recording keeps playing until the new one is approved.
 */
const LIVE = "guide-voice";
const REVIEW = "guide-voice-review";
const MAX_BYTES = 400_000;
const MAX_SECONDS = 11.5; // 10 seconds plus what a phone adds while stopping

export type MyVoice = { url: string | null; pending: string | null; status: "none" | "review" | "approved" | "rejected"; reason: string | null };
export class VoiceError extends Error {}

const FIELDS = "id, name, user_id, voice_url, voice_pending_path, voice_submitted_at, voice_rejected_reason";
type Row = { id: string; name: string; user_id: string | null; voice_url: string | null; voice_pending_path: string | null; voice_submitted_at: string | null; voice_rejected_reason: string | null };

async function row(guideId: string): Promise<Row> {
  const { data, error } = await supabaseAdmin.from("guides").select(FIELDS).eq("id", guideId).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new VoiceError("Guide not found");
  return data as unknown as Row;
}
const signed = async (path: string | null) => (path ? (await supabaseAdmin.storage.from(REVIEW).createSignedUrl(path, 3600)).data?.signedUrl ?? null : null);
const livePath = (url: string | null) => url?.split(`/${LIVE}/`)[1]?.split("?")[0] ?? null;

/** Best effort: a file left behind is never linked from anywhere. */
async function drop(bucket: string, path: string | null) {
  if (!path) return;
  const { error } = await supabaseAdmin.storage.from(bucket).remove([path]);
  if (error) console.error("[guide-voice] file not removed", bucket, error.message);
}

/** Seconds of an MP4 recording, 0 when the file does not say. */
function seconds(b: Buffer): number {
  const i = b.indexOf("mvhd");
  if (i < 0 || i + 36 > b.length) return 0;
  const v1 = b[i + 4] === 1;
  const scale = b.readUInt32BE(i + (v1 ? 24 : 16));
  const length = v1 ? Number(b.readBigUInt64BE(i + 28)) : b.readUInt32BE(i + 20);
  return scale ? length / scale : 0;
}

export async function myVoice(guideId: string): Promise<MyVoice> {
  const g = await row(guideId);
  return {
    url: g.voice_url, pending: await signed(g.voice_pending_path), reason: g.voice_rejected_reason,
    status: g.voice_pending_path ? "review" : g.voice_rejected_reason ? "rejected" : g.voice_url ? "approved" : "none",
  };
}

export async function submitVoice(guideId: string, base64: string): Promise<MyVoice> {
  const bytes = Buffer.from(base64, "base64");
  // Only MP4 (.m4a) plays on every phone.
  if (bytes.length < 1000 || bytes.toString("latin1", 4, 8) !== "ftyp" || bytes.indexOf("vide") > 0) throw new VoiceError("Not an m4a recording");
  if (bytes.length > MAX_BYTES || seconds(bytes) > MAX_SECONDS) throw new VoiceError("Longer than 10 seconds");
  const g = await row(guideId);
  const path = `${g.id}/${crypto.randomUUID()}.m4a`;
  const up = await supabaseAdmin.storage.from(REVIEW).upload(path, bytes, { contentType: "audio/mp4" });
  if (up.error) throw new Error(up.error.message);
  const { error } = await supabaseAdmin.from("guides")
    .update({ voice_pending_path: path, voice_submitted_at: new Date().toISOString(), voice_rejected_reason: null } as never).eq("id", g.id);
  if (error) {
    await drop(REVIEW, path);
    throw new Error(error.message);
  }
  await drop(REVIEW, g.voice_pending_path);
  if (!g.voice_pending_path) await tellAdmins("guide_voice_review", "New voice recording to check", `${g.name} recorded a hello.`);
  return myVoice(guideId);
}

/** The guide takes the recording down: both the heard one and the waiting one. */
export async function deleteVoice(guideId: string): Promise<MyVoice> {
  const g = await row(guideId);
  const { error } = await supabaseAdmin.from("guides")
    .update({ voice_url: null, voice_pending_path: null, voice_submitted_at: null, voice_rejected_reason: null } as never).eq("id", g.id);
  if (error) throw new Error(error.message);
  await Promise.all([drop(LIVE, livePath(g.voice_url)), drop(REVIEW, g.voice_pending_path)]);
  return { url: null, pending: null, status: "none", reason: null };
}

export async function voicesToCheck() {
  const { data, error } = await supabaseAdmin.from("guides").select(FIELDS).not("voice_pending_path", "is", null).order("voice_submitted_at");
  if (error) throw new Error(error.message);
  return Promise.all((data as unknown as Row[]).map(async (g) => ({ guide_id: g.id, name: g.name, path: g.voice_pending_path!, url: await signed(g.voice_pending_path), now: g.voice_url, submitted_at: g.voice_submitted_at })));
}

/** `path` is the recording the admin listened to: one sent meanwhile is not decided unheard. */
export async function decideVoice(guideId: string, path: string, approved: boolean, reason?: string) {
  const g = await row(guideId);
  if (g.voice_pending_path !== path) throw new VoiceError("The guide has sent another recording");
  let url = g.voice_url;
  if (approved) {
    const file = await supabaseAdmin.storage.from(REVIEW).download(path);
    if (file.error) throw new Error(file.error.message);
    const up = await supabaseAdmin.storage.from(LIVE).upload(path, Buffer.from(await file.data.arrayBuffer()), { contentType: "audio/mp4", upsert: true, cacheControl: "3600" });
    if (up.error) throw new Error(up.error.message);
    url = supabaseAdmin.storage.from(LIVE).getPublicUrl(path).data.publicUrl;
  }
  const { data, error } = await supabaseAdmin.from("guides")
    .update({ voice_url: url, voice_pending_path: null, voice_rejected_reason: approved ? null : reason || "Rejected" } as never)
    .eq("id", guideId).eq("voice_pending_path", path).select("id");
  if (error || !data?.length) {
    if (approved) await drop(LIVE, path);
    throw error ? new Error(error.message) : new VoiceError("The guide has sent another recording");
  }
  await Promise.all([drop(REVIEW, path), approved ? drop(LIVE, livePath(g.voice_url)) : null]);
}

export async function tellAdmins(type: string, title: string, body: string) {
  const { data } = await supabaseAdmin.from("user_roles").select("user_id").eq("role", "admin");
  const rows = (data ?? []).map((a) => ({ user_id: a.user_id, type, title, body, link: "/admin?tab=applications" }));
  if (rows.length) await supabaseAdmin.from("notifications").insert(rows);
}
