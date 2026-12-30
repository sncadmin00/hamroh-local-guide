// People meet only in the Hamroh chat: phones, mails, nicks and messenger links become •••.
// Same rules as public.mask_contacts in drizzle/migrations/0004 and 0020: change both together.
const PLAIN = "0123456789@";
const DOTS = "•••";

const SAFE = [
  /https?:\/\/(?:[a-z0-9-]+\.)*(?:hamrohim\.com|google\.[a-z]+|goo\.gl|yandex\.[a-z]+|2gis\.[a-z]+)\/\S*/gi,
  /(?<!\d)(?:19|20)\d\d-(?:0[1-9]|1[0-2])-(?:0[1-9]|[12]\d|3[01])(?!\d)/g,
  /(?<![\d.])(?:0?[1-9]|[12]\d|3[01])[./](?:0?[1-9]|1[0-2])(?:[./](?:20)?\d\d)?(?![\d./])/g,
  /(?<![\d:])(?:[01]?\d|2[0-3]):[0-5]\d(?::[0-5]\d)?(?![\d:])/g,
  /(?<!\d)\d{1,3}(?:[\s.,'’]\d{3})+(?=\s*(?:сум|сўм|so|sum|uzs|\$|usd|€|eur|₽|руб))/gi,
  /(?<!\d)(?<!(?:^|\D)(?!\d00)\d{2,3}[\s()-]{1,3})\d{1,2}[\s.,'’]\d{3}[\s.,'’]\d{3}(?!\d)(?![\s-]\d{2}(?!\d))/g,
  /(?<!\d)(?<!(?:^|\D)(?!\d00)\d{2,3}[\s()-]{1,3})(?!\d{2,3}[\s.,'’][1-9]00[\s.-]{1,2}\d{4}(?!\d))\d{1,3}[\s.,'’]\d00(?!\d)(?![\s-]\d{2}(?!\d))/g,
  /(?<!\d)(?<!(?:^|\D)(?!\d00)\d{2,3}[\s()-]{1,3})\d{2,5}000(?!\d)/g,
];

export function maskContacts(text: string): string {
  let v = text
    .replace(/[A-Za-z0-9_.+-]+\s?@\s?[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)+/g, DOTS)
    .replace(/(?<![A-Za-z0-9])(?:https?:\/\/)?(?:[a-z0-9-]+\.)?(?:t\.me|telegram\.me|telegram\.dog|wa\.me|whatsapp\.com|instagram\.com|instagr\.am|facebook\.com|fb\.com|fb\.me|m\.me|vk\.com|vk\.me|ok\.ru|viber\.com|tiktok\.com|linkedin\.com|x\.com|twitter\.com)(?![A-Za-z0-9.-])(?:[/?]\S*)?/gi, DOTS)
    .replace(/(?:tg|viber|whatsapp|tel|mailto):(?:\/\/)?[^\s]+/gi, DOTS);
  for (const safe of SAFE) v = v.replace(safe, (m) => m.replace(/[0-9@]/g, (c) => String.fromCharCode(0xe000 + PLAIN.indexOf(c))));
  return v
    .replace(/@[A-Za-z][A-Za-z0-9_.]{2,}/g, DOTS)
    .replace(/\+\s?\d(?:[\s().-]{0,3}\d){6,}/g, DOTS)
    .replace(/(?<!\d)\(?\d(?:[\s().-]{0,3}\d){8,}/g, DOTS)
    .replace(/(?<!\d)\d{3}[\s-]\d{2}[\s-]\d{2}(?!\d)/g, DOTS)
    .replace(/[\uE000-\uE00A]/g, (c) => PLAIN[c.charCodeAt(0) - 0xe000]!);
}
