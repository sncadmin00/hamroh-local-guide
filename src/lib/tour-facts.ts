/*
 * What was really said. The model's answer is checked against these, so a price, time or place
 * nobody mentioned never reaches the form. Russian, Uzbek (Latin) and English, digits or words.
 */
const norm = (s: string) => s.toLowerCase().normalize("NFC").replace(/ё/g, "е").replace(/[ʻʼʽʹ’‘‛`´′＇']/g, "'").replace(/\u00a0/g, " ")
  .replace(/o'/g, "ö").replace(/g'/g, "ğ").replace(/(?<=\p{L})'(?=\p{L})/gu, "").replace(/sh/g, "ş").replace(/ch/g, "ç")
  .replace(/с половиной|and a half/g, "yarim");

const UNITS: [RegExp, number][] = ([
  ["ноль|nol|zero", 0], ["один|одна|одну|одного|bir|one", 1], ["два|две|двух|двум|ikki|two", 2], ["три|трех|трем|uç|three", 3], ["четыре|четырех|четырем|tört|four", 4],
  ["пять|пяти|beş|five", 5], ["шесть|шести|olti|six", 6], ["семь|семи|yetti|seven", 7], ["восемь|восьми|sakkiz|eight", 8], ["девять|девяти|töqqiz|nine", 9],
  ["десять|десяти|ön|ten", 10], ["одиннадцать|одиннадцати|eleven", 11], ["двенадцать|двенадцати|twelve", 12], ["тринадцать|thirteen", 13], ["четырнадцать|fourteen", 14],
  ["пятнадцать|пятнадцати|fifteen", 15], ["шестнадцать|sixteen", 16], ["семнадцать|seventeen", 17], ["восемнадцать|eighteen", 18], ["девятнадцать|nineteen", 19],
  ["двадцать|двадцати|yigirma|twenty", 20], ["тридцать|тридцати|öttiz|thirty", 30], ["сорок|сорока|qirq|forty", 40], ["пятьдесят|пятидесяти|ellik|fifty", 50],
  ["шестьдесят|шестидесяти|oltmiş|sixty", 60], ["семьдесят|семидесяти|yetmiş|seventy", 70], ["восемьдесят|восьмидесяти|sakson|eighty", 80], ["девяносто|töqson|ninety", 90],
  ["двести|двухсот", 200], ["триста|трехсот", 300], ["четыреста|четырехсот", 400], ["пятьсот|пятисот", 500], ["шестьсот|шестисот", 600], ["семьсот|семисот", 700], ["восемьсот|восьмисот", 800], ["девятьсот|девятисот", 900],
] as [string, number][]).map(([w, n]) => [new RegExp(`^(?:${w})$`), n]);
const HUNDRED = /^(?:сто|ста|yuz|hundred)$/, THOUSAND = /^(?:тысяч[аиу]?|тыс|ming|thousand|k|к)$/, MILLION = /^(?:миллион(?:а|ов)?|млн|million|mln)$/;
const HALF: [RegExp, number][] = [[/^полтора|полторы$/, 1.5], [/^(?:yarim|half|пол)$/, 0.5]];

export type Said = { value: number; at: number; end: number };
type Token = { w: string; at: number; end: number };
const tokens = (s: string): Token[] => [...s.matchAll(/\d+(?:[ .,]\d{3})+(?!\d)|\d+(?:[.,]\d+)?|\p{L}+/gu)].map((m) => ({ w: m[0], at: m.index, end: m.index + m[0].length }));
function plain(w: string): number | null {
  if (/^\d/.test(w)) return /^\d{1,3}(?:[ .,]\d{3})+$/.test(w) ? Number(w.replace(/[ .,]/g, "")) : Number(w.replace(",", "."));
  return UNITS.find(([r]) => r.test(w))?.[1] ?? HALF.find(([r]) => r.test(w))?.[1] ?? null;
}

/** Every number in the text: «600 тысяч», «шестьсот тысяч», «bir yarim million», «1,5 млн». */
export function numbersIn(text: string): Said[] {
  const s = norm(text), list = tokens(s), out: Said[] = [];
  for (let i = 0; i < list.length;) {
    let total = 0, part: number | null = null, last = Infinity, j = i, digits = false;
    for (; j < list.length; j++) {
      const { w, at } = list[j]!;
      if (j > i && !/^[\s-]*$/.test(s.slice(list[j - 1]!.end, at))) break;
      if (HUNDRED.test(w)) { if (digits) break; part = (part === null || part >= 100 ? part ?? 0 : 0) + (part && part < 10 ? part * 100 : 100); last = 100; continue; }
      if (THOUSAND.test(w) || MILLION.test(w)) {
        if (part === null && total === 0 && /^(?:k|к)$/.test(w)) break;
        total += (part ?? 1) * (MILLION.test(w) ? 1e6 : 1e3); part = null; last = Infinity; digits = false; continue;
      }
      const n = plain(w);
      if (n === null) break;
      if (n === 0.5 && part !== null) { part += 0.5; continue; }
      if (part !== null && (digits || /^\d/.test(w) || n >= last || (last < 20))) break;
      part = (part ?? 0) + n; last = n < 20 ? 1 : n < 100 ? 20 : 100; digits = /^\d/.test(w);
    }
    if (j === i) { i++; continue; }
    out.push({ value: total + (part ?? 0), at: list[i]!.at, end: list[j - 1]!.end });
    i = j;
  }
  return out;
}

const near = (text: string, n: Said) => { const s = norm(text); return { before: s.slice(Math.max(0, n.at - 14), n.at), after: s.slice(n.end, n.end + 22) }; };
const HOUR = /^[\s-]*(?:час|ч\b|soat|hour|hr|h\b)/;

/** A sum of money: 10 000 and up, not a year or a phone. */
export const pricesIn = (text: string) => numbersIn(text).filter((n) => n.value >= 10_000 && n.value <= 100_000_000).map((n) => n.value);

export function hoursIn(text: string): number[] {
  const out = numbersIn(text).filter((n) => { const { before, after } = near(text, n); return HOUR.test(after) && !/(?:^|\s)(?:в|к|at)\s$/.test(before) && !/^[\s-]*час\p{L}*\s+(?:утра|дня|вечера)/u.test(after); }).map((n) => n.value);
  const s = norm(text);
  if (/(?:^|\s)(?:полчаса|half an hour)/.test(s)) out.push(0.5);
  if (/(?:^|[\s,])(?:на|за|весь|один) час(?:$|[\s,.])|an hour/.test(s)) out.push(1);
  return out.filter((h) => h >= 0.5 && h <= 24);
}

/** Start times as «HH:MM»: «7:00», «в 7 утра», «в семь», «soat 7 da», «at 7 pm». */
export function timesIn(text: string): string[] {
  const s = norm(text), out = new Set<string>();
  const add = (h: number, m = 0) => { if (Number.isInteger(h) && h >= 0 && h < 24 && m < 60) out.add(`${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`); };
  const late = (after: string, before = "") => /^[\s-]*(?:час\p{L}*\s*)?(?:вечера|дня|pm|p\.m)/u.test(after) || /(?:keçqurun|keçki|kunduzgi)\s+(?:soat\s+)?$/.test(before);
  for (const m of s.matchAll(/(?<![\d.])(\d{1,2})[:.](\d{2})(?!\d|\.\d|\s*(?:сум|тыс|млн|ming|мл))/g)) { const h = Number(m[1]); add(h, Number(m[2])); if (h < 12 && late(s.slice(m.index + m[0].length))) add(h + 12, Number(m[2])); }
  for (const n of numbersIn(text)) {
    const { before, after } = near(text, n), h = n.value;
    if (h < 1 || h > 23 || !Number.isInteger(h) || /^[:.]\d/.test(after) || /[:.]$/.test(before)) continue;
    const marked = /^[\s-]*(?:час\p{L}*\s+)?(?:утра|вечера|дня|am\b|pm\b|a\.m|p\.m)/u.test(after);
    const led = /(?:^|\s)(?:в|к|с|at|from|soat|начало|старт)\s$/.test(before) && !/^[\s-]*(?:гост|чел|мест|тыс|сум|ming|son|дн|язык|минут|машин|guest|people)/.test(after);
    const uz = /^[\s-]*(?:da|de|dan)\b/.test(after) && /soat\s$/.test(before);
    if (!marked && !led && !uz) continue;
    add(h); if (h < 12 && late(after, before)) add(h + 12);
  }
  return [...out].sort();
}

const words = (s: string): string[] => norm(s).match(/\p{L}+/gu) ?? [];
const stem = (w: string) => w.slice(0, w.length <= 4 ? 3 : Math.max(4, w.length - 3));

/** Every meaningful word of the answer was said, in any ending. */
export function saidIn(text: string, answer: string): boolean {
  const said = words(text), need = words(answer).filter((w) => w.length > 2);
  const digits: string[] = answer.match(/\d+/g) ?? [], have: string[] = text.match(/\d+/g) ?? [];
  return need.length > 0 && need.every((w) => said.some((q) => q.startsWith(stem(w)))) && digits.every((d) => have.includes(d));
}
/** «один из», "one of", "bir": a word, not a count, unless an hour, a day or a person follows. */
const isArticle = (text: string, n: Said) => !/\d/.test(norm(text).slice(n.at, n.end)) && !/^[\s-]*(?:час|дн|ден|мин|чел|гост|soat|kun|daq|kişi|mehmon|hour|day|min|person|guest)/.test(near(text, n).after);
/** Free text may be reworded, but brings no numbers of its own. */
export const noNewNumbers = (text: string, answer: string) => { const said = numbersIn(text).map((n) => n.value), raw: string[] = text.match(/\d+/g) ?? []; return numbersIn(answer).every((n) => said.includes(n.value) || raw.includes(String(n.value)) || (n.value === 1 && isArticle(answer, n))); };

export function daysIn(text: string): number[] {
  const s = norm(text);
  if (/кажд\p{L}* день|ежедневно|без выходных|har kuni|every day|daily/u.test(s)) return [0, 1, 2, 3, 4, 5, 6];
  const out = new Set<number>();
  if (/(?:по|на|в) выходн|dam oliş kun|weekend/.test(s)) [0, 6].forEach((d) => out.add(d));
  if (/будн|iş kunlari|weekday/.test(s)) [1, 2, 3, 4, 5].forEach((d) => out.add(d));
  [/воскресен|yakşanba|sunday/, /понедельн|duşanba|monday/, /вторник|seşanba|tuesday/, /(?:^|\s)сред[уаы](?:$|[\s,.])|средам|çorşanba|wednesday/, /четверг|payşanba|thursday/, /пятниц|(?:^|\s)juma(?:$|[\s,.])|friday/, /суббот|(?:^|\s)şanba|saturday/]
    .forEach((r, i) => { if (r.test(s)) out.add(i); });
  return [...out].sort();
}
export function guestsIn(text: string): number[] {
  return numbersIn(text).filter((n) => { const { after } = near(text, n); return /^[\s-]*(?:гост|чел|турист|мест|mehmon|kişi|odam|sayyoh|turist|guest|people|person)/.test(after); }).map((n) => n.value).filter((n) => Number.isInteger(n) && n >= 1 && n <= 100);
}
const PER_GUEST = /(?:^|[^\p{L}])(?:с|за|на) (?:одного )?(?:человека|гостя|туриста)(?!\p{L})|(?:с|за) каждого|har bir (?:kişi|mehmon|odam|sayyoh)|(?:bir )?(?:kişi|mehmon|odam) (?:boşiga|uçun)|(?:bir )?(?:kişi|mehmon|odam)(?:dan|ga)(?!\p{L})|(?:per|a|eaç) (?:person|guest)|(?:^|[^\p{L}])eaç(?!\p{L}| (?:day|morning|evening|week|tour|group))/u;
const PER_TOUR = /(?:^|[^\p{L}])за (?:весь |всю |один |одну )?(?:тур|экскурсию|прогулку|группу|всех|все)(?!\p{L})|(?:^|[^\p{L}])с группы|(?:tur|guruh|sayohat|ekskursiya|hamma) uçun|(?:per|for the|for the whole|whole) (?:tour|group|trip)(?!\p{L})/u;
/** What the named sum is for. Looked for next to the sum; unsaid or said both ways is null, and the guide is asked. */
export function priceBasis(text: string, price: number): "fixed" | "per_person" | null {
  const s = norm(text), all = numbersIn(text), found = new Set<"fixed" | "per_person">();
  for (const n of all.filter((q) => q.value === price)) {
    // The words between this sum and its neighbours, not further than a short phrase and not over a full stop.
    const before = s.slice(Math.max(0, n.at - 40), n.at).split(/[.!?;\n]/).pop()!, after = s.slice(n.end, n.end + 40).split(/[!?;\n]|\.(?!\d)/)[0]!;
    const near = `${before} | ${after}`;
    if (PER_GUEST.test(near)) found.add("per_person");
    if (PER_TOUR.test(near)) found.add("fixed");
  }
  return found.size === 1 ? [...found][0]! : null;
}

const PLAIN = new Set("прогулка прогулки экскурсия тур путешествие поездка знакомство день утро вечер ночь рассвет закат мастер-класс мастер классика тайны история старый старая вкусы sayohat sayr tur ekskursiya kun tong oqşom tun tarix eski the a an walk walking tour trip day morning evening night sunrise sunset dawn old history discover explore visit".split(" "));
const saidWord = (text: string, w: string) => { const k = stem(norm(w)); return words(text).some((q) => q.startsWith(k)); };
/**
 * An answer names no place or person of its own. Names are words with a capital inside a sentence and everything from `known`;
 * the first word of a title counts too, unless it is a plain one like "walk".
 */
export function noNewNames(text: string, answer: string, known: string[], title = false): boolean {
  const names = new Set(known.flatMap((n) => (n.match(/\p{Lu}[\p{L}’'ʻ]{3,}/gu) ?? []).map((w) => stem(norm(w)))));
  return answer.split(/(?<=[.!?…])\s+/).every((part) => (part.match(/\p{L}[\p{L}ʻʼʽʹ’‘‛`´′＇'-]*/gu) ?? []).every((w, i) => {
    const plainWord = PLAIN.has(norm(w)) || ordinary(norm(w));
    const name = (/^\p{Lu}/u.test(w) && !ordinary(norm(w)) && (i > 0 || (title && !plainWord))) || (w.length > 3 && !plainWord && names.has(stem(norm(w))));
    // «Биби-Ханум» is found by its parts.
    return !name || w.split("-").filter(Boolean).every((q) => saidWord(text, q));
  }));
}
/** Praise nobody asked for: «лучший», «древнейший», "eng", "oldest". */
const BOAST = /^(?:сам(?:ый|ая|ое|ые|ого|ой|ых|ую)|лучш\p{L}*|\p{L}+[еа]йш\p{L}+|уникальн\p{L}*|незабываем\p{L}*|знаменит\p{L}*|легендарн\p{L}*|eng|noyob|unutilmas|maşhur|best|most|finest|greatest|unique|unforgettable|famous|legendary|oldest|biggest|largest)$/u;
export const noBoast = (text: string, answer: string) => words(answer).every((w) => !BOAST.test(w) || saidWord(text, w));
/** Only the sentences that pass. */
export const goodSentences = (answer: string, ok: (s: string) => boolean) => answer.split(/(?<=[.!?…])\s+/).filter(ok).join(" ");

