import { createHash, randomInt, timingSafeEqual } from "crypto";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { sendNotice } from "@/lib/email/notice.server";
import { provenEmail } from "@/lib/real-email";

/* An account without a proven address gets one: a code goes to the address, then it becomes the address of the account. */

const TABLE = "payout_change_challenges", PURPOSE = "contact_email";
const LETTER = {
  ru: { title: "Код подтверждения", lines: ["Вы добавляете эту почту в Hamroh.", "Код действует 10 минут.", "Если это не вы, ничего не делайте."] },
  uz: { title: "Tasdiqlaş kodi", lines: ["Siz bu poçtani Hamrohga qöşyapsiz.", "Kod 10 daqiqa amal qiladi.", "Agar bu siz bölmasangiz, heç narsa qilmang."] },
  en: { title: "Confirmation code", lines: ["You are adding this email to Hamroh.", "The code works for 10 minutes.", "If this was not you, do nothing."] },
};
const hash = (userId: string, email: string, code: string) => createHash("sha256").update(`${userId}:${email}:${code}`).digest("hex");

/** Only for accounts without a proven address: others change it in the profile with a link. */
async function needsOne(userId: string) {
  const { data, error } = await supabaseAdmin.auth.admin.getUserById(userId);
  if (error) throw new Error(error.message);
  if (provenEmail(data.user)) throw new Error("ALREADY");
  return (data.user?.email ?? "").toLowerCase();
}

export async function sendContactCode(userId: string, email: string, locale: "ru" | "uz" | "en") {
  await needsOne(userId);
  const { data: last, error: lastErr } = await supabaseAdmin.from(TABLE).select("created_at").eq("user_id", userId).eq("purpose", PURPOSE).gte("created_at", new Date(Date.now() - 24 * 3600_000).toISOString()).order("created_at", { ascending: false });
  if (lastErr) throw new Error(lastErr.message);
  if (last.length >= 10 || (last[0] && Date.now() - Date.parse(last[0].created_at) < 60_000)) throw new Error("TOO_SOON");
  const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
  const { data, error } = await supabaseAdmin.from(TABLE)
    .insert({ user_id: userId, purpose: PURPOSE, code_hash: hash(userId, email, code), expires_at: new Date(Date.now() + 10 * 60_000).toISOString(), delivery_channel: "email" }).select("id").single();
  if (error) throw new Error(error.message);
  if (!(await sendNotice(email, { ...LETTER[locale], code, locale, key: `contact-code-${data.id}` }))) {
    await supabaseAdmin.from(TABLE).delete().eq("id", data.id);
    throw new Error("NOT_SENT");
  }
  return { id: data.id };
}

export async function confirmContactEmail(userId: string, email: string, id: string, code: string) {
  const own = await needsOne(userId);
  const { data: c, error } = await supabaseAdmin.from(TABLE).select("id, code_hash, attempts, expires_at, consumed_at").eq("id", id).eq("user_id", userId).eq("purpose", PURPOSE).maybeSingle();
  if (error) throw new Error(error.message);
  if (!c || c.consumed_at || c.attempts >= 5 || Date.parse(c.expires_at) < Date.now()) throw new Error("BAD_CODE");
  // Counted before comparing, so parallel guesses do not get extra tries.
  const { data: counted } = await supabaseAdmin.from(TABLE).update({ attempts: c.attempts + 1 }).eq("id", c.id).eq("attempts", c.attempts).select("id");
  if (!counted?.length || !timingSafeEqual(Buffer.from(hash(userId, email, code)), Buffer.from(c.code_hash))) throw new Error("BAD_CODE");
  const now = new Date().toISOString();
  await supabaseAdmin.from(TABLE).update({ verified_at: now, consumed_at: now }).eq("id", c.id);
  const { data: taken, error: askErr } = await supabaseAdmin.rpc("email_taken", { _email: email });
  if (askErr) throw new Error(askErr.message);
  if (taken && email !== own) throw new Error("TAKEN");
  const { error: bad } = await supabaseAdmin.auth.admin.updateUserById(userId, { email, email_confirm: true, app_metadata: { contact_email: email } });
  if (bad) throw new Error(bad.message);
  // The database copies the address of the account into the application.
  const { error: e } = await supabaseAdmin.from("guide_applications").update({ email }).eq("user_id", userId);
  if (e) console.error("application email not updated", e.message);
  return { ok: true, email };
}
