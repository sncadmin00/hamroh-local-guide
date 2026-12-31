import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { emailGuide } from "@/lib/email/notice.server";
import { tellTeam } from "@/lib/email/team.server";
import { canAccept, isFull, missing, POINTS, reviewOf, stageOf, whyOf, type Point, type Review } from "@/lib/guide-check";
import { createNotification } from "@/lib/notifications.server";

/* Decisions on guide applications. One copy for the admin panel on the site and in the app; the caller checks the admin role. */

const APP_BASE_URL = "https://hamrohim.com";
const FORM_LINK = "/become-a-guide?form=1";
export const PHOTOS = "guide-application-photos";
const VIDEOS = "guide-application-videos";
const PUBLIC_BUCKET = "guide-photos";

export type Locale = "ru" | "uz" | "en";
export const localeOf = (l: string | null | undefined): Locale => (l === "uz" || l === "en" ? l : "ru");
/** An application has no language of its own, the account does. */
async function applicantLocale(userId: string | null): Promise<Locale> {
  if (!userId) return "ru";
  const { data } = await supabaseAdmin.from("profiles").select("locale").eq("id", userId).maybeSingle();
  return localeOf(data?.locale);
}

const T = {
  returned: { ru: "Исправьте заявку гида", uz: "Gid arizasini tuzating", en: "Please correct your guide application" },
  accepted: { ru: "Вы проверенный гид", uz: "Siz tekşirilgan gidsiz", en: "You are a Verified guide" },
  acceptedText: {
    ru: "Добавьте первый тур и свободные дни. Туристы увидят вас, когда мы одобрим тур.",
    uz: "Birinçi tur va boş kunlarni qöşing. Turingizni tasdiqlaganimizdan keyin sayyohlar sizni köradi.",
    en: "Add your first tour and free days. Travellers will see you once we approve the tour.",
  },
  declined: { ru: "Заявка гида не принята", uz: "Gid arizasi qabul qilinmadi", en: "Your guide application was not accepted" },
} satisfies Record<string, Record<Locale, string>>;

async function applicationOf(id: string) {
  const { data, error } = await supabaseAdmin.from("guide_applications").select("*").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("NOT_FOUND");
  return data;
}

/** Applications hold either a bare storage path or a (signed) URL of the private bucket. */
function privatePath(value: string, bucket: string): string | null {
  const m = value.match(/\/object\/(?:public|sign|authenticated)\/([^/]+)\/([^?]+)/);
  if (m) return m[1] === bucket ? decodeURIComponent(m[2]!) : null;
  return /^https?:\/\//i.test(value) ? null : value.replace(/^\/+/, "");
}

async function publish(value: string | null, bucket: string, guideId: string): Promise<string | null> {
  if (!value) return null;
  const path = privatePath(value, bucket);
  if (!path) return value;
  const file = await supabaseAdmin.storage.from(bucket).download(path);
  if (file.error || !file.data) throw new Error(`download failed: ${file.error?.message ?? "no data"}`);
  const target = `approved/${guideId}/${path.split("/").pop()}`;
  const up = await supabaseAdmin.storage.from(PUBLIC_BUCKET).upload(target, file.data, { upsert: true, contentType: file.data.type || undefined });
  if (up.error) throw new Error(`upload failed: ${up.error.message}`);
  return supabaseAdmin.storage.from(PUBLIC_BUCKET).getPublicUrl(target).data.publicUrl;
}

const LATIN: Record<string, string> = {
  а: "a", б: "b", в: "v", г: "g", д: "d", е: "e", ё: "yo", ж: "j", з: "z", и: "i", й: "y", к: "k", л: "l", м: "m", н: "n", о: "o", п: "p", р: "r", с: "s", т: "t", у: "u", ф: "f",
  х: "kh", ц: "ts", ч: "ch", ш: "sh", щ: "sh", ъ: "", ы: "i", ь: "", э: "e", ю: "yu", я: "ya", ў: "o", қ: "q", ғ: "g", ҳ: "h",
};
/** Cyrillic names give a readable page address. */
const latin = (s: string) => s.replace(/[а-яёўқғҳ]/g, (c) => LATIN[c] ?? "");

type LanguageTest = { language: string; level: string; skipped?: boolean };

/**
 * Accepts an application: only when it is complete and the admin has marked all six points as right.
 * Creates or updates the guide profile, moves photo and video to the public bucket and makes the guide Verified.
 */
