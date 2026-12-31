import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { createNotification } from "@/lib/notifications.server";

/* Decisions on guide applications. One copy for the admin panel on the site and in the app; the caller checks the admin role. */

const APP_BASE_URL = "https://hamrohim.com";
const ASK_EVERY_MS = 24 * 3600_000;
/** The link doubles as a marker: it tells a certificate request from other application notices. */
export const CERTIFICATE_LINK = "/become-a-guide?certificate=1";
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
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const T = {
  certificate: { ru: "Пришлите сертификат гида", uz: "Gid sertifikatini yuboring", en: "Please send your guide certificate" },
  certificateText: {
    ru: "Без сертификата мы не можем принять вашу заявку.",
    uz: "Sertifikatsiz arizangizni qabul qila olmaymiz.",
    en: "We cannot accept your application without it.",
  },
  verified: { ru: "Вы Verified гид", uz: "Siz Verified gidsiz", en: "You are a Verified guide" },
  verifiedText: { ru: "Пробный тур пройден. Туристы уже видят вас на Hamroh.", uz: "Sinov turi ötdi. Sayyohlar sizni Hamrohda köradi.", en: "The trial tour is done. Travellers can now see you on Hamroh." },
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
 * Accepts an application: only with a certificate the admin has confirmed.
 * Creates or updates the guide profile, moves photo and video to the public bucket and opens the profile.
 */
export async function acceptApplication(id: string) {
  const app = await applicationOf(id);
  if (app.status === "approved") throw new Error("NOT_CHANGED");
  if (!app.has_certificate || !app.certificate_url || !app.certificate_confirmed) throw new Error("NO_CERTIFICATE");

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
    .from("guide_applications").update({ status: "approved" }).eq("id", app.id).eq("status", app.status).eq("certificate_confirmed", true).select("id");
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
        // Verified and visible only after the trial tour, see passTrialTour. A guide who already works stays as is.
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
  return { ok: true, guide_id: guide.id, linked: !!app.user_id };
}

/** The last step: the trial tour went well, so the guide becomes Verified and visible. */
export async function passTrial(id: string) {
  const { data: g, error } = await supabaseAdmin.from("guides").select("id, name, user_id").eq("id", id).maybeSingle();
  if (error) throw new Error(error.message);
  if (!g) throw new Error("NOT_FOUND");
  // Without an account nobody would answer requests.
  if (!g.user_id) throw new Error("NO_ACCOUNT");
  const { data: done, error: e } = await supabaseAdmin
    .from("guides").update({ verified: true, published: true }).eq("id", g.id).eq("verified", false).eq("licensed", true).eq("identity_verified", true).select("id");
  if (e) throw new Error(e.message);
  if (!done?.length) throw new Error("NOT_CHANGED");

  // The guide is already visible, so a letter that fails must not look like a failed decision.
  try {
    const locale = await applicantLocale(g.user_id);
    await createNotification(supabaseAdmin, {
      userId: g.user_id, type: "guide_application_status", title: T.verified[locale], body: T.verifiedText[locale], link: "/guide",
    });
    const { data: who } = await supabaseAdmin.auth.admin.getUserById(g.user_id);
    if (who?.user?.email) {
      await enqueueTransactionalEmail({
        supabase: supabaseAdmin,
        templateName: "guide-application-status",
        recipientEmail: who.user.email,
        templateData: { fullName: g.name, status: "verified", portalUrl: `${APP_BASE_URL}/guide`, locale },
        idempotencyKey: `guide-verified-${g.id}`,
      });
    }
  } catch (x) { console.error("verified letter failed", x); }
  return { ok: true };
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

/** Asks the applicant for the certificate, at most once a day. */
export async function askCertificate(id: string) {
  const app = await applicationOf(id);
  if (app.status !== "pending") throw new Error("NOT_CHANGED");
  if (!app.user_id) throw new Error("NO_ACCOUNT");
  const { data: recent } = await supabaseAdmin
    .from("notifications").select("id").eq("type", "guide_application_status").eq("entity_id", app.id).eq("link", CERTIFICATE_LINK)
    .gt("created_at", ago(ASK_EVERY_MS)).limit(1);
  if (recent?.length) throw new Error("TOO_SOON");
  const locale = await applicantLocale(app.user_id);
  const { error } = await supabaseAdmin.from("notifications").insert({
    user_id: app.user_id,
    type: "guide_application_status",
    entity_id: app.id,
    entity_type: "guide_application",
    title: T.certificate[locale],
    body: T.certificateText[locale],
    link: CERTIFICATE_LINK,
    category: "system",
  });
  if (error) throw new Error(error.message);
  let email = false;
  if (app.email) {
    email = await enqueueTransactionalEmail({
      supabase: supabaseAdmin,
      templateName: "guide-application-status",
      recipientEmail: app.email,
      templateData: { fullName: app.full_name, status: "certificate", portalUrl: `${APP_BASE_URL}${CERTIFICATE_LINK}`, locale },
      idempotencyKey: `guide-app-certificate-${app.id}-${Date.now()}`,
    });
  }
  return { ok: true, email };
}

/** Letter and notification about the decision. */
export async function tellApplicant(id: string, status: "approved" | "rejected") {
  const { data: app } = await supabaseAdmin
    .from("guide_applications")
    .select("id, full_name, email, user_id")
    .eq("id", id)
    .maybeSingle();
  if (!app?.email) return { ok: false };

  const { data: profile } = app.user_id
    ? await supabaseAdmin.from("profiles").select("locale").eq("id", app.user_id).maybeSingle()
    : { data: null };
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
        locale: localeOf(profile?.locale),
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
      title: status === "approved" ? "Your guide application was approved" : "Your guide application was not approved",
      body: status === "approved"
        ? "The trial tour is next. We will write to you in the chat to agree on a day."
        : "Thanks for applying. See details in your account.",
      icon: status === "approved" ? "🎉" : "ℹ️",
      link: status === "approved" ? "/guide" : "/become-a-guide",
    });
  }

  return { ok: true };
}

