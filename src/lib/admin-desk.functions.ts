import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { createNotification } from "@/lib/notifications.server";
import { bookingTitle } from "@/lib/booking-pdf-i18n";
import { dayTime, emailGuide } from "@/lib/email/notice.server";
import { acceptApplication, askCertificate, CERTIFICATE_LINK, declineApplication, localeOf, passTrial, PHOTOS, type Locale } from "@/lib/guide-decisions.server";

/* Admin desk: reminders to guides, decisions on guide applications. */

const APP_BASE_URL = "https://hamrohim.com";
const REMIND_EVERY_MS = 2 * 3600_000;

const ago = (ms: number) => new Date(Date.now() - ms).toISOString();

const T = {
  remind: { ru: "Турист ждёт ответа", uz: "Sayyoh javob kutmoqda", en: "A traveller is waiting for your answer" },
  cancelled: { ru: "Hamroh отменил бронь", uz: "Hamroh bronni bekor qildi", en: "Hamroh cancelled a booking" },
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
      supabaseAdmin.from("notifications").select("entity_id").eq("type", "guide_application_status").eq("link", CERTIFICATE_LINK).gt("created_at", ago(24 * 3600_000)),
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

export const acceptGuideApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idInput.parse(input))
  .handler(async ({ context, data }) => { await assertAdmin(context.userId); return acceptApplication(data.id); });

export const passTrialTour = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idInput.parse(input))
  .handler(async ({ context, data }) => { await assertAdmin(context.userId); return passTrial(data.id); });

export const declineGuideApplication = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => z.object({ id: z.string().uuid(), reason: z.string().trim().min(3).max(500) }).parse(input))
  .handler(async ({ context, data }) => { await assertAdmin(context.userId); return declineApplication(data.id, data.reason); });

export const askGuideCertificate = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input) => idInput.parse(input))
  .handler(async ({ context, data }) => { await assertAdmin(context.userId); return askCertificate(data.id); });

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