export async function acceptApplication(id: string) {
  const app = await applicationOf(id);
  if (app.status === "approved") throw new Error("NOT_CHANGED");
  if (!canAccept(app, reviewOf(app.review))) throw new Error("NOT_CHECKED");

  let guide: { id: string; photo_url: string | null; intro_video_url: string | null; verified_languages: unknown } | null = null;
  if (app.user_id) {
    const { data: g, error } = await supabaseAdmin
      .from("guides").select("id, photo_url, intro_video_url, verified_languages").eq("user_id", app.user_id).maybeSingle();
    if (error) throw new Error(error.message);
    guide = g;
  }
  let cityId: string | null = null;
  if (!guide) {
    const { data: city } = await supabaseAdmin.from("cities").select("id").ilike("name", app.city.trim()).limit(1).maybeSingle();
    cityId = city?.id ?? app.city_ids?.[0] ?? null;
    if (!cityId) throw new Error("NO_CITY");
  }

  // Taken first, so two clicks cannot create two guides. Given back if anything below fails.
  const { data: taken, error: takeErr } = await supabaseAdmin
    .from("guide_applications").update({ status: "approved" }).eq("id", app.id).eq("status", app.status).eq("updated_at", app.updated_at).select("id");
  if (takeErr) throw new Error(takeErr.message);
  if (!taken?.length) throw new Error("NOT_CHANGED");

  let created: string | null = null;
  try {
    const passed: Record<string, string> = {};
    for (const t of (app.language_tests as unknown as LanguageTest[] | null) ?? []) {
      if (!t.skipped && ["B1", "B2", "C1", "C2"].includes(t.level)) passed[t.language] = t.level;
    }
    const now = new Date().toISOString();
    const licence = { licensed: true, license_url: app.certificate_url, licensed_at: now };

    if (!guide) {
      const base = latin(app.full_name.toLowerCase()).normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/(^-|-$)/g, "") || "guide";
      const { data: row, error } = await supabaseAdmin
        .from("guides")
        .insert({
          name: app.full_name,
          slug: `${base}-${crypto.randomUUID().slice(0, 4)}`,
          city_id: cityId!,
          extra_city_ids: (app.city_ids ?? []).filter((id) => id !== cityId),
          user_id: app.user_id,
          bio: app.about ?? "",
          tagline: app.specialization ?? "",
          languages: app.languages ?? [],
          has_transport: app.has_transport ?? false,
          transport_seats: app.transport_seats ?? null,
          published: false,
          ...licence,
        })
        .select("id, photo_url, intro_video_url, verified_languages")
        .single();
      if (error) throw new Error(error.message);
      guide = row;
      created = row.id;
      const cats = app.category_ids ?? [];
      if (cats.length) {
        const { error: catErr } = await supabaseAdmin.from("guide_categories").insert(cats.map((category_id) => ({ guide_id: row.id, category_id })));
        if (catErr) console.error("guide categories failed", catErr.message);
      }
    }

    // A file that cannot be copied must not stop the approval, the guide can upload it again.
    let photo = guide.photo_url, video = guide.intro_video_url;
    try { photo = (await publish(app.portrait_url, PHOTOS, guide.id)) ?? photo; } catch (e) { console.error("portrait copy failed", e); }
    try { video = (await publish(app.video_url, VIDEOS, guide.id)) ?? video; } catch (e) { console.error("video copy failed", e); }

    const { error: updErr } = await supabaseAdmin
      .from("guides")
      .update({
        photo_url: photo,
        intro_video_url: video,
        intro_video_verified: !!video,
        identity_verified: true,
        // Travellers see the guide only with an approved tour, see showGuideWithTour. Without an account nobody would answer requests.
        ...(app.user_id ? { verified: true } : {}),
        verified_languages: { ...((guide.verified_languages as Record<string, string> | null) ?? {}), ...passed },
        ...licence,
        ...(app.tax_id ? { tax_status: "self_employed", tax_id: app.tax_id } : {}),
      })
      .eq("id", guide.id);
    if (updErr) throw new Error(updErr.message);
  } catch (e) {
    if (created) await supabaseAdmin.from("guides").delete().eq("id", created);
    await supabaseAdmin.from("guide_applications").update({ status: app.status }).eq("id", app.id);
    throw e;
  }
  if (app.user_id) await showGuideWithTour(guide.id);
  return { ok: true, guide_id: guide.id, linked: !!app.user_id };
}

