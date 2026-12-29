import { createServerFn } from "@tanstack/react-start";

let saved: { at: number; rate: number } | null = null;
const HOUR = 3600000;

/** Central Bank of Uzbekistan rate: soum for one dollar. Null when the bank does not answer: the hint is then hidden. */
export const getUsdRate = createServerFn({ method: "GET" }).handler(async (): Promise<number | null> => {
  if (saved && Date.now() - saved.at < 6 * HOUR) return saved.rate;
  try {
    const res = await fetch("https://cbu.uz/ru/arkhiv-kursov-valyut/json/USD/", { signal: AbortSignal.timeout(4000) });
    const rate = Number(((await res.json()) as { Rate?: string }[])?.[0]?.Rate);
    if (res.ok && rate > 1000) { saved = { at: Date.now(), rate }; return rate; }
  } catch { /* keep the last known rate */ }
  return saved && Date.now() - saved.at < 72 * HOUR ? saved.rate : null;
});