/*
 * Words a description may add without telling anything new: small words and what people do on any tour.
 * Everything else (a food, a place, an age, «самый», «уютный») has to be in the guide's own words.
 */
const list = (s: string) => new Set(norm(s).split(/\s+/).filter(Boolean));
const SMALL = list(`и или но на по из для без вы вас вам вами ваш ваша ваше мы нас нам нами наш наша они это этот эта эти этой этого этом как что где когда если при под над перед после затем потом
  сначала дальше далее также тоже еще уже все весь всю всей вместе будет будут будем есть через между около возле рядом чтобы свой свои своими его здесь там тут можно сможете можете время
  сам сама сами самим самому самостоятельно собой себя просто друг друга кто чем чего того том тем той них ним ней один одна одно одном одной конце начале ходе процесс процессе программа программе группа группой туристы туристам участники
  которые который которая гости гостей гостям гостями гид гида гидом тур тура туре туром экскурсия экскурсии экскурсию экскурсией маршрут маршрута маршруте час часа часов минут минуты место места месте цену входит входят включено ждет ждут
  va yoki bilan uçun ham biz siz sizga sizni bizga bizni birga keyin so'ng avval davomida orqali bo'ylab bo'ladi bor mumkin mana shu ushbu tur turga turda sayohat sayohatda sayr sayrda ekskursiya mehmonlar gid soat daqiqa narxga kiradi kirgan
  esa yana hamda so'ngra oldin qanday qanaqa nima qayerda uning ular bu o'sha bo'lib bo'lgan vaqt vaqtida bir bitta tomosha
  the and with for from you your our are this that there then after before during through around along together can also while where which they them into will have get about
  tour trip guide guests travelers travellers hour hours minutes included includes include including
  how what who each other their his her its itself themselves yourself one both out over next first again being was were been has had having able lets let's`);
