/**
 * POST /api/public/hooks/delete-account
 * Auth: Bearer <supabase user JWT>.
 *
 * Deletes the caller's account per App Store requirement:
 *  0) Cancels what is still ahead: the traveller's own bookings (the guide is told)
 *     and, for a guide, the bookings of the guests (they are told).
 *  1) Removes the person's files, guide applications, suggested places and chat
 *     messages, then anonymizes bookings (keeps financial history, strips PII).
 *  2) If the caller is a guide — clears the profile, the tour texts, notes, calendar
 *     and review replies, unpublishes and detaches user_id. The name, tax details,
 *     bookings, payouts and statements stay for the accounts.
 *  3) Deletes personal rows (wishlists, reviews, push tokens, referrals,
 *     promo codes, notifications, AI threads, diaries, wallets, telegram
 *     links, feedback, roles, profile).
 *  4) Deletes the auth.users row via admin API.
 *
 * Response: { ok: true } | { error: string }
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { cancelAsClient } from "@/lib/cancel-booking.server";
import { updateBookingStatus } from "@/lib/guide-portal.functions";
import { tashkent } from "@/lib/guide-trip.server";
import { deleteAccountFiles } from "@/lib/account-files.server";

/** The database client reports a failure instead of throwing it. */
function must({ error }: { error: { message: string } | null }) {
  if (error) throw new Error(error.message);
}

const cors: Record<string, string> = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

