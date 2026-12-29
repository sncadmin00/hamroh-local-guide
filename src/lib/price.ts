/**
 * The one price rule. Server quotes, bookings and every price a traveller sees go through here,
 * so the shown and the booked amount cannot differ. Whole soum, nothing is rounded further.
 */
export const DEFAULT_FEE_RATE = 0.05;

/** The rate from app_settings; anything unusable becomes the default. */
export const readFeeRate = (raw: unknown): number => {
  const n = typeof raw === "number" ? raw : raw == null || raw === "" ? NaN : Number(raw);
  return Number.isFinite(n) && n >= 0 && n < 1 ? n : DEFAULT_FEE_RATE;
};

/** `base`: the guide's price for the chosen option and group. `languagePct`: the surcharge for the language. */
export const travellerPrice = (base: number, languagePct: number, rate: number) => {
  const subtotal = Math.round(base * (1 + languagePct / 100)), fee = Math.round(subtotal * rate);
  return { subtotal, fee, total: subtotal + fee };
};

export const languagePct = (tour: { base_language?: string | null; language_multipliers?: Record<string, number> | null }, language: string | null | undefined) =>
  !language || language === tour.base_language ? 0 : Number(tour.language_multipliers?.[language] ?? 0);