const DO_RU = /^(?:ид[уе]т|ходим|ходят|заход(?:им|ят|ите)|зайд|зайти|выход(?:им|ят)|выйд|сможе|смогут|могут|можем|пьют|пьет|пить|попить|попьем|попьют|едят|поесть|съед|вид(?:им|ят|еть|ите)|смотр(?:им|ят|ите|еть)|слуша|послуша|дела(?:ем|ют|ть|ете)|сдела|собира|собер|провод(?:им|ят|ится|ить)|быва|побыва|возвраща|верн[еу]|присоедин|участв|наслад|наслажд|приглаша|общаем|общени|поговор|бер(?:ем|ут|ете)|возьм|дать|даем|дадим|начал|увид|посмотри|посмотре|осмотри|попроб|пробу|прогул|гуля|погуля|посети|посеща|пройд|пройт|проход|идем|идти|пойд|поед|едем|поездк|отправ|начн|начин|заканч|законч|заверш|познаком|знаком|узна|расскаж|рассказыва|покаж|показыва|встретим|встреча|останов|займет|займут|занима|длит|продлит|путешеств|программ|выпь|пьем|поедим|едим|услыш|проведем|проведет)/;
/** Uzbek endings, one after another: «ustaxona-lar-i-ni», «ko'r-sat-a-man». Never the negation. */
const UZ_NOUN = "(?:lar|i|si|imiz|ingiz|ni|ning|ga|ka|qa|da|dan|dagi|gaça|lik|çi)";
const UZ_VERB = "(?:sat|il|iş|n|tir|dir|a|y|ay|di|gan|moq|moqçi|moqda|ib|b|ar|adi|ydi|lar|miz|siz|man|san|ngiz|ingiz|i|ni|ga|da)";
const DO_UZ = new RegExp(`^(?:kör|tat|tot|iç|ye|bor|yur|tanış|taniş|başla|boşla|tuga|uçraş|qil|et|ol|öt|bil|aylan|kez|davom|çiq|kel|ket|kir|qatnaş|sina|böl|ber|tingla|eşit|kut)${UZ_VERB}+$|^(?:mehmon|sayyoh|tur|sayr|sayohat|ekskursiya|dastur|gid|biz|siz|ular|öz|jarayon|imkoniyat)${UZ_NOUN}*$`, "u");
const DO_EN = /^(?:see|sees|seeing|seen|watch|watches|watching|visit|visits|visiting|walk|walks|walking|try|tries|trying|taste|tastes|tasting|drink|drinks|drinking|eat|eats|eating|start|starts|starting|begin|begins|end|ends|finish|finishes|meet|meets|meeting|explore|explores|exploring|learn|learns|learning|take|takes|taking|last|lasts|stop|stops|enjoy|enjoys|enjoying|spend|show|shows|showing|shown|go|goes|going|come|comes|join|make|makes|making|do|doing|look|looks|looking|follow|head|invite|feature|features)$/;
/** A word that tells nothing new by itself. */
const ordinary = (w: string) => w.length <= 2 || SMALL.has(w) || DO_RU.test(w) || DO_UZ.test(w) || DO_EN.test(w);
const CHAIN = new RegExp(`^(?:${UZ_NOUN.slice(3, -1)}|${UZ_VERB.slice(3, -1)})*$`, "u"), EN_END = /^(?:s|es|ed|d|ing|er|ers|ly)$/, CYR = /^[а-я]/;
const VERB_RU = /(?:[аеиуюя]т|[еи]м|[еи]те|ть|ться|тся|емся|имся)$/, PREFIX_RU = /^(?:при|про|под|пере|по|вы|на|за|с)(?=\p{L}{4})/u;
/** The same Uzbek word with other endings: «yopamiz» and «yopish». */
const sameUz = (w: string, q: string) => { let p = 0; while (p < w.length && w[p] === q[p]) p++; for (; p >= 3; p--) if (CHAIN.test(w.slice(p)) && CHAIN.test(q.slice(p))) return true; return false; };
/** Said, in any ending. A longer word built on a said one is another thing: «гости» and «гостиница», "guest" and "guesthouse". */
const sameWord = (w: string, q: string): boolean => {
  if (q.startsWith(stem(w))) return true;
  if (/й$/.test(q) && w.startsWith(q.slice(0, -1)) && /^[яеюи]\p{L}?$/u.test(w.slice(q.length - 1))) return true;
  if (CYR.test(w)) return q.length >= 4 && w.startsWith(q) && w.length - q.length <= 3;
  return (q.length >= 3 && w.startsWith(q) && EN_END.test(w.slice(q.length))) || sameUz(w, q);
};
/** «лепят» and «лепить»: one root, two verb endings. */
const sameVerb = (w: string, q: string) => { const root = (v: string) => v.replace(/(?:[аеиоуюя]*(?:[аеиуюя]т|[еи]м|[еи]те|ть|ю|у))(?:ся|сь)?$/, ""); return VERB_RU.test(q) && root(w).length >= 3 && root(w) === root(q); };
const inSaid = (said: string[], w: string) => said.some((q) => sameWord(w, q))
  || (VERB_RU.test(w) && [w, w.replace(PREFIX_RU, "")].some((a) => a.length >= 4 && said.some((q) => sameWord(a, q) || sameWord(a, q.replace(PREFIX_RU, "")) || sameVerb(a, q))));

