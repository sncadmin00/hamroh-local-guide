import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { tellTeamAboutTour } from "@/lib/email/team.server";

/*
 * An edit of an approved tour (tour_revisions, migration 0018).
 *   waits for the team: title, texts, lists, what to bring, photo, theme, city, transport included
 *   applies at once:    price, days, start times, guests, languages, meeting point, duration
 * `data` holds only what differs from the live tour. Tourists read the live tour alone.
 */
/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = Record<string, any>;
export type Revision = { tour_id: string; data: Any; version: string; status: "pending" | "rejected"; reason: string | null; submitted_at: string };
export class RevisionError extends Error {}

const REVIEW = "tour-photos-review", LIVE = "tour-photos";
const LANGS = ["ru", "uz", "en"] as const;
/** Words of the guide with a translation next to them. */
export const WORDS = ["title", "short_description", "highlights", "included", "not_included", "wear"] as const;
const PLAIN = ["city_id", "base_language", "transport_included"] as const;
const COLUMNS = [...[...WORDS, "description_md"].flatMap((n) => [n, ...LANGS.map((l) => `${n}_${l}`)]), "cover_url", ...PLAIN];
const db = () => supabaseAdmin as any;

const text = (v: unknown) => String(v ?? "").replace(/\r\n/g, "\n").trim();
const norm = (v: unknown) => (Array.isArray(v) ? v.map(text).filter(Boolean).join("\n") : text(v));
/** The form opens the text in its own language, an older app the plain one: both count as unchanged. */
const sameWords = (row: Any, n: string, v: unknown) => [row[n], ...LANGS.filter((l) => l === lang(row)).map((l) => row[`${n}_${l}`])].some((q) => norm(q) === norm(v));
const lang = (row: Any) => ({ Uzbek: "uz", English: "en" })[String(row.base_language)] ?? "ru";
const sameSet = (a: string[], b: string[]) => new Set(a).size === new Set(b).size && a.every((x) => b.includes(x));
const plainUrl = (u: unknown) => text(u).split("?")[0];

