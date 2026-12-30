import type { SupabaseClient } from "@supabase/supabase-js";
import { TRIP_BUCKET, tripPhotoPath } from "@/lib/guide-trip.server";

type Files = Map<string, Set<string>>;
const PAGE = 1000;

/** Every file under a folder, nested ones too. A project without the bucket has no such files. */
async function collect(admin: SupabaseClient, files: Files, bucket: string, folder: string): Promise<void> {
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await admin.storage.from(bucket).list(folder, { limit: PAGE, offset, sortBy: { column: "name", order: "asc" } });
    if (error) {
      if (/not found/i.test(error.message)) return;
      throw new Error(`${bucket}: ${error.message}`);
    }
    for (const x of data ?? []) {
      const path = `${folder}/${x.name}`;
      if (x.id) add(files, bucket, path);
      else await collect(admin, files, bucket, path);
    }
    if ((data ?? []).length < PAGE) return;
  }
}

function add(files: Files, bucket: string, path: string) {
  if (!files.has(bucket)) files.set(bucket, new Set());
  files.get(bucket)!.add(path);
}

/** Applications hold either a bare storage path or a (signed) URL. */
function addStored(files: Files, value: string | null, bucket: string) {
  if (!value) return;
  const m = value.match(/\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?]+)/);
  if (m) {
    if (m[1] === bucket) add(files, bucket, decodeURIComponent(m[2]!));
  } else if (!/^https?:\/\//i.test(value)) add(files, bucket, value.replace(/^\/+/, ""));
}

export type ApplicationFiles = {
  id: string; portrait_url: string | null; video_url: string | null; photo_urls: string[] | null;
  id_document_url: string | null; certificate_url: string | null;
};

/** Removes the storage files of an account. Throws when the storage fails, so that the deletion can be repeated. */
export async function deleteAccountFiles(admin: SupabaseClient, who: { userId: string; guideId: string | null; bookingIds: string[]; applications: ApplicationFiles[] }): Promise<void> {
  const files: Files = new Map();
  for (const bucket of ["traveler-media", "tour-photos", "tour-photos-review", "guide-photos", "place-suggestions"]) await collect(admin, files, bucket, who.userId);
  for (const id of who.bookingIds) add(files, TRIP_BUCKET, tripPhotoPath(id));
  if (who.guideId) {
    for (const bucket of ["guide-identity", "guide-intro-videos", "guide-posts", "guide-voice", "guide-voice-review", "guide-photos"]) await collect(admin, files, bucket, who.guideId);
    for (const folder of ["approved", "posts", "tours"]) await collect(admin, files, "guide-photos", `${folder}/${who.guideId}`);
  }
  for (const a of who.applications) {
    for (const v of [a.portrait_url, a.id_document_url, a.certificate_url, ...(a.photo_urls ?? [])]) addStored(files, v, "guide-application-photos");
    addStored(files, a.video_url, "guide-application-videos");
    for (const bucket of ["guide-application-photos", "guide-application-videos"]) await collect(admin, files, bucket, a.id);
  }
  for (const [bucket, paths] of files) {
    const all = [...paths];
    for (let i = 0; i < all.length; i += 100) {
      const { error } = await admin.storage.from(bucket).remove(all.slice(i, i + 100));
      if (error && !/not found/i.test(error.message)) throw new Error(`${bucket}: ${error.message}`);
    }
  }
}