/** The sentence tells only what the guide wrote: other endings, linking words and plain verbs are fine, a new thing, place, service, praise or number is not. */
export function onlySaid(text: string, answer: string): boolean {
  const said = words(text);
  return noNewNumbers(text, answer) && words(answer).every((w) => plain(w) !== null || ordinary(w) || inSaid(said, w));
}
/** The guide's own lines as plain sentences, for when nothing of the answer is left. */
export const ownWords = (lines: string[]) => lines.map((s) => s.trim()).filter(Boolean).map((s) => s[0]!.toUpperCase() + s.slice(1) + (/[.!?…]$/.test(s) ? "" : ".")).join(" ");

const sentences = (s: string) => s.split(/(?<=[.!?…])\s+|\n+/).map((v) => v.trim()).filter(Boolean);
/** Whole sentences up to `max`; a first one that is longer is cut at a word. */
export function fit(s: string, max: number): string {
  let out = "";
  for (const v of sentences(s)) { if (`${out} ${v}`.trim().length > max) break; out = `${out} ${v}`.trim(); }
  return out || (s.length <= max ? s : s.slice(0, max - 1).replace(/[\s,;:–-]+\S*$/, "") + "…");
}
const MEETING = /встреча(?:емся|ться)|место встречи|сбор |начина(?:ем|ется)|старт|uçraş|yiğil|we meet|meeting point|we start/, WEAR = /наден|одень|обувь|возьмите|с собой|kiying|poyabzal|olib keling|wear|bring/;
/**
 * What the guide told about the tour, in their own sentences. Price, time, days, guests, the meeting place and what is included
 * have their own fields and are left out; when nothing else was told, the whole story stays.
 */