/** A Verified guide opens to travellers with the first approved tour. */
export async function showGuideWithTour(guideId: string) {
  const { count, error } = await supabaseAdmin
    .from("tours").select("id", { count: "exact", head: true }).eq("guide_id", guideId).eq("moderation_status", "approved").eq("published", true);
  if (error) throw new Error(error.message);
  if (!count) return;
  const { error: showErr } = await supabaseAdmin.from("guides").update({ published: true }).eq("id", guideId).eq("verified", true).eq("published", false);
  if (showErr) throw new Error(showErr.message);
}

/** Declines an application. There is no column for the reason, so it travels in the messages. */
export async function declineApplication(id: string, reason: string) {
  const app = await applicationOf(id);
  const { data: changed, error } = await supabaseAdmin
    .from("guide_applications").update({ status: "rejected" }).eq("id", app.id).neq("status", "rejected").select("id");
  if (error) throw new Error(error.message);
  if (!changed?.length) throw new Error("NOT_CHANGED");

  const locale = await applicantLocale(app.user_id);
  const title = T.declined[locale];
  if (app.user_id) {
    await createNotification(supabaseAdmin, {
      userId: app.user_id,
      type: "guide_application_status",
      entityId: app.id,
      entityType: "guide_application",
      title,
      body: reason,
      link: "/become-a-guide",
    });
  }
  let email = false;
  if (app.email) {
    email = await enqueueTransactionalEmail({
      supabase: supabaseAdmin,
      templateName: "guide-application-status",
      recipientEmail: app.email,
      templateData: { fullName: app.full_name, status: "rejected", reason: reason, portalUrl: `${APP_BASE_URL}/become-a-guide`, locale },
      idempotencyKey: `guide-app-status-${app.id}-rejected-${Date.now()}`,
    });
  }
  return { ok: true, email };
}

/** The admin marks one point: right, or what to correct. Only while the application is with the admin. */
export async function checkPoint(id: string, point: Point, why: string) {
  const app = await applicationOf(id);
  if (stageOf(app) !== "check") throw new Error("NOT_CHANGED");
  const review: Review = { ...reviewOf(app.review), [point]: why ? { why } : { ok: true } };
  const { data, error } = await supabaseAdmin.from("guide_applications").update({ review, ...(point === "paper" ? { certificate_confirmed: !why, has_certificate: true } : {}) })
    .eq("id", id).eq("status", app.status).eq("updated_at", app.updated_at).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("NOT_CHANGED");
  return { ok: true };
}

const POINT: Record<Point, Record<Locale, string>> = {
  about: { ru: "Фото и о себе", uz: "Surat va özingiz haqingizda", en: "Photo and about you" },
  phone: { ru: "Личные данные", uz: "Şaxsiy maʼlumotlar", en: "Personal details" },
  places: { ru: "Города и темы", uz: "Şaharlar va mavzular", en: "Cities and topics" },
  langs: { ru: "Языки", uz: "Tillar", en: "Languages" },
  passport: { ru: "Паспорт", uz: "Pasport", en: "Passport" },
  paper: { ru: "Сертификат гида", uz: "Gid sertifikati", en: "Guide certificate" },
};
const LANG: Record<string, [string, string]> = {
  english: ["английском", "ingliz"], russian: ["русском", "rus"], uzbek: ["узбекском", "özbek"], tajik: ["таджикском", "tojik"], german: ["немецком", "nemis"], french: ["французском", "fransuz"], spanish: ["испанском", "ispan"],
  italian: ["итальянском", "italyan"], chinese: ["китайском", "xitoy"], japanese: ["японском", "yapon"], korean: ["корейском", "koreys"], turkish: ["турецком", "turk"], arabic: ["арабском", "arab"], persian: ["персидском", "fors"],
};
const NEED: Record<string, Record<Locale, string>> = {
  photo: { ru: "нет фото", uz: "surat yöq", en: "no photo" }, name: { ru: "нет имени", uz: "ism yöq", en: "no name" }, about: { ru: "нет рассказа о себе", uz: "özingiz haqingizda matn yöq", en: "nothing about you" },
  phone: { ru: "нет телефона", uz: "telefon yöq", en: "no phone" }, email: { ru: "почта не подтверждена", uz: "poçta tasdiqlanmagan", en: "email not confirmed" }, city: { ru: "нет города", uz: "şahar yöq", en: "no city" }, topics: { ru: "нет тем", uz: "mavzular yöq", en: "no topics" }, language: { ru: "не выбраны", uz: "tanlanmagan", en: "not chosen" },
  passport: { ru: "не добавлен", uz: "qöşilmagan", en: "not added" }, paper: { ru: "не добавлен", uz: "qöşilmagan", en: "not added" },
};
const need = (code: string, l: Locale) => {
  if (!code.startsWith("record:")) return NEED[code]?.[l] ?? code;
  const name = code.slice(7), x = LANG[name.toLowerCase()];
  return l === "ru" ? `нет записи на ${x?.[0] ?? name}` : l === "uz" ? `${x?.[1] ?? name} tilida yozuv yöq` : `no recording in ${name}`;
};

