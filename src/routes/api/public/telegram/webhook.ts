import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { createFileRoute } from "@tanstack/react-router";
import {
  callTelegramApi,
  deriveTelegramWebhookSecret,
  safeEqual,
  replyInTelegram,
} from "@/lib/telegram-notifications.server";

const emailPattern = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

async function handleLinkCode(
  supabase: SupabaseClient,
  code: string,
  telegramUserId: number,
  chatId: number,
  from: { username?: string; first_name?: string; last_name?: string },
): Promise<string> {
  const now = new Date();
  const { data: row, error } = await supabase
    .from("telegram_link_codes")
    .select("code, user_id, expires_at, consumed_at")
    .eq("code", code)
    .maybeSingle();
  if (error || !row) return "This linking code is invalid.";
  if (row.consumed_at) return "This linking code has already been used.";
  if (new Date(row.expires_at).getTime() < now.getTime()) return "This linking code has expired. Request a new one in the app.";

  const { data: existing } = await supabase
    .from("telegram_accounts")
    .select("user_id")
    .eq("telegram_user_id", telegramUserId)
    .maybeSingle();
  if (existing?.user_id && existing.user_id !== row.user_id) {
    return "This Telegram account is already linked to another user.";
  }

  await supabase.from("telegram_accounts").upsert(
    {
      user_id: row.user_id,
      telegram_user_id: telegramUserId,
      telegram_chat_id: chatId,
      telegram_username: from.username ?? null,
      first_name: from.first_name ?? null,
      last_name: from.last_name ?? null,
    },
    { onConflict: "telegram_user_id" },
  );

  await supabase
    .from("telegram_link_codes")
    .update({ consumed_at: now.toISOString(), telegram_user_id: telegramUserId })
    .eq("code", code);

  return "✅ Telegram is linked. You'll get booking notifications here.";
}

const CLOSED = "Вход через Telegram закрыт. Войдите в Hamroh по почте: https://hamrohim.com\n\nTelegram orqali kiriş yopildi. Hamrohga poçta orqali kiring.\n\nTelegram sign-in is closed. Please sign in to Hamroh with your email.";

export const Route = createFileRoute("/api/public/telegram/webhook")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const token = process.env.TELEGRAM_BOT_TOKEN;
        const supabaseUrl = process.env.SUPABASE_URL;
        const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
        if (!token || !supabaseUrl || !serviceKey) {
          return Response.json({ error: "Server misconfigured" }, { status: 500 });
        }

        const actualSecret = request.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
        if (!safeEqual(actualSecret, deriveTelegramWebhookSecret(token))) {
          return new Response("Unauthorized", { status: 401 });
        }

        const update = await request.json();

        const supabase = createClient(supabaseUrl, serviceKey, {
          auth: { autoRefreshToken: false, persistSession: false },
        });

        // ---- Callback queries (inline-button taps) ----
        const cb = update.callback_query;
        if (cb) {
          const cbData = typeof cb.data === "string" ? cb.data : "";
          const cbChatId = cb.message?.chat?.id;
          const cbUserId = cb.from?.id;
          if (cbChatId && cbUserId) {
            try {
              await callTelegramApi("answerCallbackQuery", { callback_query_id: cb.id });
            } catch {
              // best-effort
            }
            if (cbData.startsWith("login_")) await replyInTelegram(cbChatId, CLOSED);
          }
          return Response.json({ ok: true });
        }

        const message = update.message ?? update.edited_message;
        const chatId = message?.chat?.id;
        const telegramUserId = message?.from?.id;
        if (!chatId || !telegramUserId) return Response.json({ ok: true, ignored: true });

        await supabase.from("telegram_accounts").upsert(
          {
            telegram_user_id: telegramUserId,
            telegram_chat_id: chatId,
            telegram_username: message.from?.username ?? null,
            first_name: message.from?.first_name ?? null,
            last_name: message.from?.last_name ?? null,
          },
          { onConflict: "telegram_user_id" },
        );

        const text = typeof message.text === "string" ? message.text.trim() : "";

        const startMatch = text.match(/^\/start(?:@\w+)?\s+(\S+)/i);
        if (startMatch) {
          const payload = startMatch[1];
          const from = {
            username: message.from?.username,
            first_name: message.from?.first_name,
            last_name: message.from?.last_name,
            photo_url: undefined as string | undefined,
          };
          if (payload.startsWith("link_")) {
            const reply = await handleLinkCode(supabase, payload.slice(5), telegramUserId, chatId, from);
            await replyInTelegram(chatId, reply);
            return Response.json({ ok: true });
          }
          if (payload.startsWith("login_")) {
            await replyInTelegram(chatId, CLOSED);
            return Response.json({ ok: true });
          }
        }

        if (emailPattern.test(text)) {
          await supabase
            .from("telegram_accounts")
            .update({ email: text.toLowerCase() })
            .eq("telegram_user_id", telegramUserId);
          await replyInTelegram(chatId, "Email saved. Booking notifications will also be sent there.");
        } else if (text === "/start" || text.toLowerCase().includes("email")) {
          await replyInTelegram(
            chatId,
            "Telegram is linked for booking updates. Send your email here if you want duplicate email notifications.",
          );
        }

        return Response.json({ ok: true });
      },
    },
  },
});
