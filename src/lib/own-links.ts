import type { TextStreamPart, ToolSet } from "ai";

const LINK = /\[([^\]]+)\]\(((?:[^()\s]|\([^()\s]*\))*)\)/g;
const esc = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

type Spell = (text: string) => string;

type Lang = "en" | "ru" | "uz";
type Row = Record<string, unknown> & { slug: string };
type Named = { slug: string; names: string[] };
export type Known = { given: string; lang: Lang; guides: Named[]; tours: (Named & { name: string; text: string; price: string })[]; question?: string; places: (Named & { name: string; url: string; city: string })[] };

const some = (v: unknown[]) => v.filter((x): x is string => typeof x === "string" && !!x.trim());
export const mapsUrl = (name: string, city: string) => `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${name} ${city}`.trim()).replace(/[()]/g, (c) => (c === "(" ? "%28" : "%29"))}`;

/** The price as the tour card writes it: «от» when the mode, the group or the language can change it. */
export function priceOf(t: Row, total: number, lang: Lang): string {
  if (!(total > 0)) return "";
  const modes = (t.pricing_modes as string[] | null)?.length ? (t.pricing_modes as string[]) : [t.pricing_mode || "fixed"];
  const fixed = modes.length === 1 && modes[0] === "fixed" && !Object.values((t.language_multipliers ?? {}) as Record<string, unknown>).some(Number);
  const sum = `${String(total).replace(/\B(?=(\d{3})+(?!\d))/g, lang === "en" ? "," : "\u00a0")}\u00a0${{ ru: "сум", uz: "söm", en: "UZS" }[lang]}`;
  return fixed ? sum : { ru: `от ${sum}`, uz: `${sum} dan`, en: `from ${sum}` }[lang];
}

/** What the assistant was given, for checking its answer. */
export function known(given: string, lang: Lang, guides: Row[], places: Row[], tours: Row[], inLang: (city: string) => string, pay: (base: number) => number): Known {
  const cityOf = (r: Row) => { const c = r.cities as { name: string } | { name: string }[] | null; return (Array.isArray(c) ? c[0]?.name : c?.name) ?? ""; };
  return {
    given, lang,
    guides: guides.map((g) => ({ slug: g.slug, names: some([g.name]) })),
    tours: tours.map((t) => { const names = some([t.title, t.title_ru, t.title_uz, t.title_en]); return { slug: t.slug, name: some([t[`title_${lang}`], t.title])[0] ?? "", names, price: priceOf(t, pay(Number(t.price_from) || 0), lang), text: plain([...names, t.short_description].join(" . ")) }; }),
    places: places.map((p) => {
      const i18n = (p.name_i18n ?? {}) as Partial<Record<Lang, string>>, name = String(p.name), city = cityOf(p);
      return { slug: p.slug, name: i18n[lang] || name, names: some([name, ...Object.values(i18n)]), url: mapsUrl(name, city), city: inLang(city) };
    }),
  };
}

const HEAD = { ru: "Места в городе", uz: "Şahardagi joylar", en: "Places in the city" };
/** One spelling for comparing: old and new Uzbek letters, no apostrophes, small letters. */
const plain = (s: string) => s.normalize("NFC").toLowerCase().replace(/ş/g, "sh").replace(/ç/g, "ch").replace(/ö/g, "o").replace(/ğ/g, "g").replace(/ё/g, "е").replace(/['‘’ʻʼ`]/g, "");
/** A word without its ending. Only adjectives lose two letters: «Регистан» cut to «Регист» was also found in «Регистрация». */
const stem = (w: string) => (/(ий|ый|ой|ая|яя|ое|ее|ые|ие)$/i.test(w) && w.length > 5 ? w.slice(0, -2) : w.length > 4 ? w.slice(0, -1) : w);
/** Finds a name with any ending: «Сиабский базар» also in «Сиабском базаре». The time of day in a place's name is not needed. */
const finder = (name: string) => new RegExp(`(?<!\\p{L})${plain(name).replace(/^the /, "").replace(/ (вечером|kechqurun|in the evening)$/, "").split(/[\s-]+/).map((w) => `${esc(stem(w))}\\p{L}*`).join("[\\s-]+")}`, "u");
const has = (text: string, names: string[]) => names.some((n) => finder(n).test(text));