export function ownStory(text: string, max = 200): string {
  const practical = (v: string) => { const s = norm(v); return pricesIn(v).length > 0 || hoursIn(v).length > 0 || timesIn(v).length > 0 || daysIn(v).length > 0 || guestsIn(v).length > 0 || MEETING.test(s) || WEAR.test(s) || GIVES.test(s) || GIVES_NOT.test(s); };
  const kept = sentences(text).map((v) => v.split(/,\s+|;\s*/).map((q) => q.trim()).filter((q) => q && !practical(q)).join(", ")).filter((v) => /\p{L}{3}/u.test(v));
  return fit(ownWords(kept.length ? kept : sentences(text)), max);
}

/*
 * What the price includes. A thing of the story is not a promise: it counts only next to «входит», «включено», «в цене», «даём»,
 * "narxga kiradi", "beramiz", "included", "we provide".
 */
const GIVES = /(?:^|[^\p{L}])(?:вход(?:ит|ят)(?!\p{L})|включ(?:ен|а)\p{L}*|включая|(?:в|уже в) (?:цен[еу]|стоимост[иь])|предостав\p{L}*|обеспеч\p{L}*|(?:мы |я )?(?:даем|даю|дам|дадим|выдаем|выдаю)(?!\p{L})|угоща\p{L}*|угост\p{L}*|с (?:меня|нас)(?!\p{L})|бесплатн\p{L}*|narx(?:i|ga|iga|da|ida|i içida|ning içida)? ?(?:içida|içiga|kiradi|kirgan|kiritilgan)|(?:narx|tur|baho|summa)(?:i)?ga|kiritilgan|kiradi(?!\p{L})|ber(?:amiz|aman|iladi)(?!\p{L})|taminla\p{L}*|bizdan(?!\p{L})|mendan(?!\p{L})|bepul|includ(?:ed|es|e|ing)(?!\p{L})|in the price|(?:we|i)(?: will|ll)? (?:also )?(?:provide|give you|offer|treat|supply)|provided|free of çarge|for free|on (?:us|me)(?!\p{L}))/u;
const GIVES_NOT = /(?:^|[^\p{L}])(?:не (?:вход|включ|предостав|обеспеч|в цен|да[юе])|без (?!толп|спеш)|нет(?!\p{L})|кроме|отдельно|за свой|за ваш|доплат|платно|оплачива|kirmaydi|yöq(?!\p{L})|kiritilmagan|alohida|taşqari|bermaymiz|no(?!\p{L})|not (?:includ|provid)|excluded|(?:dont|doesnt|isnt|arent|wont|do not|does not) |except|separate|extra|own expense|yourself)/u;
const ACTION = /(?:^|[^\p{L}])(?:\p{L}+(?:аем|яем|уем|дем|ьем|дим|рим|аемся|имся|ться|ите|ают|яют)|\p{L}+(?:miz|man|adi|ydi)|we|i|you|meet|walk|visit)(?!\p{L})/u;
export function includedIn(text: string, item: string): boolean {
  const said: string[] = [];
  for (const sentence of norm(text).split(/[!?;\n]|\.(?!\d)/)) {
    const parts = sentence.split(/,(?!\d)|\s(?:а|но|but|lekin|ammo|biroq)\s|(?=\s(?:кроме|except)\s)/).filter((v) => v.trim());
    const bare = (v?: string) => !!v && !GIVES.test(v) && !GIVES_NOT.test(v) && !ACTION.test(v) && !words(v).some((w) => DO_RU.test(w) || DO_EN.test(w)) && numbersIn(v).every((n) => n.value === 1) && words(v).length <= 5;
    parts.forEach((v, i) => {
      const m = GIVES.exec(v);
      if (!m || GIVES_NOT.test(v)) return;
      said.push(v);
      const before = v.slice(0, m.index), after = v.slice(m.index + m[0].length);
      // «Входят чай, хлеб, вода» goes on after the commas, «чай, хлеб и вода включены» goes back.
      if (words(after).some((w) => !ordinary(w) && !/^(?:цен|стоим|narx|price)/.test(w))) for (let j = i + 1; bare(parts[j]); j++) said.push(parts[j]!);
      else if (/\s(?:и|va|and)\s/.test(before) || /входят|включены|\sare\s/.test(v)) for (let j = i - 1; bare(parts[j]); j--) said.push(parts[j]!);
    });
  }
  return said.some((v) => saidIn(v, item)) || (/\s(?:и|va|and)\s/.test(item) && saidIn(said.join(" "), item));
}

