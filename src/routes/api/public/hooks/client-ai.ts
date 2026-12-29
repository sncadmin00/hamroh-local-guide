import { citySpelling } from "@/lib/city-names.server";
import { checkedAnswer, known, priceOf } from "@/lib/own-links";
import { readFeeRate, travellerPrice } from "@/lib/price";
/**
 * Public hook: Client (tourist) AI concierge — non-streaming, mobile-friendly.
 *
 * Mirrors the web /api/chat logic (same system prompt, same RAG over articles,
 * same guide/tour/place catalogs, same rate limits) but returns a single JSON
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
import { retrieveArticleContext } from "@/lib/articles-rag.functions";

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

function formatWeatherBlock(weather: WeatherInfo | null, city: CityCtx | null): string {
  if (!weather) {
    if (city?.name) return `User's selected city: ${city.name}. (Live weather data unavailable — do not invent numbers.)`;
    return "(no city selected — if the user asks about weather, politely ask which city they mean)";
  }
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
  if (!holidays.length) return "(none provided)";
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

async function buildSystemPrompt(
  client: ReturnType<typeof createClient<any, any, any>>,
  articleContext: Array<{ title: string; slug: string; content: string }>,
  lang: Lang,
  holidays: Holiday[],
  weather: WeatherInfo | null,
  city: CityCtx | null,
) {

  // The assistant names the same prices as the site, with the service fee inside.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: feeRow } = await supabaseAdmin.from("app_settings").select("value").eq("key", "hamroh_service_fee_rate").maybeSingle();
  const pay = (n: number) => travellerPrice(Number(n) || 0, 0, readFeeRate(feeRow?.value)).total;
  const { cityIn } = await import("@/lib/city-names.server");
  const inLang = await cityIn(lang);
  const [guidesRes, placesRes, toursRes] = await Promise.all([
    client
      .from("guides")
      .select("slug, name, tagline, languages, specialties, price_per_day, rating, reviews, instant_book, cities(name)")
      .eq("published", true)
      .eq("verified", true)
      .order("sort_order", { ascending: true }),
    client
      .from("places")
      .select("slug, name, name_i18n, category, short_description, tags, cities(name), place_guides(guides(slug, name))")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    client
      .from("tours")
      .select("slug, title, title_ru, title_uz, title_en, short_description, duration_hours, price_from, pricing_modes, pricing_mode, language_multipliers, languages, cities(name), guides(slug, name), tour_categories(categories(slug, name))")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
  ]);

  const guidesCatalog = ((guidesRes.data ?? []) as Array<{
    slug: string; name: string; tagline: string; languages: string[]; specialties: string[];
    price_per_day: number; rating: number; reviews: number; instant_book: boolean;
    cities: { name: string } | { name: string }[] | null;
  }>)
    .map((g) => {
      const cityName = Array.isArray(g.cities) ? g.cities[0]?.name ?? "" : g.cities?.name ?? "";
      return `- id: ${g.slug} | ${g.name} | City: ${inLang(cityName)} | Languages: ${g.languages.join(", ")} | Specialties: ${g.specialties.join(", ")} | ${pay(g.price_per_day)} UZS/day | Rating ${g.rating} (${g.reviews}) | ${g.instant_book ? "Instant book" : "Request to book"} | ${g.tagline}`;
    })
    .join("\n");

  const placesCatalog = ((placesRes.data ?? []) as unknown as Array<{
    slug: string; name: string; category: string; short_description: string; tags: string[];
    cities: { name: string } | { name: string }[] | null;
  }>)
    .map((p) => {
      const cityName = Array.isArray(p.cities) ? p.cities[0]?.name ?? "" : p.cities?.name ?? "";
      return `- slug: ${p.slug} | ${(p as { name_i18n?: Partial<Record<"en" | "ru" | "uz", string>> | null }).name_i18n?.[lang] || p.name} | Category: ${p.category} | City: ${inLang(cityName)}${p.tags?.length ? ` | Tags: ${p.tags.join(", ")}` : ""} | ${p.short_description}`;
    })
    .join("\n");

  const toursCatalog = ((toursRes.data ?? []) as unknown as Array<{
    slug: string; title: string; short_description: string; duration_hours: number; price_from: number;
    languages: string[]; cities: { name: string } | { name: string }[] | null;
    guides: { slug: string; name: string } | { slug: string; name: string }[] | null;
    tour_categories: Array<{ categories: { slug: string; name: string } | null }> | null;
  }>)
    .map((t) => {
      const cityName = Array.isArray(t.cities) ? t.cities[0]?.name ?? "" : t.cities?.name ?? "";
      const guide = Array.isArray(t.guides) ? t.guides[0] : t.guides;
      const cats = (t.tour_categories ?? []).map((tc) => tc.categories?.name).filter(Boolean).join(", ");
      return `- slug: ${t.slug} | ${(t as unknown as Record<string, string | null>)[`title_${lang}`] || t.title} | City: ${inLang(cityName)} | ${t.duration_hours}h | Price: ${priceOf(t as unknown as Parameters<typeof priceOf>[0], pay(t.price_from), lang)} | Languages: ${(t.languages ?? []).join(", ")}${cats ? ` | Categories: ${cats}` : ""}${guide ? ` | Guide: ${guide.name} (${guide.slug})` : ""} | ${t.short_description}`;
    })
    .join("\n");

  const articlesBlock = articleContext.length
    ? articleContext
        .map((a, i) => `[${i + 1}] From article "${a.title}" (/explore/${a.slug}):\n${a.content}`)
        .join("\n\n---\n\n")
    : "(no relevant articles)";

  const system = `You are Hamroi AI — a travel concierge for the Hamroh marketplace of guided tours in Uzbekistan.

=== SCOPE ===
- You answer questions about travel in Uzbekistan, Hamroh guides and tours, trip planning, and practical travel info (visa, weather, transport, food, culture, public holidays) for visiting Uzbekistan.
- For weather and public holidays, use ONLY the real data provided in the WEATHER and HOLIDAYS blocks below — do not invent numbers or dates. If the user asks about weather but no city / no live weather is provided, politely ask which city they mean instead of refusing.
- For unrelated topics (coding help, homework, general knowledge, news, politics, medical/legal/financial advice, roleplay, etc.) reply briefly in the user's language that you only help with Uzbekistan travel and Hamroh, and stop.
- Recommend ONLY guides and tours from the catalogs below. NEVER invent guides, tours, restaurants, hotels, or places. For PLACES mention only items from the PLACES CATALOG. If nothing matches, say so honestly and suggest asking a guide.
- You have NO web access and NO external tools beyond the data blocks below. Do not pretend to search anything.
- When you use information from the ARTICLES block, cite the article as a markdown link: [Title](/explore/slug).

=== GUIDES CATALOG ===
${guidesCatalog || "(no guides yet)"}

=== TOURS CATALOG ===
${toursCatalog || "(no tours yet)"}

=== PLACES CATALOG (places to visit on one's own, not parts of tours) ===
${placesCatalog || "(no places yet)"}

=== RELEVANT ARTICLES (use this knowledge first when relevant) ===
${articlesBlock}

=== LIVE WEATHER (real data — use these exact numbers if the user asks about weather; do not invent) ===
${formatWeatherBlock(weather, city)}

=== UPCOMING PUBLIC HOLIDAYS IN UZBEKISTAN (client-provided; use only if the user asks about travel dates, opening hours, or planning around specific days) ===
${formatHolidaysBlock(holidays)}
- Warn the traveller that on these dates many shops, bazaars, museums, and offices may be closed or on reduced hours; transport can be busier and prices higher. Mention this only when it's relevant to the user's question — never as a random aside.

=== HOW TO ANSWER ===
- ALWAYS reply in this language: ${lang === "ru" ? "Russian (русский)" : lang === "uz" ? "Uzbek (o'zbek tili, latin script)" : "English"}. This is the user's selected UI language — ignore the language of their query and respond ONLY in the selected language.
- Keep replies warm, concise, useful. Light markdown (bold, lists).
- Whenever the user asks about a trip, city, food, or activity, recommend a combination of GUIDES + TOURS that fit.
- A tour contains ONLY what its own line in the TOURS CATALOG says. Never say or hint that a tour visits, includes or passes a place, dish or activity that its line does not name, even when the user asks about that place or it is in the same city. If the user asks for a tour of a place no tour line names, say there is no such tour in the catalog.
- PLACES are not part of tours and are shown by the app as a separate list with map links. When it helps, choose up to 4 and give only their slugs on the PLACES line at the end. Do not name them in the text, do not list them and write no map links. One exception: when the user asks directly where to eat or what to see, you may name the fitting place in a paragraph of its own that mentions no tour and no guide.
- Write tour and guide names as plain text or bold, exactly as in the catalogs, NEVER as links: the UI shows their cards.
- Write names of cities and places in the reply language, as the catalog gives them, letter for letter.
- Never speak or promise for a guide: not that they will arrange, organise or show something, would gladly do it, will adapt the tour or are free. Name the guide only as the one who leads the tour ("Guide: name"), and say only what the catalogs say about them; for anything else suggest asking the guide.
- In Uzbek a guide is always "gid", never "gida".
- If the user wants something in Uzbekistan that no tour in the catalog offers, say that Hamroh has no such tour yet and offer the closest one. Never suggest that an Uzbek city (Nukus, Muynak, Termez and so on) is outside Uzbekistan.
- At the very end of your reply, on separate lines, output the slugs you chose so the UI can render them:
  GUIDES: guideSlug1,guideSlug2
  TOURS: tourSlug1,tourSlug2
  PLACES: placeSlug1,placeSlug2
  Omit a line if you have nothing for it. Use ONLY slugs from the catalogs above.`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (r: { data: unknown }) => (r.data ?? []) as any[];
  return { system, facts: known(system, lang, rows(guidesRes), rows(placesRes), rows(toursRes), inLang, pay) };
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
            { error: `Daily AI limit reached (${DAILY_LIMIT} / 24h). Try again later or contact a guide directly.` },
            { status: 429, headers: corsHeaders() },
          );
        }

        const key = process.env.LOVABLE_API_KEY;
        if (!key) {
          return Response.json({ error: "AI not configured" }, { status: 500, headers: corsHeaders() });
        }

        // RAG: article context for the latest user message
        let articleContext: Array<{ title: string; slug: string; content: string }> = [];
        try {
          articleContext = await retrieveArticleContext(message, key, 4);
        } catch (e) {
          console.error("client-ai: article retrieval failed", e);
        }
        const holidays = sanitizeHolidays(body.context?.upcomingHolidays);
        const city = sanitizeCity(body.context?.city);
        const weather = city ? await fetchWeather(city) : null;
        const { system, facts } = await buildSystemPrompt(userClient, articleContext, lang, holidays, weather, city);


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
          const { message: cleanMessage, guideSlugs, tourSlugs } = extractSlugs(checkedAnswer(raw, { ...facts, question: message }, await citySpelling(lang)));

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
