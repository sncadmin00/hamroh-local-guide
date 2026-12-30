import type { Lang } from "@/lib/i18n";

/** What search engines and link previews read. The address without `hl` is the English version, `?hl=ru` and `?hl=uz` are the others. */
export const SITE = "https://hamrohim.com";
const LANGS = ["en", "ru", "uz"] as const;
export const hlOf = (search: unknown): Lang => { const l = (search as { hl?: unknown } | undefined)?.hl; return l === "ru" || l === "uz" ? l : "en"; };
type HeadCtx = { match: { search: unknown } };
export const langOf = (ctx: HeadCtx) => hlOf(ctx.match.search);

export const pageUrl = (path: string, lang: Lang) => `${SITE}${path}${lang === "en" ? "" : `?hl=${lang}`}`;
export const versions = (path: string) => [...LANGS.map((l) => ({ lang: l as string, href: pageUrl(path, l) })), { lang: "x-default", href: pageUrl(path, "en") }];
export const headLinks = (path: string, lang: Lang) => [{ rel: "canonical", href: pageUrl(path, lang) }, ...versions(path).map((v) => ({ rel: "alternate", hrefLang: v.lang, href: v.href }))];

type Page = { path: string } & Record<Lang, [title: string, text: string]>;
const PAGES = {
  home: { path: "/",
    en: ["Hamroh — Verified local guides & tours across Uzbekistan", "Book verified local guides and curated tours in Samarkand, Bukhara and Tashkent. Transparent pricing, direct chat with your guide."],
    ru: ["Hamroh — проверенные гиды и туры по Узбекистану", "Туры с проверенными местными гидами в Самарканде, Бухаре и Ташкенте. Понятные цены и чат с гидом."],
    uz: ["Hamroh — Özbekiston böylab tekşirilgan gidlar va turlar", "Samarqand, Buxoro va Toşkentda tekşirilgan mahalliy gidlar bilan turlar. Aniq narxlar va gid bilan çat."] },
  tours: { path: "/tours",
    en: ["Tours — Hamroh", "Curated tour routes across Uzbekistan, led by verified local guides."],
    ru: ["Туры — Hamroh", "Туры по Узбекистану с проверенными местными гидами."],
    uz: ["Turlar — Hamroh", "Özbekiston böylab tekşirilgan mahalliy gidlar bilan turlar."] },
  guides: { path: "/guides",
    en: ["All guides — Hamroh", "Browse verified local guides in Uzbekistan."],
    ru: ["Гиды — Hamroh", "Проверенные местные гиды Узбекистана."],
    uz: ["Gidlar — Hamroh", "Özbekistonning tekşirilgan mahalliy gidlari."] },
  explore: { path: "/explore",
    en: ["Explore — Hamroh", "Map, cities, places and facts about Uzbekistan."],
    ru: ["Путеводитель — Hamroh", "Карта, города, места и факты об Узбекистане."],
    uz: ["Yölboşçi — Hamroh", "Xarita, şaharlar, joylar va Özbekiston haqida faktlar."] },
  places: { path: "/places",
    en: ["Places — Hamroh", "Places in Tashkent, Samarkand and Bukhara."],
    ru: ["Места — Hamroh", "Места в Ташкенте, Самарканде и Бухаре."],
    uz: ["Joylar — Hamroh", "Toşkent, Samarqand va Buxorodagi joylar."] },
  tools: { path: "/tools",
    en: ["Tools — Hamroh", "Exchange rate, weather, money, transport and a phrasebook for a trip to Uzbekistan."],
    ru: ["Инструменты — Hamroh", "Курс валют, погода, деньги, транспорт и разговорник для поездки в Узбекистан."],
    uz: ["Asboblar — Hamroh", "Özbekiston safari uçun valyuta kursi, ob-havo, pul, transport va sözlaşgiç."] },
  about: { path: "/about",
    en: ["About Hamroh — Verified local guides", "Hamroh connects travellers with verified local guides."],
    ru: ["О Hamroh — проверенные местные гиды", "Hamroh соединяет туристов с проверенными местными гидами."],
    uz: ["Hamroh haqida — tekşirilgan mahalliy gidlar", "Hamroh sayyohlarni tekşirilgan mahalliy gidlar bilan boğlaydi."] },
  faq: { path: "/faq",
    en: ["FAQ — Hamroh", "Frequently asked questions about booking local guides with Hamroh."],
    ru: ["Вопросы — Hamroh", "Частые вопросы о бронировании местных гидов в Hamroh."],
    uz: ["Savollar — Hamroh", "Hamrohda mahalliy gidlarni bron qiliş haqida köp beriladigan savollar."] },
  terms: { path: "/terms",
    en: ["Terms of Service — Hamroh", "Read the Terms of Service for using Hamroh."],
    ru: ["Условия использования — Hamroh", "Условия использования сервиса Hamroh."],
    uz: ["Foydalaniş şartlari — Hamroh", "Hamroh xizmatidan foydalaniş şartlari."] },
  privacy: { path: "/privacy",
    en: ["Privacy Policy — Hamroh", "How Hamroh collects and uses your personal data."],
    ru: ["Политика конфиденциальности — Hamroh", "Как Hamroh собирает и использует ваши персональные данные."],
    uz: ["Maxfiylik siyosati — Hamroh", "Hamroh şaxsiy ma'lumotlaringizni qanday yiğadi va işlatadi."] },
  refund: { path: "/refund-policy",
    en: ["Refund Policy — Hamroh", "Hamroh's refund and cancellation rules."],
    ru: ["Политика возврата — Hamroh", "Правила возврата и отмены в Hamroh."],
    uz: ["Qaytariş siyosati — Hamroh", "Hamrohda pulni qaytariş va bekor qiliş qoidalari."] },
  offer: { path: "/offer",
    en: ["Public Offer · Hamroh", "Hamroh public offer governing relations between guides, clients and the platform."],
    ru: ["Публичная оферта — Hamroh", "Публичная оферта Hamroh: отношения гидов, клиентов и платформы."],
    uz: ["Ommaviy oferta — Hamroh", "Hamroh ommaviy ofertasi: gidlar, mijozlar va platforma munosabatlari."] },
  ask: { path: "/contact",
    en: ["Contact — Hamroh", "Send us a message — questions, feedback, partnership."],
    ru: ["Контакты — Hamroh", "Напишите нам: вопросы, отзывы, сотрудничество."],
    uz: ["Aloqa — Hamroh", "Bizga yozing: savollar, fikrlar, hamkorlik."] },
  support: { path: "/support",
    en: ["Support — Hamroh", "Get help with your Hamroh account, bookings, or the mobile app."],
    ru: ["Поддержка — Hamroh", "Помощь с аккаунтом, бронями и приложением Hamroh."],
    uz: ["Yordam — Hamroh", "Hamroh akkaunti, bronlar va ilova böyiça yordam."] },
  erase: { path: "/delete-account",
    en: ["Delete your account — Hamroh", "How to delete your Hamroh: Guides & Tours account, what data is removed, what is kept by law, and how to request deletion by email."],
    ru: ["Удаление аккаунта — Hamroh", "Как удалить аккаунт Hamroh: Guides & Tours, какие данные удаляются, что хранится по закону и как запросить удаление по почте."],
    uz: ["Akkauntni öçiriş — Hamroh", "Hamroh: Guides & Tours akkauntini qanday öçiriş, qaysi ma'lumotlar öçiriladi, nimalar qonun böyiça saqlanadi va email orqali qanday söraş mumkin."] },
  be: { path: "/become-a-guide",
    en: ["Become a Guide — Hamroh", "Join Hamroh as a local guide and share your city with travelers."],
    ru: ["Стать гидом — Hamroh", "Станьте местным гидом Hamroh и показывайте туристам свой город."],
    uz: ["Gid böling — Hamroh", "Hamrohda mahalliy gid böling va sayyohlarga şahringizni körsating."] },
} satisfies Record<string, Page>;
export type PageKey = keyof typeof PAGES;
export const pageTitle = (key: string, lang: Lang) => (key in PAGES ? PAGES[key as PageKey][lang][0] : "");

export const pageHead = (key: PageKey) => (ctx: HeadCtx) => {
  const lang = langOf(ctx), p: Page = PAGES[key], [title, text] = p[lang];
  return {
    meta: [
      { title }, { name: "description", content: text }, { property: "og:title", content: title }, { property: "og:description", content: text },
      { property: "og:url", content: pageUrl(p.path, lang) }, { name: "twitter:title", content: title }, { name: "twitter:description", content: text },
    ],
    links: headLinks(p.path, lang),
  };
};
/** The city is added only when the name does not say it already, in any of its forms. */
export const withCity = (name: string, city: string, lang: Lang) => (!city || name.toLowerCase().includes(city.toLowerCase().slice(0, -1)) ? name : lang === "en" ? `${name} in ${city}` : `${name}, ${city}`);