export async function loadRevision(tourId: string): Promise<Revision | null> {
  const { data, error } = await db().from("tour_revisions").select("*").eq("tour_id", tourId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}
const categoriesOf = async (tourId: string): Promise<string[]> => {
  const { data, error } = await supabaseAdmin.from("tour_categories").select("category_id").eq("tour_id", tourId);
  if (error) throw new Error(error.message);
  return (data ?? []).map((r) => r.category_id);
};

/* ---------- photos ---------- */

const own = (url: string) => { const m = plainUrl(url).match(/\/storage\/v1\/object\/public\/(tour-photos|guide-photos)\/(.+)$/); return m ? { bucket: m[1]!, path: decodeURIComponent(m[2]!) } : null; };
async function copy(from: string, path: string, to: string, folder: string): Promise<string> {
  const file = await supabaseAdmin.storage.from(from).download(path);
  if (file.error) throw new Error(file.error.message);
  const type = file.data.type || "image/jpeg", target = `${folder}/${crypto.randomUUID()}.${type.split("/")[1]?.replace("jpeg", "jpg") || "jpg"}`;
  const up = await supabaseAdmin.storage.from(to).upload(target, Buffer.from(await file.data.arrayBuffer()), { contentType: type });
  if (up.error) throw new Error(up.error.message);
  return target;
}
/** Best effort: a file left in the closed bucket is never shown to anybody else. */
async function drop(bucket: string, path?: string | null) {
  if (!path) return;
  const { error } = await supabaseAdmin.storage.from(bucket).remove([path]);
  if (error) console.error("[tour-revision] file not removed", bucket, error.message);
}
const signed = async (path?: string) => (path ? (await supabaseAdmin.storage.from(REVIEW).createSignedUrl(path, 3600)).data?.signedUrl ?? null : null);

/** An older app has put the new photo into the public bucket: it moves to the closed one. */
async function hideNewPhoto(url: string, userId: string, tourId: string): Promise<Any> {
  const file = own(url);
  if (!file) return { cover_url: url };
  const cover_path = await copy(file.bucket, file.path, REVIEW, `${userId}/${tourId}`);
  const { data: used } = await db().rpc("is_approved_tour_photo", { _bucket: file.bucket, _name: file.path });
  if (used === false && file.bucket === LIVE && file.path.startsWith(`${userId}/${tourId}/`)) await drop(LIVE, file.path);
  return { cover_path };
}

/* ---------- the guide saves ---------- */

type Input = Any & { id?: string };
export type Edit = { live: Any; was: Revision | null; data: Any; sent: Any };

/**
 * Takes from `input` what is not a change and returns the tour with the waiting edit on top, so the usual save works on the guide's version.
 * `input.revision` comes from an app that has shown the waiting edit: there a live value means «put it back».
 * Other apps have shown the live tour: there it means «not touched», and the waiting edit keeps its value.
 */
export async function openEdit(input: Input, live: Any, userId: string): Promise<{ input: Input; current: Any; edit: Edit }> {
  const tourId = String(live.id), was = await loadRevision(tourId), data: Any = { ...was?.data };
  const next: Input = { ...input }, knows = input.revision === true;
  live = { ...live, category_ids: await categoriesOf(tourId) };
  const now: Any = { ...live, ...data };

  for (const n of WORDS) {
    if (next[n] === undefined) continue;
    const back = sameWords(live, n, next[n]);
    if (sameWords(now, n, next[n]) || (back && !knows)) delete next[n];
    else if (back) next[n] = live[n];
  }
  for (const n of WORDS) for (const l of LANGS) {
    const k = `${n}_${l}`;
    if (next[k] !== undefined && (norm(next[k]) === norm(now[k]) || (norm(next[k]) === norm(live[k]) && !knows))) delete next[k];
  }
  for (const n of PLAIN) if (next[n] !== undefined && (next[n] === now[n] || (next[n] === live[n] && !knows))) delete next[n];
  if (next.category_ids) {
    const back = sameSet(next.category_ids, live.category_ids);
    if (back ? knows : true) data.category_ids = next.category_ids;
  }

  if (next.cover_path !== undefined) {
    if (next.cover_path !== data.cover_path) {
      if (!String(next.cover_path).startsWith(`${userId}/${tourId}/`)) throw new Error("Invalid photo");
      const file = await supabaseAdmin.storage.from(REVIEW).download(next.cover_path);
      if (file.error) throw new Error("Invalid photo");
      delete data.cover_url;
      data.cover_path = next.cover_path;
    }
  } else if (next.cover_url !== undefined) {
    const back = plainUrl(next.cover_url) === plainUrl(live.cover_url);
    if (!back && !(data.cover_url !== undefined && plainUrl(next.cover_url) === plainUrl(data.cover_url))) {
      delete data.cover_url; delete data.cover_path;
      Object.assign(data, next.cover_url ? await hideNewPhoto(next.cover_url, userId, tourId) : { cover_url: null });
    } else if (back && knows) { delete data.cover_url; delete data.cover_path; }
  }
  const sent = { ...next };
  for (const k of ["cover_url", "cover_path", "category_ids", "revision"]) delete next[k];
  return { input: next, current: { ...live, ...data }, edit: { live, was, data, sent } };
}

/** Moves the guarded columns from `payload` into the waiting edit; what is left applies at once. */
export async function saveEdit({ live, was, data, sent }: Edit, payload: Any) {
  for (const k of COLUMNS) if (k in payload) { data[k] = payload[k]; delete payload[k]; }
  for (const n of WORDS) {
    if (data[n] === undefined) {
      // Words the guide did not touch: a fresh or failed translation of them is not an edit, an earlier waiting one stays.
      for (const l of LANGS) {
        const k = `${n}_${l}`;
        if (sent[k] !== undefined) continue;
        if (was && k in was.data) data[k] = was.data[k]; else delete data[k];
      }
      continue;
    }
    if (!sameWords(live, n, data[n])) continue;
    // The guide's words are the live ones: a new translation of them is not an edit.
    delete data[n];
    for (const l of LANGS) if (sent[`${n}_${l}`] === undefined) delete data[`${n}_${l}`];
    if (n === "short_description") for (const k of ["description_md", ...LANGS.map((l) => `description_md_${l}`)]) delete data[k];
  }
  if (data.short_description === undefined) for (const k of ["description_md", ...LANGS.map((l) => `description_md_${l}`)]) delete data[k];
  for (const k of COLUMNS) if (k in data && k !== "cover_url" && norm(data[k]) === norm(live[k]) && !WORDS.some((n) => data[n] !== undefined && k.startsWith(n))) delete data[k];
  if (data.category_ids && sameSet(data.category_ids, live.category_ids)) delete data.category_ids;

  // Approved before 0018: the photo gets its own name now, so an older app can send a new cover.jpg.
  const cover = await ownPhotoName(live.cover_url);
  if (cover !== live.cover_url) payload.cover_url = cover;

  const id = String(live.id), order = (o: Any = {}) => JSON.stringify(Object.keys(o).sort().map((k) => [k, o[k]]));
  if (order(data) === order(was?.data)) return;
  const { error } = Object.keys(data).length
    ? await db().from("tour_revisions").upsert({ tour_id: id, data, version: crypto.randomUUID(), status: "pending", reason: null, submitted_at: new Date().toISOString(), moderated_at: null, moderated_by: null })
    : await db().from("tour_revisions").delete().eq("tour_id", id);
  if (error) throw new Error(error.message);
  // One letter per review round: the next saves change the same waiting edit.
  if (Object.keys(data).length && was?.status !== "pending") await tellTeamAboutTour(id, true);
  if (was?.data.cover_path && was.data.cover_path !== data.cover_path) await drop(REVIEW, was.data.cover_path);
}

/* ---------- the team decides ---------- */

const SHOWN = [...COLUMNS, "category_ids"];
/** Every waiting or returned edit: `live` is what tourists see, `next` what they would see, `changed` the names that differ. */
export async function revisionsToCheck() {
  const { data, error } = await db().from("tour_revisions").select("*, tours(*, tour_categories(category_id), guides(name, slug), cities(name, slug))").order("submitted_at", { ascending: false });
  if (error) throw new Error(error.message);
  return Promise.all((data as Any[]).map(async (r) => {
    const { tour_categories, guides, cities, ...tour } = r.tours as Any;
    const live: Any = Object.fromEntries(SHOWN.map((k) => [k, k === "category_ids" ? tour_categories.map((c: Any) => c.category_id) : tour[k]]));
    const { cover_path, ...edit } = r.data as Any, photo = await signed(cover_path);
    return {
      tour_id: r.tour_id as string, version: r.version as string, status: r.status as "pending" | "rejected", reason: r.reason as string | null, submitted_at: r.submitted_at as string,
      slug: tour.slug as string, published: tour.published as boolean, guide: guides as { name: string; slug: string } | null, live_city: cities as { name: string; slug: string } | null,
      live, next: { ...live, ...edit, ...(cover_path && { cover_url: photo }) } as Any,
      changed: [...new Set(Object.keys(r.data).map((k) => (k === "cover_path" ? "cover_url" : k.startsWith("description_md") ? "short_description" : k.replace(/_(ru|uz|en)$/, ""))))],
    };
  }));
}

/** `version` is the edit the admin looked at: one sent meanwhile is not decided unseen. */
export async function approveRevision(tourId: string, version: string, adminId: string) {
  const r = await loadRevision(tourId);
  if (!r || r.version !== version || r.status !== "pending") throw new RevisionError("REVISION_CHANGED");
  const path: string | undefined = r.data.cover_path;
  const file = path ? await copy(REVIEW, path, LIVE, path.split("/").slice(0, 2).join("/")) : null;
  const { data: ok, error } = await db().rpc("apply_tour_revision", { _tour_id: tourId, _version: version, _admin: adminId, _cover_url: file && supabaseAdmin.storage.from(LIVE).getPublicUrl(file).data.publicUrl });
  if (error || !ok) {
    await drop(LIVE, file);
    throw error ? new Error(error.message) : new RevisionError("REVISION_CHANGED");
  }
  await drop(REVIEW, path);
}
export async function rejectRevision(tourId: string, version: string, adminId: string, reason: string) {
  const { data, error } = await db().from("tour_revisions").update({ status: "rejected", reason, moderated_at: new Date().toISOString(), moderated_by: adminId })
    .eq("tour_id", tourId).eq("version", version).eq("status", "pending").select("tour_id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new RevisionError("REVISION_CHANGED");
}

/** Older apps write every photo to one cover.jpg. On the first approval the photo gets its own name, so they can still send a new one later. */
export async function ownPhotoName(url: string | null): Promise<string | null> {
  const file = own(url ?? "");
  if (file?.bucket !== LIVE || !file.path.endsWith("/cover.jpg")) return url;
  try {
    return supabaseAdmin.storage.from(LIVE).getPublicUrl(await copy(LIVE, file.path, LIVE, file.path.replace(/\/cover\.jpg$/, ""))).data.publicUrl;
  } catch (e) {
    console.error("[tour-revision] photo kept its name", e);
    return url;
  }
}