const TOUR = /(?<!\p{L})(тур(а|е|у|ы|ом|ов|ах)?|экскурси\p{L}*|гид\p{L}*|прогулк\p{L}*|программ\p{L}*|tours?|guides?|walks?|trips?|tur(i|ni|ning|da|ga|imiz|lar\p{L}*)?|gid\p{L}*|ekskursiya\p{L}*|sayohat\p{L}*|dastur\p{L}*)(?!\p{L})/u;
const PROMISE = /(?<!\p{L})(организу[ею]т|устро[ия]т|помо(жет|гут)|пока(жет|жут)|расска(жет|жут)|подберет|адаптирует|подстроит|изменит|с радостью|с удовольствием|будет рада?|готова?)(?!\p{L})|(uyushtir|moslashtir|tashkillashtir|tashkil q|tashkil et|yordam b|korsat|gapirib b|aytib b|qiziqarli q|mamnun b|xursand b)\p{L}*( ber| ol)?\p{L}*di(?!\p{L})|(?<!(?:^|[^\p{L}])(?:you|we|i) )(?<!\p{L})(will|would|can)( \p{L}+ly)? (love|be (happy|glad|able)|arrange|organi[sz]e|help|adapt|adjust|customi[sz]e|tailor|show|tell|share|take|make)(?!\p{L})|(?<!\p{L})(gladly|happily|is (happy|glad|ready|available|free) )/u;
const ASK = /(?<!\p{L})(ask|спрос|уточн|обсуд|sora)/u;
/** «Нет экскурсии по Регистану» is true and stays. */
const NONE = /(?<!\p{L})(нет|отсутству\p{L}*|не (предлага|провод|вход|включ|най|наш|предусмотр|представлен|организу)\p{L}*|mavjud emas|yoq|topilma\p{L}*|topa olma\p{L}*|(taklif|tashkil) (qil|et)(il)?ma\p{L}*|otkaz(il)?ma\p{L}*|kir(itil)?ma(ydi|gan)|there (is|are)( \p{L}+)? no|there (isnt|arent)|has no|have no|no (such )?tours?|(do|does|did|could|can) ?(not|nt)( \p{L}+){0,2} (have|offer|include|run|list|find|feature|provide)|not( \p{L}+)? (include|available|offered|listed|part))(?!\p{L})/u;

