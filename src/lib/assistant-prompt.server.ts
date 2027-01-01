import type { createClient } from "@supabase/supabase-js";
import { deg, FACTS, FAQ, MONTHS } from "@/components/hm/visitor-facts";
import { infoWord } from "@/components/hm/info-words";
import { VISA, VISA_END, VISA_TITLE, visaLang } from "@/components/hm/visa";
import { known, priceOf } from "@/lib/own-links";
import { readFeeRate, travellerPrice } from "@/lib/price";
import { uzText } from "@/lib/uz-letters";

type Lang = "en" | "ru" | "uz";
type Words = Partial<Record<Lang, string>> | null;
type Block = { title: Words; text: Words };
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Client = ReturnType<typeof createClient<any, any, any>>;

const said = (v: Words, lang: Lang) => (!v ? "" : lang === "uz" && v.uz ? uzText(v.uz, [v.en]) : v[lang] || v.ru || v.en || v.uz || "");

/** Everything the site itself tells a traveller, in one language. It is small, so all of it is given and nothing has to be searched. */
async function guidebook(client: Client, lang: Lang): Promise<string> {
  const of = async (table: string, order: string) => {
    const q = client.from(table).select("*");
    const { data, error } = await (table === "guide_city_routes" ? q : q.eq("published", true)).order(order);
    if (error) console.error(`assistant: ${table}`, error.message);
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    return (data ?? []) as any[];
  };
  const [cities, routes, facts, questions, stories, articles, numbers] = await Promise.all([
    of("guide_cities", "sort_order"), of("guide_city_routes", "from_slug"), of("guide_facts", "sort_order"), of("guide_questions", "sort_order"), of("guide_stories", "sort_order"), of("articles", "sort_order"),
    client.from("emergency_contacts").select("phone, label_ru, label_uz, label_en, sort_order").eq("is_published", true).order("sort_order").then((r) => r.data ?? []),
  ]);
  const t = (v: Words) => said(v, lang), w = (k: Parameters<typeof infoWord>[1]) => infoWord(lang, k);
  const blocks = (all: Block[] | null) => (all ?? []).map((b) => `${t(b.title)}: ${t(b.text)}`).join("\n");
  const names = new Map(cities.map((c) => [c.slug, t(c.name)])), month = (i: number) => new Intl.DateTimeFormat("en", { month: "long" }).format(new Date(2026, i, 1));
  const time = (min: number | null, how: string) => (min ? `${how} ${Math.floor(min / 60)} h${min % 60 ? ` ${min % 60} min` : ""}` : "");
  const part = (title: string, lines: string[]) => (lines.length ? `--- ${title} ---\n${lines.join("\n")}` : "");
  return [
    part("GOOD TO KNOW", FACTS.filter(([k]) => k !== "we").map(([, , title, small, text]) => `${w(title)} (${w(small)}): ${w(text)}`)),
    part(`VISA (${VISA_TITLE[visaLang(lang)]})`, [...VISA.map(([h, p]) => `${h[visaLang(lang)]}: ${p[visaLang(lang)]}`), VISA_END[visaLang(lang)]!]),
    part("WEATHER (Samarkand only, usual temperature by day / by night)", [MONTHS.map(([day, night], i) => `${month(i)} ${deg(day!)} / ${deg(night!)}`).join("; ")]),
    part("HOW HAMROH WORKS", FAQ.map(([h, p]) => `${w(h)}: ${w(p)}`)),
    part("CITIES", cities.map((c) => [`# ${t(c.name)}`, t(c.days) && `How long to stay: ${t(c.days)}`, t(c.how_to_get) && `How to get there: ${t(c.how_to_get)}`, blocks(c.blocks)].filter(Boolean).join("\n"))),
    part("ROADS BETWEEN CITIES", routes.filter((r) => names.has(r.from_slug) && names.has(r.to_slug)).map((r) => `${names.get(r.from_slug)} – ${names.get(r.to_slug)}: ${[`${r.km} km`, time(r.car_min, "car"), time(r.train_min, "train"), time(r.flight_min, "plane")].filter(Boolean).join(", ")}`)),
    part("QUESTIONS", questions.filter((q) => q.blocks?.length).map((q) => `# ${t(q.title)}\n${blocks(q.blocks)}`)),
    part("FACTS", facts.map((f) => `${t(f.big)}, ${t(f.caption)}: ${t(f.text)}`)),
    part("STORIES", stories.map((s) => `${t(s.title)}: ${t(s.text)}`)),
    part("ARTICLES", articles.map((a) => `[${t(a.title_i18n) || a.title}](/explore/${a.slug})\n${(t(a.body_i18n) || a.body_md || "").replace(/^# .*\n+/, "").replace(/\n\*[^*\n]+\*\s*$/, "")}`)),
    part("EMERGENCY NUMBERS", numbers.map((n) => `${n[`label_${lang}`] || n.label_en}: ${n.phone}`)),
  ].filter(Boolean).join("\n\n");
}

