import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createNotification } from "@/lib/notifications.server";
import { bookingTitle } from "@/lib/booking-pdf-i18n";
import { dayTime, emailGuide } from "@/lib/email/notice.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";

/* Admin desk: reminders to guides, decisions on guide applications. */

const APP_BASE_URL = "https://hamrohim.com";
const REMIND_EVERY_MS = 2 * 3600_000;
const ASK_EVERY_MS = 24 * 3600_000;
/** The link doubles as a marker: it tells a certificate request from other application notices. */
const CERTIFICATE_LINK = "/become-a-guide?certificate=1";
const PHOTOS = "guide-application-photos";
const VIDEOS = "guide-application-videos";
const PUBLIC_BUCKET = "guide-photos";

type Locale = "ru" | "uz" | "en";
const localeOf = (l: string | null | undefined): Locale => (l === "uz" || l === "en" ? l : "ru");
/** An application has no language of its own, the account does. */
async function applicantLocale(userId: string | null): Promise<Locale> {
  if (!userId) return "ru";
  const { data } = await supabaseAdmin.from("profiles").select("locale").eq("id", userId).maybeSingle();
  return localeOf(data?.locale);
}
const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const T = {
  remind: { ru: "Турист ждёт ответа", uz: "Sayyoh javob kutmoqda", en: "A traveller is waiting for your answer" },
  cancelled: { ru: "Hamroh отменил бронь", uz: "Hamroh bronni bekor qildi", en: "Hamroh cancelled a booking" },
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

async function assertAdmin(userId: string) {
  const { data: isAdmin } = await supabaseAdmin.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (!isAdmin) throw new Error("Forbidden");
}

async function bookingWithGuide(id: string) {
  const { data, error } = await supabaseAdmin
    .from("bookings")
    .select("id, status, date, start_time, guests, experience, customer_name, cancellation_reason, guides(name, user_id, locale)")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) throw new Error("NOT_FOUND");
  return { ...data, guide: data.guides as unknown as { name: string; user_id: string | null; locale: string | null } | null };
}

/** Until when each guide pays no commission: the column is closed for direct reading. */
export const adminFreePeriods = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const { data, error } = await supabaseAdmin.from("guides").select("id, commission_free_until");
    if (error) throw new Error(error.message);
    return data;
  });

/** All bookings with the travellers' contacts. Only the admin gets them, and only through the server. */
export const adminListBookings = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const page = (from: number) => supabaseAdmin.from("bookings")
      .select("*, guides(name, slug), tours(title, title_ru, title_uz, title_en, cover_url)")
      .order("created_at", { ascending: false }).order("id").range(from, from + 999);
    const out: NonNullable<Awaited<ReturnType<typeof page>>["data"]> = [];
    for (;;) {
      const { data, error } = await page(out.length);
      if (error) throw new Error(error.message);
      out.push(...(data ?? []));
      if ((data?.length ?? 0) < 1000) return out;
    }
  });

/** What was already asked recently, so the buttons stay switched off after a reload. */
export const adminRecentRequests = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await assertAdmin(context.userId);
    const [reminders, asked] = await Promise.all([
      supabaseAdmin.from("notifications").select("entity_id, user_id").eq("type", "booking_reminder").gt("created_at", ago(REMIND_EVERY_MS)),
      supabaseAdmin.from("notifications").select("entity_id").eq("type", "guide_application_status").eq("link", CERTIFICATE_LINK).gt("created_at", ago(ASK_EVERY_MS)),
    ]);
    const ids = [...new Set((reminders.data ?? []).map((r) => r.entity_id).filter((x): x is string => !!x))];
    let reminded: string[] = [];
    if (ids.length) {
      // Travellers get "booking_reminder" too, only the ones addressed to the guide count.
      const { data } = await supabaseAdmin.from("bookings").select("id, guides(user_id)").in("id", ids);
      const guideOf = new Map((data ?? []).map((b) => [b.id, (b.guides as unknown as { user_id: string | null } | null)?.user_id]));
      reminded = (reminders.data ?? []).filter((r) => r.entity_id && guideOf.get(r.entity_id) === r.user_id).map((r) => r.entity_id as string);
    }
    return { reminded, asked: (asked.data ?? []).map((a) => a.entity_id).filter((x): x is string => !!x) };
  });

