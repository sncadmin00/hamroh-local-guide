/* Price rules of the tour form, the same as in the app (tourFill.ts). */
type Tier = { min: string; max: string; price: string };
type Price = { modes: string[]; fixed: string; per: string; tiers: Tier[] };

/**
 * The told sum goes into the form. Without «за тур» or «с гостя» it is kept but belongs to neither, and the guide chooses.
 * `chosen`: the guide has already picked one of the two by hand.
 */
export function toldPrice(price: number | null, mode: string | null, f: Price, chosen: boolean): Partial<Price> {
  if (!price) return {};
  const sum = String(price), m = mode || (chosen && f.modes.length === 1 && f.modes[0] !== "by_group" ? f.modes[0] : "");
  return m === "per_person" ? { modes: [m], per: sum } : m === "fixed" ? { modes: [m], fixed: sum } : { modes: [], fixed: sum, per: sum };
}

/** A tap on «За тур», «С гостя» or «По группе»; the last one cannot be switched off. */
export function pickMode(f: Price, k: string): Partial<Price> {
  if (!f.modes.length) return { modes: [k], fixed: k === "fixed" ? f.fixed : "", per: k === "per_person" ? f.per : "", ...(k === "by_group" && { tiers: [{ min: "1", max: "", price: f.fixed }] }) };
  const modes = f.modes.includes(k) ? f.modes.filter((q) => q !== k) : [...f.modes, k];
  return modes.length ? { modes, ...(k === "by_group" && !f.tiers.length && { tiers: [{ min: "1", max: "", price: "" }] }) } : {};
}

/** What is wrong with the price: "" when it can be sent. */
export function priceGap(f: Price, prices: number[], min: number): "" | "price" | "basis" | "min" {
  if (!f.modes.length) return Number(f.fixed) ? "basis" : "price";
  return prices.some((p) => !p) ? "price" : prices.some((p) => p < min) ? "min" : "";
}

type Half = Partial<Price> & { days?: number[]; times?: string[] };
/** What the server cannot keep with a draft: days or times without their pair, and a price that is not finished. Null when there is nothing. */
export function halfOf(f: Price & { days: number[]; times: string[] }, gap: string): Half | null {
  const h: Half = {
    ...(!f.days.length !== !f.times.length && { days: f.days, times: f.times }),
    ...(gap && (f.fixed || f.per || f.tiers.some((q) => q.price)) && { modes: f.modes, fixed: f.fixed, per: f.per, tiers: f.tiers }),
  };
  return Object.keys(h).length ? h : null;
}
