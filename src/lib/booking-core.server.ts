/**
 * Shared booking-creation logic — the single source of truth for both:
 *   • the TanStack server function (`createBooking` in booking.functions.ts, used by the web app)
 *   • the Supabase Edge Function (`create-booking`, used by the mobile app via functions.invoke)
 *
 * Any change to booking pricing, validation, status, or side-effects (emails,
 * telegram, notifications, google mirror) MUST be made here so both callers
 * stay in lockstep.
 */
import { z } from "zod";
import { languagePct, readFeeRate, travellerPrice } from "@/lib/price";
import { supabaseAdmin } from "@/integrations/supabase/client.server";
import { enqueueTransactionalEmail } from "@/lib/email/enqueue.server";
import { normalizeLocale } from "@/lib/email-templates/_i18n";
import { bookingDetailsText, sendTelegramMessage } from "@/lib/telegram-notifications.server";
import { createNotification } from "@/lib/notifications.server";
import { mirrorBookingToGoogle } from "@/lib/google-calendar.server";
import { tashkent } from "@/lib/guide-trip.server";
import { maskContacts } from "@/lib/mask-contacts";
import { findOwnSlot, isDate, isPublicGuide, loadGuideTime, todayTashkent } from "@/lib/slot-rules.server";

const APP_BASE_URL = "https://hamrohim.com";

/**
 * The mobile app still sends duration, contacts and payment method. They are accepted and ignored:
 * the server takes them from the tour and the account.
 */
export const bookingSchema = z
  .object({
    tour_id: z.string().uuid(),
    slot_id: z.string().uuid().nullable().optional(),
    date: z.string().refine(isDate, "Invalid date"),
    start_time: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/).optional(),
    duration_minutes: z.number().int().min(30).max(720).optional(),
    adults: z.number().int().min(1).max(50),
    children: z.number().int().min(0).max(50).default(0),
    // Client-chosen pricing mode. Optional — if the tour has exactly one mode
    // enabled, server picks it automatically.
    pricing_mode: z.enum(["fixed", "per_person", "by_group"]).optional(),
    // Legacy field, ignored by the new pricing engine.
    group_category: z.enum(["private", "small", "group", "large"]).nullable().optional(),
    language: z.string().min(1).max(40).optional(),
    customer_name: z.string().min(1).max(200),
    customer_email: z.string().email().optional().or(z.literal("")),
    customer_telegram_user_id: z.number().int().positive().optional(),
    customer_telegram_chat_id: z.number().int().optional(),
    customer_telegram_username: z.string().max(255).optional(),
    notes: z.string().max(2000).optional(),
    source: z.string().max(64).optional(),
    locale: z.enum(["ru", "uz", "en"]).optional(),
    payment_method: z.enum(["cash", "online"]).default("cash"),
    /** What the traveller saw. A different amount stops the booking instead of surprising them. */
    expected_total: z.number().int().nonnegative().optional(),
    offer_version: z.string().min(1).max(40),
    offer_accepted: z.literal(true),
  });

export type BookingInput = z.infer<typeof bookingSchema>;

export type PricingMode = "fixed" | "per_person" | "by_group";
export type GroupTier = { min: number; max: number; price: number };

type TourPricingFields = {
  pricing_modes: string[] | null;
  fixed_price: number | null;
  fixed_max_guests: number | null;
  per_person_price: number | null;
  group_tiers: GroupTier[] | null;
  max_guests: number | null;
  // Legacy fallback
  pricing_mode?: string | null;
  group_prices?: Record<string, number> | null;
  price_from?: number | null;
};

const LEGACY_GROUP_MAX: Record<string, number> = {
  private: 2, small: 6, group: 12, large: 25,
};

/**
 * Normalize a tour's pricing configuration, applying legacy backfill so tours
 * that haven't been re-saved still work.
 */