/** Reminds the guide about an unanswered request, at most once per two hours per booking. */
export const remindGuideAboutBooking = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const b = await bookingWithGuide(data.id);
    if (b.status !== "pending") throw new Error("NOT_CHANGED");
    const guide = b.guide;
    if (!guide?.user_id) throw new Error("NO_ACCOUNT");

    const { data: recent, error: recentErr } = await supabaseAdmin
      .from("notifications")
      .select("id")
      .eq("type", "booking_reminder")
      .eq("entity_id", b.id)
      .eq("user_id", guide.user_id)
      .gt("created_at", ago(REMIND_EVERY_MS))
      .limit(1);
    if (recentErr) throw new Error(recentErr.message);
    if (recent?.length) throw new Error("TOO_SOON");

    const title = T.remind[localeOf(guide.locale)];
    // Inserted directly: if this row is not saved, the two hour limit would not hold.
    const { error } = await supabaseAdmin.from("notifications").insert({
      user_id: guide.user_id,
      type: "booking_reminder",
      entity_id: b.id,
      entity_type: "booking",
      title,
      body: `${bookingTitle(b.experience, localeOf(guide.locale))}, ${b.customer_name}`,
      link: "/guide?view=requests",
      category: "bookings",
    });
    if (error) throw new Error(error.message);

    const email = await emailGuide(guide.user_id, {
      title,
      lines: [b.experience, dayTime(b.date, b.start_time), b.customer_name],
      url: `${APP_BASE_URL}/guide?view=requests`,
      locale: localeOf(guide.locale),
      key: `booking-remind-${b.id}-${Date.now()}`,
    });
    return { ok: true, email };
  });

/** updateBookingStatus tells only the traveller. After an admin cancels, the guide hears about it here, once. */
export const tellGuideBookingCancelled = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid() }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const b = await bookingWithGuide(data.id);
    const guide = b.guide;
    if (b.status !== "cancelled" || !guide?.user_id) return { ok: false };
    const { data: told } = await supabaseAdmin
      .from("notifications").select("id").eq("type", "booking_status").eq("entity_id", b.id).eq("user_id", guide.user_id)
      .gt("created_at", ago(REMIND_EVERY_MS)).limit(1);
    if (told?.length) return { ok: true };
    const title = T.cancelled[localeOf(guide.locale)];
    await createNotification(supabaseAdmin, {
      userId: guide.user_id,
      type: "booking_status",
      entityId: b.id,
      entityType: "booking",
      title,
      body: [bookingTitle(b.experience, localeOf(guide.locale)), b.cancellation_reason].filter(Boolean).join(". "),
      link: "/guide?view=requests",
    });
    await emailGuide(guide.user_id, {
      title,
      lines: [b.experience, dayTime(b.date, b.start_time), b.customer_name, b.cancellation_reason],
      url: `${APP_BASE_URL}/guide?view=requests`,
      locale: localeOf(guide.locale),
      key: `booking-cancelled-guide-${b.id}`,
    });
    return { ok: true };
  });

/* ---- guide applications ---- */

const idInput = z.object({ id: z.string().uuid() });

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
export const acceptGuideApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idInput.parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const app = await applicationOf(data.id);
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
  });

/** The last step: the trial tour went well, so the guide becomes Verified and visible. */
export const passTrialTour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idInput.parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const { data: g, error } = await supabaseAdmin.from("guides").select("id, name, user_id").eq("id", data.id).maybeSingle();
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
  });

/** Declines an application. There is no column for the reason, so it travels in the messages. */
export const declineGuideApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const app = await applicationOf(data.id);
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
        body: data.reason,
        link: "/become-a-guide",
      });
    }
    let email = false;
    if (app.email) {
      email = await enqueueTransactionalEmail({
        supabase: supabaseAdmin,
        templateName: "guide-application-status",
        recipientEmail: app.email,
        templateData: { fullName: app.full_name, status: "rejected", reason: data.reason, portalUrl: `${APP_BASE_URL}/become-a-guide`, locale },
        idempotencyKey: `guide-app-status-${app.id}-rejected-${Date.now()}`,
      });
    }
    return { ok: true, email };
  });

/** Asks the applicant for the certificate, at most once a day. */
export const askGuideCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idInput.parse(input))
  .handler(async ({ context, data }) => {
    await assertAdmin(context.userId);
    const app = await applicationOf(data.id);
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
  });