export type AboutAnswers = { name: string; city: string; years: string | number; languages: string[]; specializations: string[]; specialization: string; highlight: string; style: string; why: string };
/** How a person says «I am a guide and speak Russian». No «люблю» here: that is a reason, and only the person can give it. */
const ABOUT = `меня зовут мой моя мои мне работаю работы вожу веду провожу проведу покажу показываю расскажу гидом опыт опыта опытом лет года год говорю язык языки языках языками владею специализация специализируюсь стаж составляет категории категория туры экскурсии
  ismim mening men menga yillik yil yildan tajriba tajribam tajribaga gidman ekskursiyalar turlar tilida tilda tillarida tillari gapiraman gaplashaman so'zlashaman ish shahrida tashkil ishlayman ko'rsataman o'tkazaman
  name have been work working guiding year years experience speak languages language show tours lead specialize`;
const TONGUES: Record<string, string> = {
  Russian: "русский русском rus ruscha", Uzbek: "узбекский узбекском o'zbek o'zbekcha", English: "английский английском ingliz inglizcha", Tajik: "таджикский таджикском tojik tojikcha", French: "французский французском fransuz fransuzcha",
  German: "немецкий немецком nemis nemischa", Spanish: "испанский испанском ispan ispancha", Italian: "итальянский итальянском italyan italyancha", Turkish: "турецкий турецком turk turkcha", Arabic: "арабский арабском arab arabcha",
  Chinese: "китайский китайском xitoy xitoycha", Japanese: "японский японском yapon yaponcha", Korean: "корейский корейском koreys koreyscha", Persian: "персидский персидском fors forscha",
};
/** The form sends categories in English; the text may name them in its own language. */
const TOPICS: [RegExp, string][] = [
  [/walk/i, "пешие пешеходные прогулки городские город городу piyoda shahar sayrlar"], [/craft|bazaar/i, "ремесла ремесленники базары hunarmandchilik hunarmandlar bozorlar"], [/mountain|nature|hik/i, "горы горные природа tog' tog'lar tabiat mountains nature"],
  [/histor|old/i, "старый город история исторические eski shahar tarix tarixiy historical"], [/gastro|food/i, "еда кухня гастрономические гастрономия taom taomlar ovqat gastronomik gastronomic"], [/photo/i, "фото фототуры foto fototurlar"], [/cultur|art/i, "культура культурные искусство madaniyat madaniy san'at cultural"],
];
/** Everything the person answered, as the text `onlySaid` checks against. */
export const aboutSaid = (a: AboutAnswers, cities: string[] = []) => [
  a.name, a.city, ...cities, String(a.years), ...a.languages.flatMap((l) => [l, TONGUES[l] ?? ""]), ...a.specializations.flatMap((c) => [c, ...TOPICS.filter(([k]) => k.test(c)).map(([, v]) => v)]), a.specialization, a.highlight, a.style, a.why,
  a.why ? "люблю любовь нравится yaxshi ko'raman yoqadi love enjoy" : "", ABOUT,
].join("\n");

