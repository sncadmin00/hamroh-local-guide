import { citySpelling } from "@/lib/city-names.server";
import { assistantPrompt } from "@/lib/assistant-prompt.server";
import { checkedStream } from "@/lib/own-links";
import { createFileRoute } from "@tanstack/react-router";
import { convertToModelMessages, streamText, stepCountIs, type UIMessage } from "ai";
import { createClient } from "@supabase/supabase-js";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";

type ChatBody = { messages?: UIMessage[]; threadId?: string; lang?: "en" | "uz" | "ru" };


const DAILY_LIMIT = 20;
const MAX_QUERY_LEN = 300;

export const Route = createFileRoute("/api/chat")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const auth = request.headers.get("authorization");
        const token = auth?.replace(/^Bearer\s+/i, "");
        if (!token) return new Response("Unauthorized", { status: 401 });

        const supabaseUrl = process.env.SUPABASE_URL ?? process.env.VITE_SUPABASE_URL!;
        const supabasePublishable = process.env.SUPABASE_PUBLISHABLE_KEY ?? process.env.VITE_SUPABASE_PUBLISHABLE_KEY!;
        const userClient = createClient(supabaseUrl, supabasePublishable, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userRes, error: userErr } = await userClient.auth.getUser();
        if (userErr || !userRes.user) return new Response("Unauthorized", { status: 401 });
        const userId = userRes.user.id;

        const body = (await request.json()) as ChatBody;
        if (!Array.isArray(body.messages) || !body.threadId) {
          return new Response("Bad request", { status: 400 });
        }
        const threadId = body.threadId;

        // Validate last user message length
        const last = body.messages[body.messages.length - 1];
        if (last?.role === "user") {
          const text = (last.parts ?? [])
            .map((p: { type: string; text?: string }) => (p.type === "text" ? p.text ?? "" : ""))
            .join("");
          if (text.length > MAX_QUERY_LEN) {
            return new Response(
              JSON.stringify({ error: `Слишком длинный запрос. Максимум ${MAX_QUERY_LEN} символов.` }),
              { status: 400, headers: { "Content-Type": "application/json" } },
            );
          }
        }

        // Rate limit: max DAILY_LIMIT AI requests per user per rolling 24h
        const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { count: usageCount } = await userClient
          .from("ai_usage_log")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", sinceIso);
        if ((usageCount ?? 0) >= DAILY_LIMIT) {
          return new Response(
            JSON.stringify({
              error: `Вы достигли лимита ${DAILY_LIMIT} запросов к ИИ за 24 часа. Попробуйте завтра.`,
            }),
            { status: 429, headers: { "Content-Type": "application/json" } },
          );
        }

        // Verify thread ownership
        const { data: thread } = await userClient.from("ai_threads").select("id, title").eq("id", threadId).maybeSingle();
        if (!thread) return new Response("Thread not found", { status: 404 });

        // Persist the latest user message + log usage
        if (last?.role === "user") {
          await userClient.from("ai_messages").insert({
            thread_id: threadId,
            role: "user",
            parts: last.parts as unknown as object,
          });
          await userClient.from("ai_usage_log").insert({ user_id: userId });

          if (thread.title === "New search") {
            const text = last.parts
              .map((p: { type: string; text?: string }) => (p.type === "text" ? p.text : ""))
              .join(" ")
              .slice(0, 60);
            if (text) {
              await userClient.from("ai_threads").update({ title: text, updated_at: new Date().toISOString() }).eq("id", threadId);
            }
          } else {
            await userClient.from("ai_threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
          }
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) return new Response("AI not configured", { status: 500 });

        const gateway = createLovableAiGatewayProvider(key);
        // Cheapest fast model for high-volume chat
        const model = gateway("google/gemini-3.1-flash-lite-preview");

        const question = last?.role === "user" ? (last.parts ?? []).map((p: { type: string; text?: string }) => (p.type === "text" ? p.text ?? "" : "")).join(" ").trim() : "";
        const lang = body.lang === "ru" || body.lang === "uz" ? body.lang : "en";
        const { system, facts } = await assistantPrompt(userClient, lang, question);
        const result = streamText({
          model,
          system,
          experimental_transform: checkedStream({ ...facts, question }, await citySpelling(lang, facts)),
          messages: await convertToModelMessages(body.messages),
          stopWhen: stepCountIs(3),
        });


        return result.toUIMessageStreamResponse({
          originalMessages: body.messages,
          onFinish: async ({ messages }) => {
            const assistant = messages[messages.length - 1];
            if (assistant?.role === "assistant") {
              await userClient.from("ai_messages").insert({
                thread_id: threadId,
                role: "assistant",
                parts: assistant.parts as unknown as object,
              });
              await userClient.from("ai_threads").update({ updated_at: new Date().toISOString() }).eq("id", threadId);
            }
          },
        });
      },
    },
  },
});
