import type { Lang } from "@/lib/i18n";

/** Every price in Hamroh is stored and paid in Uzbek soum. Dollars are only a hint for visitors from abroad. */
const UNIT: Record<Lang, string> = { ru: "сум", uz: "so'm", en: "UZS" };
const NB = "\u00a0";

/** 1200000 -> "1 200 000". Fixed separators, so server and browser render the same text. */
export const group3 = (n: number) => String(Math.round(Number(n) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, NB);
export const sum = (n: number, lang: Lang) => `${group3(n)}${NB}${UNIT[lang]}`;

/** "≈ $99" by the Central Bank rate, or an empty string while the rate is unknown. */
export const approxUsd = (n: number, rate: number | null | undefined) =>
  rate && rate > 0 && n > 0 ? `≈${NB}$${group3(Math.max(1, n / rate))}` : "";

/** Smallest sensible tour price: anything lower is a dollar amount typed by mistake. */
export const MIN_PRICE = 10000;