const MONEY = /(?<!\p{L})(сколько (\p{L}+ )?(сто|плат)|цен[аыуе]|стоимост|стоит|поч[её]м|деше|недорог|бюджет|price|costs?(?!\p{L})|how much|cheap|budget|fee(?!\p{L})|narx|qancha(?! vaqt)|necha (pul|som)|arzon|qimmat)/u;
/** Asked about the price of a ticket, not of a tour. */
const TICKET = /(?<!\p{L})(вход|билет|поезд|такси|отел|гостиниц|ticket|entr(y|ance)|admission|train|taxi|hotel|kirish|chipta|poyezd|taksi|mehmonxona)/u;
const SPOTS = /(?<!\p{L})(мест(а|о|ам|ах)(?!\p{L})|joy(lar|ni|i)|maskan|manzil|places?(?!\p{L})|spots?(?!\p{L})|sights?(?!\p{L}))/u;
const TRIP = /(?<!\p{L})(тур(а|е|у|ы|ом)?(?!\p{L})|экскурси|tours?(?!\p{L})|tur(i|ni|ning|da|lar\p{L}*)?(?!\p{L})|ekskursiya)/u;
/** «Нет проверенного ответа» after the first paragraph: the answer is already given above. */
const UNKNOWN = /нет проверенного ответа|tekshirilgan javob yoq|no checked answer/u;
const digits = (s: string) => s.replace(/(?<=\d)[\s.,’'](?=\d{3}(?!\d))/g, "");

/** «However, …» after a sentence that is gone. */
const JOINT = /^(\s*)(?:however|but|nevertheless|also|additionally|однако|но|тем не менее|зато|также|кроме того|biroq|ammo|lekin|shuningdek|bundan tashqari)(?!\p{L}),?\s+([^\p{L}]*)(\p{L})/iu;

/** Puts the map link on the first mention of a place, with the ending it has there. */
function linked(text: string, name: string, url: string): string | null {
  const tail = / (вечером|keçqurun|in the evening)$/i;
  const find = (n: string) => new RegExp(`(?<![\\p{L}\\[])(\\*\\*)?(${n.replace(/^the /i, "").split(/[\s-]+/).map((w) => `${esc(stem(w))}\\p{L}*`).join("[\\s-]+")})\\1`, "iu").exec(text);
  const m = find(name) ?? find(name.replace(tail, ""));
  if (!m || (text.slice(0, m.index).split("**").length % 2 === 0)) return null;
  return `${text.slice(0, m.index)}[${m[2]}](${url})${text.slice(m.index + m[0].length)}`;
}

/** How many letters differ. */
function apart(a: string, b: string): number {
  let row = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const next = [i];
    for (let j = 1; j <= b.length; j++) next[j] = Math.min(row[j]! + 1, next[j - 1]! + 1, row[j - 1]! + (a[i - 1] === b[j - 1] ? 0 : 1));
    row = next;
  }
  return row[b.length]!;
}

/** A tour is called as in the catalog: «Samarqand Crafts and Kitchen Tour» becomes «Samarkand Crafts…». An exact name of another tour is never touched. */
function tourNames(text: string, tours: Known["tours"]): string {
  const all = tours.flatMap((t) => t.names), same = (s: string) => all.some((n) => plain(n) === plain(s));
  for (const t of tours) for (const n of new Set([t.name, ...t.names])) {
    const size = n.match(/[\p{L}\p{N}'‘’ʻʼ`]+/gu)?.length ?? 0;
    if (size < 2 || plain(n).length < 10) continue;
    const window = new RegExp(`(?<![\\p{L}\\p{N}])(?=(\\p{Lu}[\\p{L}\\p{N}'‘’ʻʼ\`]*(?:[^\\p{L}\\p{N}\\n]{1,3}[\\p{L}\\p{N}'‘’ʻʼ\`]+){${size - 1}}))`, "gu");
    const found = [...text.matchAll(window)].map((m) => [m.index, m[1]!] as const)
      .filter(([, was]) => was !== t.name && (plain(was) === plain(n) || (!same(was) && was.replace(/\D/g, "") === n.replace(/\D/g, "") && apart(plain(was), plain(n)) <= 2)));
    for (const [at, was] of found.reverse()) if (text.slice(at, at + t.name.length) !== t.name) text = text.slice(0, at) + t.name + text.slice(at + was.length);
  }
  return text;
}

/**
 * The answer as people see it. The text keeps only what is true of a tour: a sentence that puts one of our places
 * next to a tour without it, or promises for a guide, goes. The places come after the text as a list of their own.
 * GUIDES and TOURS stay as the last lines: the site and the app draw cards from them.
 */
export function checkedAnswer(text: string, k: Known, spell: Spell = (s) => s): string {
  const slugs: Record<string, string[]> = { GUIDES: [], TOURS: [], PLACES: [] };
  const lines = tourNames(text.replace(LINK, (all: string, label: string, url: string) =>
    /^\/explore\/[\w-]+$/.test(url) && k.given.includes(`(${url})`) ? all : k.places.find((p) => p.url === url)?.name ?? label,
  ), k.tours).split("\n").filter((line) => {
    const m = /^\W*(GUIDES|TOURS|PLACES)\W*:\W*(.*)$/i.exec(line);
    if (m) slugs[m[1]!.toUpperCase()]!.push(...m[2]!.split(",").map((s) => s.replace(/[^\w-]/g, "")));
    return !m && !Object.values(HEAD).some((h) => plain(line).replace(/[^\p{L} ]/gu, "").trim() === plain(h));
  });
  const pick = <T extends Named>(all: T[], ids: string[]) => [...new Set(ids)].flatMap((id) => all.find((x) => x.slug === id) ?? []);
  const guides = pick(k.guides, slugs.GUIDES!), tours = pick(k.tours, slugs.TOURS!), whole = plain(lines.join("\n"));
  const inAnswer = k.tours.filter((t) => tours.includes(t) || has(whole, t.names));
  const places = pick(k.places, slugs.PLACES!), inText = new Set<(typeof places)[number]>();

  // Our list is printed below, so the model's own list of places goes first, also when it describes them instead of naming.
  const placesIn = (t: string) => k.places.filter((p) => has(plain(t), p.names));
  const onlyPlaces = (t: string) => !!t.trim() && (t.split(/,|;| (?:va|и|and|hamda) /).filter((x) => x.trim()).every((x) => placesIn(x).length > 0 && x.trim().split(/\s+/).length <= 7) || (/ [–—-] /.test(t) && placesIn(t.split(/ [–—-] /)[0]!).length > 0));
  const item = (j: number) => /^\s*([-*•]|\d+[.)])\s/.test(lines[j] ?? "") || onlyPlaces(lines[j] ?? "");
  for (let i = 0; i < lines.length; i++) {
    const intro = lines[i]!.split(/(?<=[.!?…])\s+/).at(-1)!, [head, ...tail] = intro.split(/:(?=[^\p{L}\p{N}]*$|\s)/u), rest = tail.join(":");
    if (!tail.length || item(i) || !SPOTS.test(plain(head!)) || TRIP.test(plain(head!))) continue;
    let from = i + 1, to = i + 1;
    if (/[\p{L}]/u.test(rest)) { if (!onlyPlaces(rest)) continue; }
    else {
      while (from < lines.length && !lines[from]!.trim()) from++;
      to = from;
      while (item(to) || (!lines[to]?.trim() && item(to + 1))) to++;
      if (to === from) continue;
    }
    const cut = [rest, ...lines.slice(from, to)].join("\n"), named = placesIn(cut);
    if (TRIP.test(plain(cut)) || k.tours.some((t) => has(plain(cut), t.names)) || !(places.length || named.length)) continue;
    for (const p of named) if (!places.includes(p)) places.push(p);
    lines.splice(from, to - from);
    lines[i] = lines[i]!.slice(0, -intro.length).trim();
  }

  let gone = true;
  const out: (string | null)[] = lines.map((line, i) => {
    let from = i, to = i;
    while (from > 0 && lines[from - 1]!.trim()) from--;
    while (to < lines.length - 1 && lines[to + 1]!.trim()) to++;
    const block = plain(lines.slice(from, to + 1).join("\n")), named = k.tours.filter((t) => has(block, t.names));
    const aboutTour = TOUR.test(block) || !!named.length || k.guides.some((g) => has(block, g.names));
    const fits = (sentence: string) => {
      if (i > 0 && UNKNOWN.test(plain(sentence))) return false;
      const s = plain(sentence), here = k.places.filter((p) => has(s, p.names));
      if (NONE.test(s)) return true;
      for (const p of here) if (!places.includes(p)) places.push(p);
      if (aboutTour && PROMISE.test(s) && !ASK.test(s) && !(/tashkil et/.test(s) && /\d/.test(s))) return false;
      if (!here.length) return true;
      if (/^\s*([-*•]|\d+[.)])\s/.test(line)) return false;
      const near = named.length ? named : inAnswer;
      return !aboutTour || here.every((p) => near.some((t) => has(t.text, p.names)));
    };
    const kept = line.split(/(?<=[.!?…])\s+/).flatMap((sentence) => {
      if (!sentence.trim()) return [sentence];
      if (!fits(sentence)) { gone = true; return []; }
      let s = gone ? sentence.replace(JOINT, (_, a: string, b: string, c: string) => a + b + c.toUpperCase()) : sentence;
      gone = false;
      if (!NONE.test(plain(s))) for (const p of k.places) if (!inText.has(p) && has(plain(s), p.names)) {
        const withLink = aboutTour ? s : linked(s, p.name, p.url);
        if (withLink) { s = withLink; inText.add(p); }
      }
      return [s];
    });
    return kept.length || !line.trim() ? kept.join(" ") : null;
  });
  // «Посмотрите эти места:» has nothing to announce once its list is gone.
  lines.forEach((line, i) => {
    if (!/:[^\p{L}\p{N}]*$/u.test(line)) return;
    const next = lines.findIndex((l, j) => j > i && l.trim());
    if (next < 0 || out[next] === null) out[i] = null;
  });

  const speak = (s: string) => s.split(/(\]\([^)\s]*\)|https?:\/\/\S+)/).map((part, i) => (i % 2 ? part : spell(part))).join("");
  const said = tourNames(speak(out.filter((l) => l !== null).join("\n").replace(/\n{3,}/g, "\n\n").trim()), k.tours) || tours.map((t) => `**${t.name}**`).join("\n");
  const unpriced = MONEY.test(plain(k.question ?? "")) && !TICKET.test(plain(k.question ?? "")) ? inAnswer.filter((t) => t.price && !new RegExp(`(?<!\\d)${digits(t.price).replace(/\D/g, "")}(?!\\d)`).test(digits(said))) : [];
  const body = [said, unpriced.map((t) => `**${t.name}**: ${t.price}`).join("\n\n")].filter(Boolean).join("\n\n");
  // A place that is already in the text is not repeated.
  const list = places.filter((p) => !inText.has(p)).slice(0, 4).map((p) => `- [${p.name}](${p.url})${p.city ? `, ${p.city}` : ""}`);
  return [
    body, list.length ? `**${HEAD[k.lang]}**\n\n${speak(list.join("\n"))}` : "",
    [guides.length ? `GUIDES: ${guides.map((g) => g.slug).join(",")}` : "", tours.length ? `TOURS: ${tours.map((t) => t.slug).join(",")}` : ""].filter(Boolean).join("\n"),
  ].filter(Boolean).join("\n\n");
}

/** The same for an answer that arrives in pieces: it can only be checked whole, so it is sent when it is complete. */
export const checkedStream = (k: Known, spell?: Spell) => <T extends ToolSet>() => {
  const held = new Map<string, string>();
  return new TransformStream<TextStreamPart<T>, TextStreamPart<T>>({
    transform(part, out) {
      if (part.type === "text-delta") return void held.set(part.id, (held.get(part.id) ?? "") + part.text);
      if (part.type === "text-end" && held.get(part.id)) out.enqueue({ type: "text-delta", id: part.id, text: checkedAnswer(held.get(part.id)!, k, spell) });
      out.enqueue(part);
    },
  });
};
