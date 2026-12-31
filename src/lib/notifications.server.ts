import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * In-app notifications helper.
 *
 * Inserts a row into `public.notifications`. Called from server-side code
 * alongside email + Telegram sends so the mobile app + web bell can surface
 * the same event.
 *
 * Contract for mobile deep-links:
 *  - `entity_type` + `entity_id` are the source of truth for routing.
 *  - For every `booking_*` type AND `chat_message`, `entity_id` MUST be the
 *    `bookings.id` (never slot_id, never message_id). Mobile opens
 *    MyBookings by that id. `chat_message` also uses `booking` as entity;
 *    when a dedicated chat screen ships the same deep-link opens the chat
 *    without any schema change.
 *  - `link` is a web URL for the web bell/banner; mobile can ignore it.
 */

export type NotificationType =
  | "booking_new"                    // client booked → notify guide
  | "booking_status"                 // guide confirmed / declined / completed
  | "booking_proposal"               // guide proposed a new time
  | "booking_cancelled_by_client"    // client cancelled → notify guide
  | "booking_proposal_response"      // client accepted / declined proposal
  | "booking_reminder"               // 24h before start
  | "chat_message"                   // unread booking chat message
  | "statement"                      // monthly settlement → notify guide
  | "tour_status"                    // tour published / sent back → notify guide
  | "guide_application_admin"        // new application to review
  | "guide_application_status";      // approved / rejected

export type EntityType = "booking" | "guide_application" | "booking_message";

export interface NotificationInput {
  userId: string;                    // recipient
  type: NotificationType;
  entityId?: string | null;
  entityType?: EntityType | null;
  title: string;
  body?: string | null;
  icon?: string | null;
  link?: string | null;
  category?: string | null;
}

type Loc = "en" | "ru" | "uz";
/** Callers write English; the recipient reads the language of the profile. */
const TEXT: Record<string, { ru: string; uz: string }> = {
  "Booking request sent": { ru: "Заявка отправлена гиду", uz: "Sörov gidga yuborildi" },
  "Booking confirmed": { ru: "Гид подтвердил бронь", uz: "Gid bronni tasdiqladi" },
  "Booking declined": { ru: "Гид не сможет провести тур", uz: "Gid turni ötkaza olmaydi" },
  "Booking cancelled": { ru: "Бронь отменена", uz: "Bron bekor qilindi" },
  "New booking": { ru: "Новая бронь", uz: "Yangi bron" },
  "New booking request": { ru: "Новая заявка", uz: "Yangi sörov" },
  "Guide proposed a new time": { ru: "Гид предлагает другое время", uz: "Gid boşqa vaqt taklif qilmoqda" },
  "Booking cancelled by client": { ru: "Турист отменил бронь", uz: "Turist bronni bekor qildi" },
  "Client accepted proposed time": { ru: "Турист согласился на новое время", uz: "Turist yangi vaqtga rozi böldi" },
  "Client declined proposed time": { ru: "Туристу не подошло новое время", uz: "Yangi vaqt turistga töğri kelmadi" },
  "Client declined proposed time, request closed": { ru: "Туристу не подошло новое время, заявка закрыта", uz: "Yangi vaqt turistga töğri kelmadi, sörov yopildi" },
  "Your guide application was approved": { ru: "Ваша анкета принята", uz: "Arizangiz qabul qilindi" },
  "Your guide application was not approved": { ru: "Анкета не принята", uz: "Ariza qabul qilinmadi" },
  "Welcome aboard — open the guide portal to finish your profile.": { ru: "Добро пожаловать. Откройте кабинет гида и добавьте первый тур.", uz: "Xuş kelibsiz. Kabinetingizni oçib, birinçi turingizni qöşing." },
  "You are a Verified guide. Add your first tour, travellers will see you once we approve it.": { ru: "Вы проверенный гид. Добавьте первый тур, после его одобрения туристы увидят вас.", uz: "Siz tekşirilgan gidsiz. Birinçi turingizni qöşing, tasdiqlangaç sayyohlar sizni köradi." },
  "Thanks for applying. See details in your account.": { ru: "Спасибо за заявку. Подробности в вашем аккаунте.", uz: "Arizangiz uçun rahmat. Batafsil akkauntingizda." },
  "Tour tomorrow": { ru: "Завтра тур", uz: "Ertaga tur" },
  "New guide application": { ru: "Новая анкета гида", uz: "Yangi gid arizasi" },
};

async function localesOf(supabase: SupabaseClient, ids: string[]): Promise<Map<string, Loc>> {
  const { data } = await supabase.from("profiles").select("id, locale").in("id", ids);
  return new Map((data ?? []).map((p) => [p.id as string, (p.locale === "ru" || p.locale === "uz" ? p.locale : "en") as Loc]));
}
const say = (text: string, l: Loc = "en") => {
  const t = text.replace(/ \([A-Z][a-z]+\)(?=, | — |$)/, "");
  return l === "en" ? t : TEXT[t]?.[l] ?? t;
};

/**
 * Best-effort insert. Never throws — notifications must not break the primary
 * flow (booking creation, status update, etc.). Errors are logged only.
 */
export async function createNotification(
  supabase: SupabaseClient,
  input: NotificationInput,
): Promise<void> {
  if (!input.userId) return;
  try {
    const loc = (await localesOf(supabase, [input.userId])).get(input.userId);
    const { error } = await supabase.from("notifications").insert({
      user_id: input.userId,
      type: input.type,
      entity_id: input.entityId ?? null,
      entity_type: input.entityType ?? null,
      title: say(input.title, loc),
      body: input.body ? say(input.body, loc) : null,
      icon: input.icon ?? null,
      link: input.link ?? null,
      category: input.category ?? categoryFor(input.type),
    });
    if (error) console.error("createNotification failed", input.type, error);
  } catch (e) {
    console.error("createNotification threw", input.type, e);
  }
}

function categoryFor(type: NotificationType): string {
  if (type.startsWith("booking_") || type === "chat_message") return "bookings";
  if (type.startsWith("guide_application")) return "system";
  return "system";
}

/** Convenience: fan out one notification to many recipients. */
export async function createNotifications(
  supabase: SupabaseClient,
  userIds: string[],
  input: Omit<NotificationInput, "userId">,
): Promise<void> {
  const uniq = Array.from(new Set(userIds.filter(Boolean)));
  if (uniq.length === 0) return;
  try {
    const locs = await localesOf(supabase, uniq);
    const { error } = await supabase.from("notifications").insert(
      uniq.map((uid) => ({
        user_id: uid,
        type: input.type,
        entity_id: input.entityId ?? null,
        entity_type: input.entityType ?? null,
        title: say(input.title, locs.get(uid)),
        body: input.body ? say(input.body, locs.get(uid)) : null,
        icon: input.icon ?? null,
        link: input.link ?? null,
        category: input.category ?? categoryFor(input.type),
      })),
    );
    if (error) console.error("createNotifications failed", input.type, error);
  } catch (e) {
    console.error("createNotifications threw", input.type, e);
  }
}