/** Gives the application back to the guide with what is missing and what to correct. */
export async function returnApplication(id: string) {
  const app = await applicationOf(id);
  if (app.status !== "pending") throw new Error("NOT_CHANGED");
  if (!app.user_id) throw new Error("NO_ACCOUNT");
  const review = reviewOf(app.review), gone = missing(app), locale = await applicantLocale(app.user_id);
  const lines = POINTS.flatMap((p) => { const x = whyOf(review, p) || gone[p].map((c) => need(c, locale)).join(", "); return x ? [`${POINT[p][locale]}: ${x}`] : []; });
  if (!lines.length) throw new Error("NOT_CHANGED");
  const { data, error } = await supabaseAdmin.from("guide_applications").update({ status: "returned" }).eq("id", id).eq("status", "pending").select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("NOT_CHANGED");
  await createNotification(supabaseAdmin, { userId: app.user_id, type: "guide_application_status", entityId: app.id, entityType: "guide_application", title: T.returned[locale], body: lines.join("\n"), link: FORM_LINK });
  const email = await emailGuide(app.user_id, { key: `guide-app-returned-${app.id}-${Date.now()}`, title: T.returned[locale], lines, locale, url: `${APP_BASE_URL}${FORM_LINK}` });
  return { ok: true, email };
}

/* ---- the guide's own application ---- */

/** The application the guide works on now: an unfinished one first, otherwise the last one. */
export async function myApplication(userId: string) {
  const { data, error } = await supabaseAdmin.from("guide_applications").select("*").eq("user_id", userId).order("created_at", { ascending: false }).limit(20);
  if (error) throw new Error(error.message);
  return data.find((a) => a.status === "pending" || a.status === "returned") ?? data[0] ?? null;
}

const list = <T,>(x: unknown) => (Array.isArray(x) ? x : []) as T[];
export type MyTest = { language: string; level: string; transcript: string; feedback: string; skipped?: boolean };

/** For the guide's screen: what is filled, what is missing, what the admin asked to correct. */
export async function getMine(userId: string) {
  const a = await myApplication(userId);
  if (!a) return null;
  const stage = stageOf(a), review = reviewOf(a.review);
  if (stage === "done" || stage === "declined") return { id: a.id, stage };
  return {
    id: a.id, stage, returned: a.status === "returned", missing: missing(a), review, name: a.full_name, phone: a.phone, email: a.email, about: a.about, years: a.experience_years,
    cities: a.city_ids, topics: a.category_ids, langs: a.languages, tests: list<MyTest>(a.language_tests), photo: (await link(a.portrait_url)) ?? "", hasPhoto: !!a.portrait_url, id_document: !!a.id_document_url, paper: !!a.certificate_url,
  };
}