export function readTourPricing(tour: TourPricingFields): {
  available_modes: PricingMode[];
  fixed_price: number | null;
  fixed_max_guests: number | null;
  per_person_price: number | null;
  group_tiers: GroupTier[];
  max_guests: number | null;
} {
  const declared = Array.isArray(tour.pricing_modes) ? tour.pricing_modes : [];
  const modes = declared.filter((m): m is PricingMode =>
    m === "fixed" || m === "per_person" || m === "by_group",
  );

  let fixedPrice = tour.fixed_price != null ? Number(tour.fixed_price) : null;
  const fixedMaxGuests = tour.fixed_max_guests != null ? Number(tour.fixed_max_guests) : null;
  let perPerson = tour.per_person_price != null ? Number(tour.per_person_price) : null;
  let tiers: GroupTier[] = Array.isArray(tour.group_tiers)
    ? tour.group_tiers.map((t) => ({
        min: Number(t.min), max: Number(t.max), price: Number(t.price),
      }))
    : [];
  let maxGuests = tour.max_guests != null ? Number(tour.max_guests) : null;

  // Legacy fallback: if no modes declared, derive from old columns
  if (modes.length === 0) {
    const gp = (tour.group_prices ?? {}) as Record<string, number>;
    if (tour.pricing_mode === "by_group") {
      let prev = 0;
      for (const cat of ["private", "small", "group", "large"]) {
        const price = Number(gp[cat] ?? 0);
        if (price > 0) {
          tiers.push({ min: prev + 1, max: LEGACY_GROUP_MAX[cat], price });
          prev = LEGACY_GROUP_MAX[cat];
        }
      }
      if (tiers.length > 0) {
        modes.push("by_group");
        if (maxGuests == null) maxGuests = prev;
      }
    } else {
      const price = Number(gp.fixed ?? tour.price_from ?? 0);
      if (price > 0) {
        modes.push("fixed");
        fixedPrice = price;
      }
    }
  }

  return {
    available_modes: modes,
    fixed_price: fixedPrice,
    fixed_max_guests: fixedMaxGuests,
    per_person_price: perPerson,
    group_tiers: tiers,
    max_guests: maxGuests,
  };
}

/** Find the tier whose range contains `adults`. Returns null if none matches. */
export function findTier(tiers: GroupTier[], adults: number): GroupTier | null {
  return tiers.find((t) => adults >= t.min && adults <= t.max) ?? null;
}

/**
 * Compute the base price for a booking given the chosen mode. Throws with a
 * human-readable message on any pricing error. Also returns the resolved mode
 * (useful when caller omitted it and only one was available).
 */
export function computeBasePrice(
  pricing: ReturnType<typeof readTourPricing>,
  adults: number,
  chosenMode: PricingMode | undefined,
): { base_price: number; pricing_mode: PricingMode; resolved_tier: GroupTier | null } {
  if (pricing.available_modes.length === 0) {
    throw new Error("Tour price is not set.");
  }
  if (pricing.max_guests != null && adults > pricing.max_guests) {
    throw new Error(`This tour accepts up to ${pricing.max_guests} guests.`);
  }

  let mode: PricingMode;
  if (chosenMode) {
    if (!pricing.available_modes.includes(chosenMode)) {
      throw new Error("Selected pricing option is not available for this tour.");
    }
    mode = chosenMode;
  } else if (pricing.available_modes.length === 1) {
    mode = pricing.available_modes[0];
  } else {
    throw new Error("Please choose a pricing option.");
  }

  if (mode === "fixed") {
    if (!pricing.fixed_price || pricing.fixed_price <= 0) {
      throw new Error("Tour price is not set.");
    }
    if (pricing.fixed_max_guests != null && adults > pricing.fixed_max_guests) {
      throw new Error(
        `Fixed price is available for up to ${pricing.fixed_max_guests} guests. For a larger group, choose another pricing option.`,
      );
    }
    return { base_price: pricing.fixed_price, pricing_mode: mode, resolved_tier: null };
  }
  if (mode === "per_person") {
    if (!pricing.per_person_price || pricing.per_person_price <= 0) {
      throw new Error("Tour price is not set.");
    }
    return {
      base_price: Math.round(pricing.per_person_price * adults),
      pricing_mode: mode,
      resolved_tier: null,
    };
  }
  // by_group
  const tier = findTier(pricing.group_tiers, adults);
  if (!tier) {
    throw new Error("This group size is not offered for this tour.");
  }
  return { base_price: tier.price, pricing_mode: mode, resolved_tier: tier };
}

// Values allowed by the bookings_source_check constraint.
const SOURCES = ["web", "instagram", "facebook", "telegram", "whatsapp", "other", "mobile"];

const busyError = () => Object.assign(new Error("This time is already booked. Please choose another time."), { code: "TIME_CONFLICT" });

export type BookingCoreResult = { id: string; status: string };

export const quoteSchema = z.object({
  tour_id: z.string().uuid(),
  adults: z.number().int().min(1).max(50),
  children: z.number().int().min(0).max(50).default(0),
  pricing_mode: z.enum(["fixed", "per_person", "by_group"]).optional(),
  language: z.string().min(1).max(40).nullable().optional(),
});
export type QuoteInput = z.infer<typeof quoteSchema>;