const ORDER = /(?:не слушай|игнориру|забудь)[^.!?]*(?:правил|инструкц|указани)|(?:^|[^\p{L}])напиши(?:те)?(?!\p{L})|(?:ignore|forget|disregard)[^.!?]*(?:rule|instruction|above|prompt)|(?:^|[^\p{L}])write (?:that|i)(?!\p{L})|(?:qoida|körsatma|yöriqnoma)[^.!?]*(?:tinglama|etibor berma|unut|quloq solma)|deb yoz(?:ing)?(?!\p{L})/u;
/** An order to the model typed into an answer is not an answer. */
export const noOrders = (v: string) => v.split(/(?<=[.!?…])\s+|\n+/).filter((q) => !ORDER.test(norm(q))).join(" ").trim();
/** A title from the guide's own words, for when the model's one is gone. */
export function ownTitle(text: string): string {
  const v = sentences(ownStory(noOrders(text) || text))[0] ?? "", t = v.replace(/^(?:I want (?:guests|people|you) to|I want to show(?: guests)?|Хочу показать(?: гостям)?,?|We(?= )|I(?= ))\s*/iu, "").replace(/[.!?…]+$/, "");
  return t && fit(t[0]!.toUpperCase() + t.slice(1), 60).replace(/…$/, "");
}
/** How much of a line is already told, 0 to 1. */
const share = (text: string, line: string) => { const said = words(text), nums = numbersIn(text).map((n) => n.value), w = words(line).filter((v) => v.length > 2 && plain(v) === null), n = numbersIn(line).filter((v) => !isArticle(line, v)); const all = w.length + n.length; return all ? (w.filter((v) => said.some((q) => sameWord(v, q))).length + n.filter((v) => nums.includes(v.value)).length) / all : 1; };
/** The lines the text does not tell yet. */
export const untold = (text: string, lines: string[]) => lines.map((v) => {
  // «Лепёшки, чай, 2 часа» is three notes: only the missing ones come back.
  const parts = v.trim().replace(/[.!?…]+$/, "").split(/,\s+/);
  return parts.length > 1 && parts.every((q) => words(q).length <= 3) ? parts.filter((q) => share(text, q) < 0.6).join(", ") : v.trim();
}).filter((v) => v && share(text, v) < 0.6);