/** The admin has found the guide in the registry. Only a waiting application with a file can be confirmed. */
export async function confirmCertificate(id: string, value: boolean) {
  const { data, error } = await supabaseAdmin
    .from("guide_applications").update({ certificate_confirmed: value }).eq("id", id).neq("status", "approved").eq("has_certificate", true).not("certificate_url", "is", null).select("id");
  if (error) throw new Error(error.message);
  if (!data?.length) throw new Error("NOT_CHANGED");
}

async function link(value: string | null, bucket = PHOTOS): Promise<string | null> {
  const path = value && privatePath(value, bucket);
  if (!path) return value;
  return (await supabaseAdmin.storage.from(bucket).createSignedUrl(path, 3600)).data?.signedUrl ?? value;
}

/** Applications and guides before the trial tour, for the app. Links open for an hour. */
export async function listForApp() {
  const [apps, trials] = await Promise.all([
    supabaseAdmin.from("guide_applications")
      .select("id, full_name, email, phone, city, languages, language_tests, experience_years, about, status, created_at, user_id, portrait_url, id_document_url, has_certificate, certificate_url, certificate_confirmed")
      .order("created_at", { ascending: false }).limit(200),
    supabaseAdmin.from("guides").select("id, name, photo_url, user_id").eq("licensed", true).eq("identity_verified", true).eq("verified", false).order("name"),
  ]);
  if (apps.error) throw new Error(apps.error.message);
  if (trials.error) throw new Error(trials.error.message);
  const applications = await Promise.all(apps.data.map(async (a) => ({
    ...a, portrait_url: await link(a.portrait_url), id_document_url: await link(a.id_document_url), certificate_url: await link(a.certificate_url),
  })));
  return { applications, trials: trials.data };
}