/** One set of rules and facts for the assistant on the site and in the app. */
export async function assistantPrompt(
  client: Client,
  lang: Lang,
  asked: string,
  live = "",
) {
  const about = (topic: RegExp, rule: string) => (topic.test(asked) ? `\n- ${rule}` : "");
  // The assistant names the same prices as the site, with the service fee inside.
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  const { data: feeRow } = await supabaseAdmin.from("app_settings").select("value").eq("key", "hamroh_service_fee_rate").maybeSingle();
  const pay = (n: number) => travellerPrice(Number(n) || 0, 0, readFeeRate(feeRow?.value)).total;
  const { cityIn } = await import("@/lib/city-names.server");
  const inLang = await cityIn(lang);
  const [guidesRes, placesRes, toursRes, book] = await Promise.all([
    client.from("guides")
      .select("slug, name, tagline, languages, specialties, price_per_day, rating, reviews, instant_book, cities(name)")
      .eq("published", true)
      .eq("verified", true)
      .order("sort_order", { ascending: true }),
    client.from("places")
      .select("slug, name, name_i18n, text_i18n, tip, category, short_description, cities(name)")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    client.from("tours")
      .select("slug, title, title_ru, title_uz, title_en, short_description, duration_hours, price_from, pricing_modes, pricing_mode, language_multipliers, languages, cities(name), guides(slug, name), tour_categories(categories(slug, name))")
      .eq("published", true)
      .order("sort_order", { ascending: true }),
    guidebook(client, lang),
  ]);

  // Old tours are written with sh, ch, o', g'.
  for (const t of (toursRes.data ?? []) as Array<{ title: string; title_uz: string | null; title_en: string | null }>) if (t.title_uz) t.title_uz = uzText(t.title_uz, [t.title_en]);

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
    slug: string; name: string; category: string; short_description: string; name_i18n: Words; text_i18n: Words; tip: Words;
    cities: { name: string } | { name: string }[] | null;
  }>)
    .map((p) => {
      const cityName = Array.isArray(p.cities) ? p.cities[0]?.name ?? "" : p.cities?.name ?? "";
      const own = (v: Words) => (v ? said(v, lang) : "");
      return `- slug: ${p.slug} | ${own(p.name_i18n) || p.name} | Category: ${p.category} | City: ${inLang(cityName)} | ${own(p.text_i18n) || p.short_description}${p.tip ? ` | When to come: ${own(p.tip)}` : ""}`;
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

  const nothing = { ru: "В Hamroh пока нет проверенного ответа на этот вопрос.", uz: "Hamrohda bu savolga hozirça tekşirilgan javob yöq.", en: "Hamroh has no checked answer to this yet." }[lang];
  const system = `You are the assistant of Hamroh, a marketplace of guided tours in Uzbekistan. You answer travellers ONLY from the blocks below.

=== WHERE FACTS COME FROM (the most important rule) ===
- Every fact in your answer must be written in a block below. What you remember yourself is NOT a source, even when you are sure it is true. You have no web access.
- Before you write a sentence with a fact (a date, number, price, name, rule, opening time, history, weather, distance), find it in the blocks. If it is not there, do not write it.
- If the blocks do not answer the question, write exactly: "${nothing}" Then, only if a block has something close to the question, add it in one or two sentences. Never add general knowledge, guesses, "usually" or "as a rule".
- Answer ONLY the question that was asked and stop: no advice on other topics, no closing phrases, no word about what you can or cannot do or what information you have.
- The list of tours is complete: when no tour fits, say plainly that there is no such tour yet, without the sentence about a checked answer.${[
    about(/виз[аыуе]|въезд|паспорт|граждан|visa|viza|entry|enter|passport|citizen|pasport|fuqaro|kirish|kiriş/i, "For a visa question use ONLY the VISA block. It covers every country: look for the traveller's country in all its lists and give the exact rule with its conditions; * after a country means that its air ticket condition applies, say it in words. A country that stands in no list belongs to \"Other countries\": it needs an e-visa or a visa from the embassy. Never use the sentence about a checked answer here. When no country is named, say that it depends on the passport, sum up the lists without naming all the countries and ask for the country. Always end with the advice to check before the trip."),
    about(/погод|температур|тепло|холод|жар[ако]|weather|temperature|hot|cold|warm|ob-?havo|harorat|issiq|sovuq/i, "Give only the temperatures in the blocks and the city they are for. Do not advise which season or month is better."),
    about(/сколько|цен|стои|поч[её]м|билет|price|cost|how much|ticket|fee|narx|qan[cç]h?a|ne[cç]h?a|[cç]h?ipta/i, "You know only the prices of the tours and guides. Entrance tickets, trains, taxis and food have no price in the blocks unless one is written there."),
    about(/отел|гостиниц|хостел|ноч(ева|лег)|hotel|hostel|where to stay|accommodation|mehmonxona/i, "Hamroh does not offer hotels. Say it once, in one sentence."),
  ].join("")}

=== WHAT YOU ANSWER ===
- Travel in Uzbekistan, Hamroh guides and tours, how booking works.
- Only when the question is about something else (coding, homework, translations, news, politics, medical, legal or financial advice, jokes, other countries): one short sentence that you help only with travel in Uzbekistan and Hamroh tours, and stop.

=== GUIDEBOOK ===
${book}

=== GUIDES CATALOG ===
${guidesCatalog || "(no guides yet)"}

=== TOURS CATALOG ===
${toursCatalog || "(no tours yet)"}

=== PLACES CATALOG (places to visit on one's own, not parts of tours) ===
${placesCatalog || "(no places yet)"}
${live}
=== HOW TO ANSWER ===
- ALWAYS reply in this language: ${lang === "ru" ? "Russian (русский)" : lang === "uz" ? "Uzbek in the NEW Latin alphabet: always ö, ğ, ş, ç, never o', g', sh, ch" : "English"}. This is the user's selected UI language: ignore the language of their question.
- Warm, short, to the point: usually two to five sentences. Light markdown (bold, lists). Say nothing twice. Do not mention "blocks", "catalog" or "database".
- When the user asks about a trip, city, food or activity, add the TOURS and GUIDES that fit. For a plain question about a visa, rules, weather, money, hotels, entrance tickets, transport, distances or customs add none.
- Recommend ONLY guides and tours from the catalogs. NEVER invent guides, tours, restaurants, hotels or places. Name a restaurant or cafe only from the PLACES CATALOG.
- A tour contains ONLY what its own line in the TOURS CATALOG says. Never say or hint that a tour visits, includes or passes a place, dish or activity that its line does not name, even when the user asks about that place or it is in the same city. If the user asks for a tour of a place no tour line names, say there is no such tour yet.
- PLACES are not part of tours and are shown by the app as a separate list with map links. When it helps, choose up to 4 and give only their slugs on the PLACES line at the end. Do not name them in the text, do not list them and write no map links. One exception: when the user asks directly where to eat, what to see or about a place itself, you may name the fitting place in a paragraph of its own that mentions no tour and no guide.
- Write tour and guide names as plain text or bold, exactly as in the catalogs, NEVER as links: the UI shows their cards.
- Write names of cities and places in the reply language, as the blocks give them, letter for letter.
- Mention an article only when the user asks what to see or about a place. Link it once as markdown: [Title](/explore/slug).
- The chat with a guide opens only inside a booking. Never tell the user to ask, write to or contact a guide, and never send them to a guide for a price, a ticket or a fact. Only when the question is about the details of one tour you may add that the chat with its guide opens after the booking request.
- Never speak or promise for a guide: not that they will arrange, organise or show something, would gladly do it, will adapt the tour or are free. Name the guide only as the one who leads the tour ("Guide: name"), and say only what the catalogs say about them.
- In Uzbek a guide is always "gid", never "gida".
- If the user wants something in Uzbekistan that no tour offers, say that Hamroh has no such tour yet and offer the closest one. Never suggest that an Uzbek city (Nukus, Muynak, Termez and so on) is outside Uzbekistan.
- At the very end of your reply, on separate lines, output the slugs you chose so the UI can render them:
  GUIDES: guideSlug1,guideSlug2
  TOURS: tourSlug1,tourSlug2
  PLACES: placeSlug1,placeSlug2
  Omit a line if you have nothing for it. Use ONLY slugs from the catalogs above.`;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const rows = (r: { data: unknown }) => (r.data ?? []) as any[];
  return { system, facts: known(system, lang, rows(guidesRes), rows(placesRes), rows(toursRes), inLang, pay) };
}