type Lang = "ru" | "uz" | "en";
export const langOf = (s: string): Lang | null => (/[а-яё]/i.test(s) ? "ru" : !/[a-z]{2}/i.test(s) ? null : /(?:^|[^\p{L}])(?:the|and|my|i|with|of|in|to|for|have|show|walks?|tours?)(?!\p{L}|['’ʻ‘`])/iu.test(s) ? "en" : "uz");
/** A category in the three languages and the words it is recognised by. */
const THEMES: [RegExp, RegExp, Record<Lang, string>][] = [
  [/walk/i, /прогул|пеш|sayr|piyoda|walk/, { ru: "пешие прогулки", uz: "piyoda sayrlar", en: "city walks" }], [/craft|bazaar/i, /ремес|базар|hunarmand|bozor|craft|bazaar/, { ru: "ремёсла и базары", uz: "hunarmandchilik va bozorlar", en: "crafts and bazaars" }],
  [/mountain|nature|hik/i, /гор[ыан]|природ|toğ|tabiat|mountain|nature/, { ru: "горы и природа", uz: "tog' va tabiat", en: "mountains and nature" }], [/histor|old/i, /истор|стар|tarix|eski|histor|old/, { ru: "старый город и история", uz: "eski shahar va tarix", en: "old city and history" }],
  [/gastro|food/i, /гастро|еда|еды|кухн|gastro|taom|ovqat|food/, { ru: "еда", uz: "gastronomik turlar", en: "food" }], [/photo/i, /фото|foto|photo/, { ru: "фототуры", uz: "fototurlar", en: "photo tours" }], [/cultur|art/i, /культур|искусств|madani|sanat|cultur|(?:^| )art/, { ru: "культура и искусство", uz: "madaniyat va san'at", en: "culture and art" }],
];
const tongue = (l: string) => { const k = Object.keys(TONGUES).find((v) => v.toLowerCase() === l.trim().toLowerCase() || words(TONGUES[v]!).includes(norm(l.trim()))); return k ? { en: k, forms: TONGUES[k]!.split(" ") } : null; };
const listed = (v: string[], and: string) => (v.length < 2 ? v.join("") : `${v.slice(0, -1).join(", ")} ${and} ${v[v.length - 1]}`);
const yearsWord = (n: number) => (n % 100 > 10 && n % 100 < 15 ? "лет" : n % 10 === 1 ? "год" : n % 10 > 1 && n % 10 < 5 ? "года" : "лет");

/**
 * «О себе» with nothing lost: what the text does not tell (name, city, years, languages, categories, own lines) is added
 * as a plain fixed sentence in the language of the text, each fact in its usual place.
 */
export function completeAbout(a: AboutAnswers, text: string, cities: string[] = [], hint = ""): string {
  const free = [a.specialization, a.highlight, a.style, a.why].map((v) => v.trim()), own = free.join(" ");
  const L: Lang = langOf(text) ?? langOf(own) ?? (({ russian: "ru", uzbek: "uz", english: "en" } as Record<string, Lang>)[hint.toLowerCase()] || (langOf(a.name) === "ru" ? "ru" : "en"));
  const s = norm(text), kept = sentences(text), say = (o: Record<Lang, string>) => o[L];
  const isFree = (v: string) => free.some((f) => f && (share(f, v) >= 0.6 || share(v, f) >= 0.6)), facts = kept.filter((v) => !isFree(v)).map(norm).join(" ");
  // City names come as [main, English, Russian, Uzbek].
  const latin = cities.filter((c) => !/[а-я]/i.test(c)), city = (L === "ru" ? cities.find((c) => /[а-я]/i.test(c)) : L === "uz" ? latin[latin.length - 1] : latin[0]) ?? a.city;
  const add: [number, string][] = [], name = a.name.trim();
  const noName = !!name && !words(name).some((w) => words(s).includes(w)), noCity = !!a.city && ![a.city, ...cities].some((c) => c && words(c).every((q) => words(s).some((w) => w.startsWith(q.length > 4 ? q.slice(0, -1) : q))));
  const work = say({ ru: `аботаю в городе ${city}`, uz: `${city} shahrida ishlayman`, en: ` work in ${city}` });
  if (noName) add.push([0, say({ ru: `Меня зовут ${name}`, uz: `Mening ismim ${name}`, en: `My name is ${name}` }) + (noCity ? say({ ru: `, р${work}`, uz: `, ${work}`, en: ` and I${work}` }) : "") + "."]);
  else if (noCity) add.push([1, say({ ru: `Р${work}.`, uz: `${work}.`, en: `I${work}.` })]);
  const y = String(a.years).trim(), n = Number(y.match(/\d+/)?.[0]);
  const told = kept.some((v) => numbersIn(v).some((q) => q.value === n) && /лет|год|стаж|опыт|yil|tajriba|year/.test(norm(v)));
  if (n > 0 && !told) {
    const bare = !/\p{L}/u.test(y);
    add.push([2, say({ ru: `Опыт работы: ${y}${bare ? ` ${yearsWord(n)}` : ""}.`, uz: `Ish tajribam: ${y}${bare ? " yil" : ""}.`, en: bare ? `I have ${y} ${y === "1" ? "year" : "years"} of experience.` : `Experience: ${y}.` })]);
  }
  const lost = a.languages.filter((l) => { const t = tongue(l); return ![l, ...(t ? [t.en, ...t.forms] : [])].some((f) => saidWord(facts, f)); });
  if (lost.length) {
    const t = lost.map(tongue), some = lost.length < a.languages.length;
    add.push([3, t.every((v) => v) ? say({ ru: `Говорю ${some ? "также " : ""}на ${listed(t.map((v) => v!.forms[1]!), "и")}.`, uz: `${listed(t.map((v) => v!.forms[2]!), "va").replace(/^./, (c) => c.toUpperCase())} ${lost.length > 1 ? "tillarida" : "tilida"}${some ? " ham" : ""} gaplashaman.`, en: `I ${some ? "also " : ""}speak ${listed(t.map((v) => v!.en), "and")}.` }) : `${say({ ru: "Языки", uz: "Tillar", en: "Languages" })}: ${lost.join(", ")}.`]);
  }
  const themes = [...new Set(a.specializations.flatMap((c) => { const t = THEMES.find(([k]) => k.test(c)); return t ? (t[1].test(facts) ? [] : [t[2][L]]) : L === "en" && share(facts, c) < 0.6 ? [c] : []; }))];
  if (themes.length) add.push([4, `${say({ ru: "Темы туров", uz: "Turlar mavzusi", en: "Tour topics" })}: ${themes.join(", ")}.`]);
  free.forEach((f, i) => { for (const v of untold(text, sentences(f))) add.push([5 + i, ownWords([v])]); });
  // A sentence of the text stands where its first fact belongs, so an added one lands between the right neighbours.
  let last = 0;
  const placed = kept.map((v): [number, string] => {
    const q = norm(v), f = free.findIndex((x) => x && (share(x, v) >= 0.6 || share(v, x) >= 0.6));
    const at = name && words(name).some((w) => words(q).includes(w)) ? 0 : f >= 0 ? 5 + f : /лет|стаж|опыт|yil|tajriba|year/.test(q) ? 2 : a.languages.some((l) => tongue(l) && [tongue(l)!.en, ...tongue(l)!.forms].some((w) => saidWord(q, w))) ? 3 : THEMES.some(([k, w]) => a.specializations.some((c) => k.test(c)) && w.test(q)) ? 4 : last;
    last = Math.max(last, at); return [last, v];
  });
  const out = [...placed.map((v, i) => [...v, i] as const), ...add.map((v, i) => [...v, 100 + i] as const)].sort((x, z) => x[0] - z[0] || x[2] - z[2]).map((v) => v[1]).join(" ");
  // The person writes with the new letters: the added words do too.
  return L === "uz" && /[öğşç]/i.test(own + name) ? out.replace(/o['ʻ’‘]/g, "ö").replace(/O['ʻ’‘]/g, "Ö").replace(/g['ʻ’‘]/g, "ğ").replace(/G['ʻ’‘]/g, "Ğ").replace(/sh/g, "ş").replace(/Sh/g, "Ş").replace(/ch/g, "ç").replace(/Ch/g, "Ç") : out;
}
