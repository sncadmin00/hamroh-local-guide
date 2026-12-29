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

export type Rates = { date: string; USD: number; EUR: number; GBP: number; RUB: number };
let all: { at: number; rates: Rates } | null = null;
/** The same bank, for the converter: soum for one dollar, euro, pound and rouble. */
export const getRates = createServerFn({ method: "GET" }).handler(async (): Promise<Rates | null> => {
  if (all && Date.now() - all.at < 6 * HOUR) return all.rates;
  try {
    const res = await fetch("https://cbu.uz/ru/arkhiv-kursov-valyut/json/", { signal: AbortSignal.timeout(4000) });
    const list = (await res.json()) as { Ccy: string; Rate: string; Nominal: string; Date: string }[];
    const one = (c: string) => { const x = list.find((q) => q.Ccy === c)!; return Number(x.Rate) / Number(x.Nominal); };
    const rates = { date: list[0]!.Date, USD: one("USD"), EUR: one("EUR"), GBP: one("GBP"), RUB: one("RUB") };
    if (res.ok && rates.USD > 1000 && rates.EUR > 0 && rates.GBP > 0 && rates.RUB > 0) { all = { at: Date.now(), rates }; return rates; }
  } catch { /* keep the last known rates */ }
  return all && Date.now() - all.at < 72 * HOUR ? all.rates : null;
});
