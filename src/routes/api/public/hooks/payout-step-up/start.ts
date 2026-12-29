/**
 * POST /api/public/hooks/payout-step-up/start
 * Auth: Bearer <user JWT>.
 * Body: { purpose: "update_payout_details" | "request_payout" }
 * Response: { challenge_id, expires_at, delivery: "email" }
 *
 * Sends a 6-digit confirmation code to the email of the caller's account.
 * The code is required by /payout-step-up/verify to mint a short-lived
 * step_up_token that mobile must pass into updatePayoutDetails / requestPayout.
 *
 * The address is always the one the caller signs in with, never the separate
 * address for notices.
 */
import { createFileRoute } from "@tanstack/react-router";
import { createClient } from "@supabase/supabase-js";
import { createHash, randomInt } from "crypto";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
  "Access-Control-Allow-Headers": "authorization, apikey, content-type",
  "Access-Control-Max-Age": "86400",
};

const ALLOWED_PURPOSES = new Set(["update_payout_details", "request_payout"]);
const CODE_TTL_MS = 10 * 60 * 1000;
const RATE_WINDOW_MS = 60 * 1000;

const LETTER = {
  ru: { title: "Код подтверждения", details: "Вы меняете реквизиты для выплат.", payout: "Вы запрашиваете выплату.", till: "Код действует 10 минут.", alien: "Если это не вы, никому не говорите код и смените пароль." },
  uz: { title: "Tasdiqlash kodi", details: "Siz to‘lov rekvizitlarini o‘zgartiryapsiz.", payout: "Siz to‘lov so‘rayapsiz.", till: "Kod 10 daqiqa amal qiladi.", alien: "Agar bu siz bo‘lmasangiz, kodni hech kimga aytmang va parolni almashtiring." },
  en: { title: "Confirmation code", details: "You are changing your payout details.", payout: "You are requesting a payout.", till: "The code works for 10 minutes.", alien: "If this was not you, do not share the code and change your password." },
} as const;

function hashCode(userId: string, code: string): string {
  return createHash("sha256").update(`${userId}:${code}`).digest("hex");
}

export const Route = createFileRoute("/api/public/hooks/payout-step-up/start")({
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

        let body: { purpose?: string } = {};
        try {
          body = await request.json();
        } catch {
          return Response.json({ error: "Invalid JSON body" }, { status: 400, headers: cors });
        }
        const purpose = String(body?.purpose ?? "");
        if (!ALLOWED_PURPOSES.has(purpose)) {
          return Response.json(
            { error: "Invalid purpose", allowed: [...ALLOWED_PURPOSES] },
            { status: 400, headers: cors },
          );
        }

        const url = process.env.SUPABASE_URL;
        const pk = process.env.SUPABASE_PUBLISHABLE_KEY;
        if (!url || !pk) {
          return Response.json({ error: "ServerError" }, { status: 500, headers: cors });
        }
        const sb = createClient(url, pk, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false, storage: undefined },
        });
        const { data: userRes, error: userErr } = await sb.auth.getUser(token);
        if (userErr || !userRes?.user) {
          return Response.json({ error: "Unauthorized" }, { status: 401, headers: cors });
        }
        const userId = userRes.user.id;

        const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
        const { accountEmail, sendNotice } = await import("@/lib/email/notice.server");

        // Rate-limit: at most one active challenge per user per minute.
        const { data: recent } = await supabaseAdmin
          .from("payout_change_challenges")
          .select("id, created_at")
          .eq("user_id", userId)
          .gte("created_at", new Date(Date.now() - RATE_WINDOW_MS).toISOString())
          .limit(1);
        if (recent && recent.length > 0) {
          return Response.json(
            { error: "RateLimited", message: "Please wait a minute before requesting a new code." },
            { status: 429, headers: cors },
          );
        }

        const email = await accountEmail(userId);
        if (!email) {
          return Response.json(
            { error: "EmailMissing", message: "Add an email to your account to receive the code." },
            { status: 409, headers: cors },
          );
        }

        const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
        const expiresAt = new Date(Date.now() + CODE_TTL_MS).toISOString();

        const { data: inserted, error: insErr } = await supabaseAdmin
          .from("payout_change_challenges")
          .insert({
            user_id: userId,
            purpose,
            code_hash: hashCode(userId, code),
            expires_at: expiresAt,
            delivery_channel: "email",
          })
          .select("id, expires_at")
          .single();
        if (insErr || !inserted) {
          return Response.json(
            { error: "DBError", message: insErr?.message ?? "insert failed" },
            { status: 500, headers: cors },
          );
        }

        const { data: guide } = await supabaseAdmin.from("guides").select("locale").eq("user_id", userId).maybeSingle();
        const locale = guide?.locale === "uz" || guide?.locale === "en" ? guide.locale : "ru";
        const text = LETTER[locale];
        const sent = await sendNotice(email, {
          title: text.title,
          code,
          lines: [purpose === "update_payout_details" ? text.details : text.payout, text.till, text.alien],
          locale,
          key: `payout-code-${inserted.id}`,
        });
        if (!sent) {
          // Without the letter the code is useless, and it must not block the next try.
          await supabaseAdmin.from("payout_change_challenges").delete().eq("id", inserted.id);
          return Response.json({ error: "EmailFailed", message: "The code was not sent. Try again." }, { status: 502, headers: cors });
        }

        return Response.json(
          {
            challenge_id: inserted.id,
            expires_at: inserted.expires_at,
            delivery: "email",
          },
          { headers: cors },
        );
      },
    },
  },
});