/** The applicant's own unfinished application: does it still need a certificate? */
async function myPending(userId: string) {
  const { data, error } = await supabaseAdmin
    .from("guide_applications").select("id, certificate_url").eq("user_id", userId).eq("status", "pending")
    .order("created_at", { ascending: false }).limit(1).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

const MY_FILE = z.string().max(400).regex(/^applications\/[\w.-]+$/);

/** The applicant's own application while it waits, to be corrected. */
export const getMyApplication = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const mine = await myPending(context.userId);
    if (!mine) return null;
    const { data: a, error } = await supabaseAdmin
      .from("guide_applications").select("full_name, phone, about, experience_years, city_ids, category_ids, languages, language_tests, portrait_url, id_document_url, certificate_url")
      .eq("id", mine.id).single();
    if (error) throw new Error(error.message);
    const path = a.portrait_url?.replace(new RegExp(`^.*/${PHOTOS}/`), "").split("?")[0];
    const photo = path ? (await supabaseAdmin.storage.from(PHOTOS).createSignedUrl(decodeURIComponent(path), 3600)).data?.signedUrl ?? "" : "";
    const tests = z.array(z.object({ language: z.string(), level: z.string().catch(""), transcript: z.string().catch(""), feedback: z.string().catch(""), skipped: z.boolean().optional().catch(undefined) })).catch([]).parse(a.language_tests);
    return { name: a.full_name, phone: a.phone, about: a.about, years: a.experience_years, cities: a.city_ids, topics: a.category_ids, langs: a.languages, tests, photo, hasPhoto: !!a.portrait_url, id: !!a.id_document_url, paper: !!a.certificate_url };
  });

/** Corrects the applicant's own application. Only while nobody has decided on it; files not sent stay as they were. */
export const updateMyApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({
    name: z.string().trim().min(2).max(80), phone: z.string().trim().min(9).max(20), about: z.string().trim().min(20).max(1000), years: z.number().int().min(0).max(50),
    cities: z.array(z.string().uuid()).min(1).max(30), topics: z.array(z.string().uuid()).min(1).max(3), langs: z.array(z.string().max(40)).min(1).max(20),
    tests: z.array(z.object({ language: z.string().max(40), level: z.string().max(20), transcript: z.string().max(5000), feedback: z.string().max(3000), skipped: z.boolean().optional() })).max(20),
    portrait: MY_FILE.optional(), id: MY_FILE.optional(), paper: MY_FILE.optional(),
  }).parse(input))
  .handler(async ({ context, data }) => {
    const app = await myPending(context.userId);
    if (!app) throw new Error("NOT_FOUND");
    const [cities, topics] = await Promise.all([supabaseAdmin.from("cities").select("id, name").in("id", data.cities), supabaseAdmin.from("categories").select("id, name").in("id", data.topics)]);
    if (cities.error || topics.error) throw new Error((cities.error ?? topics.error)!.message);
    const city = cities.data.find((c) => c.id === data.cities[0]);
    if (!city || !topics.data.length) throw new Error("NOT_FOUND");
    const { data: changed, error } = await supabaseAdmin.from("guide_applications").update({
      full_name: data.name, phone: data.phone, about: data.about, experience_years: data.years,
      city: city.name, city_ids: data.cities, category_ids: data.topics, specialization: topics.data.map((c) => c.name).join(", "),
      languages: data.langs, language_tests: data.tests.filter((x) => data.langs.includes(x.language)),
      ...(data.portrait ? { portrait_url: supabaseAdmin.storage.from(PHOTOS).getPublicUrl(data.portrait).data.publicUrl } : {}), ...(data.id ? { id_document_url: data.id } : {}),
      ...(data.paper ? { certificate_url: data.paper, has_certificate: true, certificate_confirmed: false } : {}),
    }).eq("id", app.id).eq("user_id", context.userId).eq("status", "pending").select("id");
    if (error) throw new Error(error.message);
    if (!changed?.length) throw new Error("NOT_FOUND");
    return { ok: true };
  });

export const getMyCertificateState = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    const app = await myPending(context.userId);
    return { pending: !!app, sent: !!app?.certificate_url };
  });

/** Adds a certificate file, already uploaded to the applications folder, to the signed-in applicant's own application. */
export const addMyCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ path: z.string().max(300).regex(/^applications\/[\w-]+\.(pdf|jpe?g|png|webp|heic)$/i) }).parse(input))
  .handler(async ({ context, data }) => {
    const app = await myPending(context.userId);
    if (!app) throw new Error("NOT_FOUND");
    const { data: changed, error } = await supabaseAdmin
      .from("guide_applications")
      .update({ has_certificate: true, certificate_url: data.path, certificate_confirmed: false })
      .eq("id", app.id).eq("status", "pending").select("id");
    if (error) throw new Error(error.message);
    if (!changed?.length) throw new Error("NOT_FOUND");
    return { ok: true };
  });