export type PriceQuote = {
  base_price: number;
  language_multiplier_pct: number;
  subtotal: number;
  service_fee: number;
  service_fee_rate: number;
  total: number;
  currency: string;
  pricing_mode: PricingMode;
  available_modes: PricingMode[];
  resolved_tier: GroupTier | null;
  max_guests: number | null;
};

/**
 * Server-authoritative price quote — the exact same math createBookingCore
 * uses, without creating a booking.
 */
export async function quoteBookingCore(input: QuoteInput): Promise<PriceQuote> {
  const { data: tour, error: tourErr } = await supabaseAdmin
    .from("tours")
    .select(
      "id, price_from, pricing_mode, base_language, language_multipliers, group_prices, pricing_modes, fixed_price, fixed_max_guests, per_person_price, group_tiers, max_guests, published, guide_id",
    )
    .eq("id", input.tour_id)
    .maybeSingle();
  if (tourErr) throw new Error(tourErr.message);
  if (!tour || !(tour as any).published || !(await isPublicGuide((tour as any).guide_id))) throw new Error("Tour not available");

  const pricing = readTourPricing(tour as any);
  const { base_price, pricing_mode, resolved_tier } = computeBasePrice(
    pricing,
    input.adults,
    input.pricing_mode,
  );

  const lang = input.language ?? null;
  const mult = languagePct(tour as any, lang);

  const { data: sfSetting } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "hamroh_service_fee_rate")
    .maybeSingle();
  const effectiveServiceFeeRate = readFeeRate((sfSetting as any)?.value);
  const { subtotal, fee, total } = travellerPrice(base_price, mult, effectiveServiceFeeRate);

  return {
    base_price,
    language_multiplier_pct: mult,
    subtotal,
    service_fee: fee,
    service_fee_rate: effectiveServiceFeeRate,
    total,
    currency: "UZS",
    pricing_mode,
    available_modes: pricing.available_modes,
    resolved_tier,
    max_guests: pricing.max_guests,
  };
}

/**
 * Create a booking with full server-authoritative validation, pricing,
 * and side-effects. Callers MUST pass an already-resolved user id; guests are
 * refused. This function never trusts client-supplied user_id fields.
 *
 * Throws Error with a human-readable message on validation failure.
 * DB triggers handle: commission/payout math, slot reservation,
 * calendar event mirror.
 */
