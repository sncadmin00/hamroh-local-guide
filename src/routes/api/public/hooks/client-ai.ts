import { citySpelling } from "@/lib/city-names.server";
import { assistantPrompt } from "@/lib/assistant-prompt.server";
import { checkedAnswer } from "@/lib/own-links";
/**
 * Public hook: Client (tourist) AI concierge — non-streaming, mobile-friendly.
 *
 * Mirrors the web /api/chat logic (the same prompt from assistant-prompt.server, same rate limits) but returns a single JSON
 * response instead of an AI SDK stream, and extracts the trailing
 *   GUIDES: slug1,slug2
 *   TOURS:  slug1,slug2
 * lines into arrays so mobile can render cards.
 *
 * Method: POST
 * URL:    /api/public/hooks/client-ai
 * Auth:   Authorization: Bearer <supabase user JWT> (tourist)
 *
 * Request body:
 *   {
 *     "message": "string, required, <= 300 chars",
 *     "history": [ { "role": "user"|"assistant", "content": "string" } ],  // optional
 *     "lang":    "en" | "ru" | "uz",                                       // optional, default "en"
 *     "context": {                                                          // optional
 *       "upcomingHolidays": [ { "title": "Navruz", "date_start": "2027-03-21", "date_end": "2027-03-21" } ]
 *     }
 *   }

 *
 * Response 200:
 *   {
 *     "message":    "assistant reply as markdown (places as a list of [name](maps url) at the end)",
 *     "guideSlugs": ["slug1", "slug2"],
 *     "tourSlugs":  ["slug1", "slug2"],
 *     "history":    [ ...updated turns, send back next request ]
 *   }
 *
 * Errors:
 *   400  { error }  — missing / oversized message, invalid JSON
 *   401  { error }  — missing/invalid JWT
 *   429  { error }  — 20 requests / rolling 24h exceeded
 *   500  { error }  — AI not configured / upstream failure
 *
 * Guarantees (parity with web /api/chat):
 * - AI is strictly scoped to Uzbekistan travel + Hamroh marketplace.
 * - Only recommends guides/tours/places/articles that exist in our DB.
 * - No external web access, no invented entities. Same hard system prompt.
 * - Rate limit: 20 AI requests per user per rolling 24h (ai_usage_log).
 * - Message length limit: 300 chars.
 * - All DB reads go through the user's JWT (RLS applies).
 */
import { createFileRoute } from "@tanstack/react-router";
import { generateText } from "ai";
import { createClient } from "@supabase/supabase-js";
import { createLovableAiGatewayProvider } from "@/lib/ai-gateway.server";

const DAILY_LIMIT = 20;
const MAX_QUERY_LEN = 300;

type Turn = { role: "user" | "assistant"; content: string };
type Lang = "en" | "ru" | "uz";
type Holiday = { title: string; date_start: string; date_end?: string | null };
type CityCtx = { name?: string; lat?: number; lng?: number };
type ClientContext = { upcomingHolidays?: Holiday[]; city?: CityCtx };
type WeatherInfo = {
  cityName: string;
  currentTemp: number | null;
  daily: Array<{ date: string; min: number; max: number }>;
};

function sanitizeCity(input: unknown): CityCtx | null {
  if (!input || typeof input !== "object") return null;
  const rec = input as Record<string, unknown>;
  const name = typeof rec.name === "string" ? rec.name.trim().slice(0, 80) : "";
  const lat = typeof rec.lat === "number" && Number.isFinite(rec.lat) ? rec.lat : undefined;
  const lng = typeof rec.lng === "number" && Number.isFinite(rec.lng) ? rec.lng : undefined;
  if (!name && lat === undefined && lng === undefined) return null;
  return { name: name || undefined, lat, lng };
}