export type MyChange = { name: string; phone: string; about: string; years: number; cities: string[]; topics: string[]; langs: string[]; tests: MyTest[]; portrait?: string; id?: string; paper?: string; send: boolean };
/** Saves the guide's corrections. `send` gives the application to the admin and works only when nothing is missing. */
export async function saveMine(userId: string, x: MyChange) {
  const app = await myApplication(userId);
  if (!app || (app.status !== "pending" && app.status !== "returned")) throw new Error("NOT_FOUND");
  const [cities, topics] = await Promise.all([supabaseAdmin.from("cities").select("id, name").in("id", x.cities), supabaseAdmin.from("categories").select("id, name").in("id", x.topics)]);
  if (cities.error || topics.error) throw new Error((cities.error ?? topics.error)!.message);
  const next = {
    full_name: x.name, phone: x.phone, about: x.about, experience_years: x.years, city: cities.data.find((c) => c.id === x.cities[0])?.name ?? app.city, city_ids: x.cities.filter((id) => cities.data.some((c) => c.id === id)),
    category_ids: x.topics.filter((id) => topics.data.some((c) => c.id === id)), specialization: topics.data.map((c) => c.name).join(", "), languages: x.langs, language_tests: x.tests.filter((t) => x.langs.includes(t.language)),
    portrait_url: x.portrait ? supabaseAdmin.storage.from(PHOTOS).getPublicUrl(x.portrait).data.publicUrl : app.portrait_url,
    id_document_url: x.id ?? app.id_document_url, certificate_url: x.paper ?? app.certificate_url,
  };
  const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);
  const kept = (t: unknown) => list<MyTest>(t).map((q) => [q.language, q.level, q.transcript, !!q.skipped]).sort();
  const changed: Record<Point, boolean> = {
    about: !!x.portrait || next.full_name !== app.full_name || next.about !== app.about || next.experience_years !== app.experience_years, phone: next.phone !== app.phone,
    places: !same(next.city_ids, app.city_ids) || !same(next.category_ids, app.category_ids), langs: !same(next.languages, app.languages) || !same(kept(next.language_tests), kept(app.language_tests)), passport: !!x.id, paper: !!x.paper,
  };
  // A corrected point is looked at again.
  const review = reviewOf(app.review);
  for (const p of POINTS) if (changed[p]) delete review[p];
  const full = isFull({ ...next, email_confirmed: app.email_confirmed, status: "pending" }) && !POINTS.some((p) => whyOf(review, p));
  if (x.send && !full) throw new Error("NOT_FULL");
  const status = x.send || (stageOf(app) === "check" && full) ? "pending" : "returned";
  const { data, error } = await supabaseAdmin.from("guide_applications")
    .update({ ...next, review, status, has_certificate: !!next.certificate_url, ...(changed.paper ? { certificate_confirmed: false } : {}) })
    .eq("id", app.id).eq("status", app.status).eq("updated_at", app.updated_at).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("NOT_CHANGED");
  if (x.send) await tellTeam({ key: `team-application-${app.id}-${Date.now()}`, title: "Гид отправил заявку на проверку", lines: [next.full_name, next.city], tab: "applications" });
  return { ok: true };
}

/** Letter and notification about the decision. */
export async function tellApplicant(id: string, status: "approved" | "rejected") {
  const { data: app } = await supabaseAdmin
    .from("guide_applications")
    .select("id, full_name, email, user_id")
    .eq("id", id)
    .maybeSingle();
  if (!app?.email) return { ok: false };
  const locale = await applicantLocale(app.user_id);
  const portalUrl =
    status === "approved"
      ? `${APP_BASE_URL}/guide`
      : `${APP_BASE_URL}/become-a-guide`;

  try {
    await enqueueTransactionalEmail({
      supabase: supabaseAdmin,
      templateName: "guide-application-status",
      recipientEmail: app.email as string,
      templateData: {
        fullName: app.full_name,
        status: status,
        portalUrl,
        locale,
      },
      idempotencyKey: `guide-app-status-${app.id}-${status}`,
    });
  } catch (e) {
    console.error("guide-application-status email failed", e);
  }

  // In-app notification for the applicant (if their account is known)
  if (app.user_id) {
    await createNotification(supabaseAdmin, {
      userId: app.user_id as string,
      type: "guide_application_status",
      entityId: app.id,
      entityType: "guide_application",
      title: status === "approved" ? T.accepted[locale] : T.declined[locale],
      body: status === "approved" ? T.acceptedText[locale] : null,
      icon: status === "approved" ? "🎉" : "ℹ️",
      link: status === "approved" ? "/guide" : "/become-a-guide",
    });
  }

  return { ok: true };
}

async function link(value: string | null, bucket = PHOTOS): Promise<string | null> {
  const path = value && privatePath(value, bucket);
  if (!path) return value;
  return (await supabaseAdmin.storage.from(bucket).createSignedUrl(path, 3600)).data?.signedUrl ?? value;
}

/** Applications for the app. Links open for an hour. */
export async function listForApp() {
  const apps = await supabaseAdmin.from("guide_applications")
      .select("id, full_name, email, phone, city, languages, language_tests, experience_years, about, status, created_at, user_id, portrait_url, id_document_url, city_ids, category_ids, certificate_url, review, email_confirmed")
      .order("created_at", { ascending: false }).limit(200);
  if (apps.error) throw new Error(apps.error.message);
  const applications = await Promise.all(apps.data.map(async (a) => ({
    ...a, stage: stageOf(a), missing: missing(a), review: reviewOf(a.review), portrait_url: await link(a.portrait_url), id_document_url: await link(a.id_document_url), certificate_url: await link(a.certificate_url),
  })));
  return { applications };
}