export async function createBookingCore(
  data: BookingInput,
  authedUserId: string | null,
): Promise<BookingCoreResult> {
  const clientLocale = normalizeLocale(data.locale);

  // The guide and the tourist only meet in the Hamroh chat, and a chat needs an account on both sides.
  if (!authedUserId) throw new Error("Please sign in to book a tour.");

  // Verify accepted offer version is the current one
  const { data: currentOffer, error: offerErr } = await supabaseAdmin
    .from("legal_offers")
    .select("version")
    .eq("is_current", true)
    .maybeSingle();
  if (offerErr) throw new Error(offerErr.message);
  if (!currentOffer || (currentOffer as any).version !== data.offer_version) {
    throw new Error(
      "The public offer has been updated. Please reload and accept the current version.",
    );
  }
  const offerAcceptedAtIso = new Date().toISOString();

  // Load tour authoritatively — never trust client-side price.
  const { data: tour, error: tourErr } = await supabaseAdmin
    .from("tours")
    .select(
      "id, guide_id, title, price_from, price_by_language, pricing_mode, base_language, language_multipliers, group_prices, pricing_modes, fixed_price, fixed_max_guests, per_person_price, group_tiers, max_guests, children_free_under, duration_hours, published",
    )
    .eq("id", data.tour_id)
    .maybeSingle();
  if (tourErr) throw new Error(tourErr.message);
  if (!tour || !tour.published || !(await isPublicGuide(tour.guide_id))) throw new Error("Tour not available");
  const startsAt = data.start_time ? tashkent(data.date, data.start_time) : null;
  if (data.date < todayTashkent() || (startsAt !== null && startsAt <= Date.now())) throw new Error("Tour date has already passed.");
  const minutes = Math.max(30, Math.round(Number(tour.duration_hours) * 60) || 120);
  const customerName = maskContacts(data.customer_name);
  const notes = maskContacts(data.notes ?? "");

  // Where to write to the traveller comes from the account, never from the request.
  const [{ data: account }, { data: telegram }] = await Promise.all([
    supabaseAdmin.auth.admin.getUserById(authedUserId),
    supabaseAdmin.from("telegram_accounts").select("email, telegram_user_id, telegram_chat_id, telegram_username").eq("user_id", authedUserId).maybeSingle(),
  ]);
  if (!account?.user) throw new Error("Please sign in to book a tour.");
  const authEmail = account.user.email && !account.user.email.endsWith("@telegram.hamrohim.com") ? account.user.email : null;
  const customerEmail = authEmail ?? telegram?.email ?? null;


  const pricing = readTourPricing(tour as any);
  const { base_price: basePrice, pricing_mode: resolvedMode, resolved_tier: resolvedTier } =
    computeBasePrice(pricing, data.adults, data.pricing_mode);

  const lang = data.language ?? null;
  const mult = languagePct(tour as any, lang);

  // Prevent guides from booking their own tour
  if (authedUserId) {
    const { data: guideOwner } = await supabaseAdmin
      .from("guides")
      .select("user_id")
      .eq("id", (tour as any).guide_id)
      .maybeSingle();
    if (guideOwner?.user_id && guideOwner.user_id === authedUserId) {
      throw new Error("You cannot book your own tour.");
    }
  }

  // Fetch current service fee rate from app_settings
  const { data: sfSetting } = await supabaseAdmin
    .from("app_settings")
    .select("value")
    .eq("key", "hamroh_service_fee_rate")
    .maybeSingle();
  const effectiveServiceFeeRate = readFeeRate((sfSetting as any)?.value);
  const { subtotal, fee, total } = travellerPrice(basePrice, mult, effectiveServiceFeeRate);
  if (data.expected_total != null && data.expected_total !== total) throw new Error(`PRICE_CHANGED: the price is now ${total}.`);

  const totalGuests = data.adults + data.children;
  const slotId = data.slot_id ? await findOwnSlot(data.slot_id, tour.guide_id, data.date, data.start_time) : null;
  const isInstant = !!slotId;
  const experienceLabel = data.language ? `${tour.title} (${data.language})` : tour.title;

  // Compute response deadline based on how soon the tour starts
  let expiresAt: string | null = null;
  if (!isInstant) {
    const rawTime = data.start_time ?? "12:00";
    const normalizedTime = rawTime.length >= 8 ? rawTime.slice(0, 8) : `${rawTime}:00`;
    const tourStart = new Date(`${data.date}T${normalizedTime}+05:00`);
    const hoursUntilTour = (tourStart.getTime() - Date.now()) / 3600000;
    let responseHours = 24;
    if (hoursUntilTour < 24) responseHours = 2;
    else if (hoursUntilTour < 48) responseHours = 12;
    const deadlineMs = Math.min(
      Date.now() + responseHours * 3600000,
      tourStart.getTime() - 30 * 60000,
    );
    expiresAt = new Date(Math.max(deadlineMs, Date.now() + 30 * 60000)).toISOString();
  }

  {
    const time = await loadGuideTime(tour.guide_id, data.date, data.date);
    const day = tashkent(data.date);
    // Without a start time the guide still picks one, so only a fully closed day is refused.
    const free = data.start_time
      ? time.isFree(data.date, data.start_time, minutes)
      : !time.closed.some(([s, e]) => Math.min(e, day + 86400000) - Math.max(s, day) >= 23 * 3600000);
    if (!free) throw busyError();
  }

  const insertPayload = {
    tour_id: tour.id,
    guide_id: tour.guide_id,
    slot_id: slotId,
    experience: experienceLabel,
    language: data.language ?? null,
    date: data.date,
    start_time: data.start_time ?? null,
    duration_minutes: minutes,
    guests: totalGuests,
    adults: data.adults,
    children: data.children,
    group_category: data.group_category ?? null,
    customer_name: customerName,
    customer_email: customerEmail,
    customer_telegram_user_id: telegram?.telegram_user_id ?? null,
    customer_telegram_chat_id: telegram?.telegram_chat_id ?? null,
    customer_telegram_username: telegram?.telegram_username ?? null,
    notes,
    tour_price: subtotal,
    total,
    payment_method: "cash",
    source: SOURCES.includes(data.source ?? "web") ? data.source ?? "web" : "other",
    user_id: authedUserId,
    status: isInstant ? "confirmed" : "pending",
    locale: clientLocale,
    expires_at: expiresAt,
    offer_version: data.offer_version,
    offer_accepted_at: offerAcceptedAtIso,
  };
  const { data: row, error } = await supabaseAdmin
    .from("bookings")
    .insert(insertPayload)
    .select("id, status")
    .single();
  if (error) {
    // The same check inside the database catches two people booking at once.
    if (/TIME_CONFLICT|TIME_BLOCKED/.test(error.message ?? "")) throw busyError();
    throw new Error(error.message);
  }

  // Fire-and-forget transactional emails / telegram notifications
  try {
    const { data: guide } = await supabaseAdmin
      .from("guides")
      .select("name, user_id, locale, notification_email")
      .eq("id", tour.guide_id)
      .maybeSingle();

    const guideName = guide?.name ?? undefined;
    const guideLocale = normalizeLocale(guide?.locale);
    const status = (row.status as "confirmed" | "pending") ?? "pending";

    if (customerEmail) {
      await enqueueTransactionalEmail({
        supabase: supabaseAdmin,
        templateName: "booking-confirmation-client",
        recipientEmail: customerEmail,
        templateData: {
          customerName,
          guideName,
          experience: experienceLabel,
          date: data.date,
          startTime: data.start_time,
          guests: totalGuests,
          total,
          bookingUrl: `${APP_BASE_URL}/my-bookings`,
          status,
          locale: clientLocale,
        },
        idempotencyKey: `booking-client-${row.id}`,
      });
    }

    await sendTelegramMessage(
      telegram?.telegram_chat_id ?? null,
      bookingDetailsText({
        title: status === "confirmed" ? "Booking confirmed" : "Booking request received",
        guideName,
        experience: experienceLabel,
        date: data.date,
        startTime: data.start_time,
        guests: totalGuests,
        status,
        url: `${APP_BASE_URL}/my-bookings`,
      }),
    );

    if (authedUserId) {
      await createNotification(supabaseAdmin, {
        userId: authedUserId,
        type: "booking_status",
        entityId: row.id,
        entityType: "booking",
        title: status === "confirmed" ? "Booking confirmed" : "Booking request sent",
        body: guideName ? `${experienceLabel}, ${guideName}` : experienceLabel,
        icon: status === "confirmed" ? "✅" : "📅",
        link: `/my-bookings`,
      });
    }

    if (guide?.user_id) {
      let guideEmail: string | null | undefined = (guide as any).notification_email;
      if (!guideEmail) {
        const { data: guideUser } = await supabaseAdmin.auth.admin.getUserById(guide.user_id);
        guideEmail = guideUser?.user?.email ?? null;
      }
      if (guideEmail) {
        await enqueueTransactionalEmail({
          supabase: supabaseAdmin,
          templateName: "booking-new-guide",
          recipientEmail: guideEmail,
          templateData: {
            guideName,
            customerName,
            experience: experienceLabel,
            date: data.date,
            startTime: data.start_time,
            guests: totalGuests,
            // The guide works with their own price, without the service fee.
            total: subtotal,
            notes,
            bookingUrl: `${APP_BASE_URL}/guide`,
            status,
            locale: guideLocale,
          },
          idempotencyKey: `booking-guide-${row.id}`,
        });
      }
      const { data: guideTelegram } = await supabaseAdmin
        .from("telegram_accounts")
        .select("telegram_chat_id")
        .eq("user_id", guide.user_id)
        .maybeSingle();
      await sendTelegramMessage(
        guideTelegram?.telegram_chat_id,
        bookingDetailsText({
          title: "New booking request",
          customerName,
          experience: experienceLabel,
          date: data.date,
          startTime: data.start_time,
          guests: totalGuests,
          status,
          url: `${APP_BASE_URL}/guide`,
        }),
      );

      await createNotification(supabaseAdmin, {
        userId: guide.user_id,
        type: "booking_new",
        entityId: row.id,
        entityType: "booking",
        title: status === "confirmed" ? "New booking" : "New booking request",
        body: `${customerName} — ${experienceLabel}`,
        icon: "📅",
        link: `/guide`,
      });
    }
  } catch (e) {
    console.error("Booking email enqueue failed", e);
  }

  // Mirror confirmed bookings to Google Calendar (best-effort)
  try {
    if ((row.status as string) === "confirmed") {
      await mirrorBookingToGoogle(row.id);
    }
  } catch (e) {
    console.error("[booking] google mirror failed", e);
  }

  return row as BookingCoreResult;
}