async function fetchWeather(city: CityCtx): Promise<WeatherInfo | null> {
  if (typeof city.lat !== "number" || typeof city.lng !== "number") return null;
  try {
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${city.lat}&longitude=${city.lng}&daily=temperature_2m_max,temperature_2m_min&forecast_days=3&current_weather=true&timezone=auto`;
    const r = await fetch(url);
    if (!r.ok) return null;
    const j: any = await r.json();
    const currentTemp = typeof j?.current_weather?.temperature === "number" ? Math.round(j.current_weather.temperature) : null;
    const dates: string[] = Array.isArray(j?.daily?.time) ? j.daily.time : [];
    const maxes: number[] = Array.isArray(j?.daily?.temperature_2m_max) ? j.daily.temperature_2m_max : [];
    const mins: number[] = Array.isArray(j?.daily?.temperature_2m_min) ? j.daily.temperature_2m_min : [];
    const daily = dates.map((date, i) => ({
      date,
      min: Math.round(mins[i] ?? 0),
      max: Math.round(maxes[i] ?? 0),
    }));
    return { cityName: city.name ?? "", currentTemp, daily };
  } catch {
    return null;
  }
}

function formatWeatherBlock(weather: WeatherInfo): string {
  const lines: string[] = [];
  lines.push(`City: ${weather.cityName || "(unknown)"}`);
  if (weather.currentTemp !== null) lines.push(`Current: ${weather.currentTemp}°C`);
  for (const d of weather.daily) lines.push(`${d.date}: from ${d.min}°C to ${d.max}°C`);
  return lines.join("\n");
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function sanitizeHolidays(input: unknown): Holiday[] {
  if (!Array.isArray(input)) return [];
  const out: Holiday[] = [];
  for (const h of input) {
    if (!h || typeof h !== "object") continue;
    const rec = h as Record<string, unknown>;
    const title = typeof rec.title === "string" ? rec.title.trim().slice(0, 120) : "";
    const date_start = typeof rec.date_start === "string" ? rec.date_start.slice(0, 10) : "";
    const date_end =
      typeof rec.date_end === "string" && DATE_RE.test(rec.date_end.slice(0, 10))
        ? rec.date_end.slice(0, 10)
        : null;
    if (!title || !DATE_RE.test(date_start)) continue;
    out.push({ title, date_start, date_end });
    if (out.length >= 20) break;
  }
  return out;
}

function formatHolidaysBlock(holidays: Holiday[]): string {
  return holidays
    .map((h) => {
      const range = h.date_end && h.date_end !== h.date_start ? `${h.date_start} → ${h.date_end}` : h.date_start;
      return `- ${range}: ${h.title}`;
    })
    .join("\n");
}

function corsHeaders(): Record<string, string> {
  return {
    "Access-Control-Allow-Origin": "*",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    "Access-Control-Allow-Headers": "authorization, apikey, content-type",
    "Access-Control-Max-Age": "86400",
  };
}

function extractSlugs(text: string): { message: string; guideSlugs: string[]; tourSlugs: string[] } {
  const guideSlugs: string[] = [];
  const tourSlugs: string[] = [];
  const lines = text.split("\n");
  const kept: string[] = [];
  for (const line of lines) {
    const g = line.match(/^\s*GUIDES\s*:\s*(.+)\s*$/i);
    const t = line.match(/^\s*TOURS\s*:\s*(.+)\s*$/i);
    if (g) {
      g[1].split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => guideSlugs.push(s));
    } else if (t) {
      t[1].split(",").map((s) => s.trim()).filter(Boolean).forEach((s) => tourSlugs.push(s));
    } else {
      kept.push(line);
    }
  }
  return {
    message: kept.join("\n").trim(),
    guideSlugs: Array.from(new Set(guideSlugs)),
    tourSlugs: Array.from(new Set(tourSlugs)),
  };
}

export const Route = createFileRoute("/api/public/hooks/client-ai")({
  server: {
    handlers: {
      OPTIONS: async () => new Response(null, { status: 204, headers: corsHeaders() }),

      POST: async ({ request }) => {
        const authHeader = request.headers.get("authorization") ?? "";
        const token = authHeader.toLowerCase().startsWith("bearer ")
          ? authHeader.slice(7).trim()
          : "";
        if (!token) {
          return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders() });
        }

        const supabaseUrl = process.env.SUPABASE_URL!;
        const supabasePk = process.env.SUPABASE_PUBLISHABLE_KEY!;
        const userClient = createClient(supabaseUrl, supabasePk, {
          global: { headers: { Authorization: `Bearer ${token}` } },
          auth: { persistSession: false, autoRefreshToken: false },
        });
        const { data: userRes, error: userErr } = await userClient.auth.getUser();
        if (userErr || !userRes.user) {
          return Response.json({ error: "Unauthorized" }, { status: 401, headers: corsHeaders() });
        }
        const userId = userRes.user.id;

        let body: { message?: string; history?: Turn[]; lang?: Lang; context?: ClientContext };
        try {
          body = (await request.json()) as { message?: string; history?: Turn[]; lang?: Lang; context?: ClientContext };

        } catch {
          return Response.json({ error: "Invalid JSON" }, { status: 400, headers: corsHeaders() });
        }
        const message = (body.message ?? "").trim();
        if (!message) {
          return Response.json({ error: "Missing message" }, { status: 400, headers: corsHeaders() });
        }
        if (message.length > MAX_QUERY_LEN) {
          return Response.json(
            { error: `Message too long. Max ${MAX_QUERY_LEN} characters.` },
            { status: 400, headers: corsHeaders() },
          );
        }
        const lang: Lang = body.lang === "ru" || body.lang === "uz" ? body.lang : "en";
        const history: Turn[] = Array.isArray(body.history)
          ? body.history
              .filter((h) => h && (h.role === "user" || h.role === "assistant") && typeof h.content === "string")
              .slice(-40)
          : [];

        // Rate limit: 20 / rolling 24h
        const sinceIso = new Date(Date.now() - 24 * 60 * 60 * 1000).toISOString();
        const { count: usageCount } = await userClient
          .from("ai_usage_log")
          .select("id", { count: "exact", head: true })
          .eq("user_id", userId)
          .gte("created_at", sinceIso);
        if ((usageCount ?? 0) >= DAILY_LIMIT) {
          return Response.json(
            { error: `Daily AI limit reached (${DAILY_LIMIT} / 24h). Try again tomorrow.` },
            { status: 429, headers: corsHeaders() },
          );
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return Response.json({ error: "AI not configured" }, { status: 500, headers: corsHeaders() });
        }

        const holidays = sanitizeHolidays(body.context?.upcomingHolidays);
        const city = sanitizeCity(body.context?.city);
        const weather = city ? await fetchWeather(city) : null;
        // What the app itself shows: the temperature in the chosen city and the public holidays.
        const live = [
          weather ? `\n=== WEATHER NOW (real data, use these exact numbers) ===\n${formatWeatherBlock(weather)}` : "",
          holidays.length ? `\n=== UPCOMING PUBLIC HOLIDAYS (only when the question is about dates or opening hours; say nothing about what is closed) ===\n${formatHolidaysBlock(holidays)}` : "",
        ].filter(Boolean).join("\n");
        const { system, facts } = await assistantPrompt(userClient, lang, message, live ? `${live}\n` : "");

        const gateway = createLovableAiGatewayProvider(key);
        const model = gateway("google/gemini-3.1-flash-lite-preview");

        try {
          const result = await generateText({
            model,
            system,
            messages: [
              ...history.map((h) => ({ role: h.role, content: h.content })),
              { role: "user" as const, content: message },
            ],
          });

          // Log usage (same table as /api/chat).
          await userClient.from("ai_usage_log").insert({ user_id: userId });

          const raw = result.text?.trim() ?? "";
          const { message: cleanMessage, guideSlugs, tourSlugs } = extractSlugs(checkedAnswer(raw, { ...facts, question: message }, await citySpelling(lang, facts)));

          const nextHistory: Turn[] = [
            ...history,
            { role: "user" as const, content: message },
            { role: "assistant" as const, content: cleanMessage },
          ].slice(-40);

          return Response.json(
            {
              message: cleanMessage,
              guideSlugs,
              tourSlugs,
              history: nextHistory,
            },
            { headers: corsHeaders() },
          );
        } catch (e) {
          console.error("client-ai: generateText failed", e);
          const msg = e instanceof Error ? e.message : "AI request failed";
          return Response.json({ error: msg }, { status: 500, headers: corsHeaders() });
        }
      },
    },
  },
});