export const Route = createFileRoute("/api/public/hooks/delete-account")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: cors }),
      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : "";
        if (!token) {
          return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });
        }

        const url = process.env.SUPABASE_URL;
        const pk = process.env.SUPABASE_PUBLISHABLE_KEY;
        const svc = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!url || !pk || !svc) {
          return Response.json({ error: "ServerMisconfigured" }, { status: 500, headers: cors });
        }

        // Validate caller.
        const asUser = createClient(url, pk, {
          auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
        });
        const { data: userRes, error: userErr } = await asUser.auth.getUser(token);
        if (userErr || !userRes?.user) {
          return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });
        }
        const userId = userRes.user.id;

        // Service role for cleanup + auth admin delete.
        const admin = createClient(url, svc, {
          auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
        });

        try {
          // 0) Nobody should wait for a tour of a person who has left.
          const { data: ownGuide, error: guideErr } = await admin.from("guides").select("id").eq("user_id", userId).maybeSingle();
          if (guideErr) throw new Error(guideErr.message);
          const ahead = async (column: "user_id" | "guide_id", id: string) => {
            const { data, error } = await admin.from("bookings").select("id, status, date, start_time").eq(column, id).in("status", ["pending", "confirmed"]);
            if (error) throw new Error(error.message);
            return (data ?? []).filter((b) => b.status === "pending" || tashkent(b.date, b.start_time ?? "23:59") > Date.now());
          };
          // A booking that has changed meanwhile must not stop the deletion.
          const settled = (e: unknown) => { if ((e as Error)?.message !== "NOT_CHANGED") throw e; };
          for (const b of await ahead("user_id", userId)) await cancelAsClient(b.id, userId).catch(settled);
          if (ownGuide) for (const b of await ahead("guide_id", ownGuide.id)) {
            await updateBookingStatus({ data: { id: b.id, status: b.status === "pending" ? "declined" : "cancelled" } }).catch(settled);
          }

          // 1) Files first: while the rows are in place, a failed deletion can be repeated.
          const { data: ownBookings, error: ownErr } = await admin.from("bookings").select("id").eq("user_id", userId);
          if (ownErr) throw new Error(ownErr.message);
          const columns = "id, portrait_url, video_url, photo_urls, id_document_url, certificate_url";
          const { data: applications, error: appsErr } = await admin.from("guide_applications").select(columns).eq("user_id", userId);
          if (appsErr) throw new Error(appsErr.message);
          const { email, email_confirmed_at } = userRes.user;
          if (email && email_confirmed_at) {
            const { data, error } = await admin.from("guide_applications").select(columns).is("user_id", null).eq("email", email);
            if (error) throw new Error(error.message);
            applications.push(...data);
          }
          await deleteAccountFiles(admin, { userId, guideId: ownGuide?.id ?? null, bookingIds: ownBookings.map((b) => b.id as string), applications });
          if (applications.length) must(await admin.from("guide_applications").delete().in("id", applications.map((a) => a.id)));
          must(await admin.from("place_suggestions").delete().eq("submitted_by", userId));
          must(await admin.from("booking_messages").delete().eq("sender_id", userId));

          // Anonymize bookings — keep financial history, strip PII.
          const { error: anonErr } = await admin
            .from("bookings")
            .update({
              user_id: null,
              customer_email: null,
              customer_telegram_user_id: null,
              customer_telegram_chat_id: null,
              customer_telegram_username: null,
              customer_name: "Deleted user",
              notes: "",
            })
            .eq("user_id", userId);
          if (anonErr) throw new Error(anonErr.message);

          // 2) If caller is a guide — clear the profile, unpublish and detach.
          if (ownGuide) {
            const gid = ownGuide.id as string;
            for (const table of [
              "guide_client_notes", "guide_ai_threads", "guide_google_calendar", "booking_google_events", "guide_posts",
              "calendar_events", "guide_time_blocks", "guide_availability_slots", "place_guides",
            ]) must(await admin.from(table).delete().eq("guide_id", gid));
            must(await admin.from("reviews").update({ guide_reply: null, guide_reply_at: null }).eq("guide_id", gid));

            // Tours keep only the name and the numbers: travellers see them in their history.
            const { data: tours, error: toursErr } = await admin.from("tours").select("*").eq("guide_id", gid);
            if (toursErr) throw new Error(toursErr.message);
            for (const t of tours ?? []) {
              const patch: Record<string, unknown> = { published: false, cover_url: null };
              for (const [k, v] of Object.entries(t)) {
                if (!/^(short_description|description_md|highlights|included|not_included|wear|meeting_point|end_point)(_|$)/.test(k) || v == null) continue;
                patch[k] = Array.isArray(v) ? [] : typeof v === "object" ? {} : "";
              }
              must(await admin.from("tours").update(patch).eq("id", t.id));
              must(await admin.from("tour_revisions").delete().eq("tour_id", t.id));
            }

            // The name and the tax details stay for the accounts.
            must(await admin
              .from("guides")
              .update({
                user_id: null, published: false, verified: false,
                notification_email: null, payout_details: null, payout_method: null,
                tagline: "", bio: "", specialties: [], verified_languages: {}, photo_url: null, cover_url: null,
                identity_verified: false, identity_phone: null, identity_passport_url: null, identity_submitted_at: null, identity_rejected_reason: null,
                intro_video_url: null, intro_video_verified: false, intro_video_submitted_at: null, intro_video_rejected_reason: null,
                licensed: false, license_url: null, licensed_at: null,
                voice_url: null, voice_pending_path: null, voice_submitted_at: null, voice_rejected_reason: null,
              })
              .eq("id", gid));
          }

          // 3) Delete personal rows (best-effort — ignore errors on
          //    optional/absent tables so one failure doesn't strand the user).
          const tablesByUser = [
            "wishlists",
            "wishlist_collections",
            "reviews",
            "push_tokens",
            "user_promo_codes",
            "user_referral_codes",
            "notifications",
            "notification_preferences",
            "ai_threads",
            "travel_diaries",
            "trip_plans",
            "support_messages",
            "trip_wallets",
            "trip_budgets",
            "wallet_expenses",
            "telegram_accounts",
            "telegram_link_codes",
            "city_suggestions",
            "newsletter_subscribers",
            "user_roles",
            "profiles",
          ];
          for (const table of tablesByUser) {
            try {
              await admin.from(table).delete().eq("user_id", userId);
            } catch (_e) {
              /* ignore — table may not have this exact column */
            }
          }

          // Referrals — both directions.
          try {
            await admin.from("user_referrals").delete().eq("referrer_user_id", userId);
          } catch (_e) {}
          try {
            await admin.from("user_referrals").delete().eq("referred_user_id", userId);
          } catch (_e) {}

          // Detach feedback/analytics/audit-style rows (keep for ops).
          try {
            await admin.from("feedback").update({ user_id: null }).eq("user_id", userId);
          } catch (_e) {}
          try {
            await admin.from("analytics_events").update({ user_id: null }).eq("user_id", userId);
          } catch (_e) {}

          // 4) Delete auth.users row.
          const { error: delErr } = await admin.auth.admin.deleteUser(userId);
          if (delErr) {
            return Response.json(
              { error: "AuthDeleteFailed", message: delErr.message },
              { status: 500, headers: cors },
            );
          }

          return Response.json({ ok: true }, { headers: cors });
        } catch (e: any) {
          console.error("delete-account failed", e);
          return Response.json(
            { error: "DeleteFailed", message: e?.message ?? String(e) },
            { status: 500, headers: cors },
          );
        }
      },
    },
  },
});
