/** What a guide earns from a booking. The amounts are fixed on the booking itself, so a later change of the rate does not rewrite the past. */
export type MoneyRow = {
  tour_price?: number | string | null;
  total?: number | string | null;
  commission_amount?: number | string | null;
  guide_payout_amount?: number | string | null;
  payment_method?: string | null;
};
export const MONEY_COLUMNS = "tour_price, total, commission_amount, guide_payout_amount, payment_method";

/** The service fee is not the guide's income, so gross is the tour price, not the total. */
export function guideMoney(b: MoneyRow, rate: number) {
  const gross = Number(b.tour_price ?? b.total ?? 0);
  const commission = Number(b.commission_amount ?? gross * rate);
  return { gross, commission, net: gross - commission };
}

export function sumMoney(rows: MoneyRow[], rate: number) {
  return rows.reduce<{ gross: number; commission: number; net: number }>((s, b) => {
    const m = guideMoney(b, rate);
    return { gross: s.gross + m.gross, commission: s.commission + m.commission, net: s.net + m.net };
  }, { gross: 0, commission: 0, net: 0 });
}

/** Money Hamroh holds for the guide: only tours paid online. Cash is already with the guide. */
export const heldForGuide = (rows: MoneyRow[]) =>
  rows.reduce((s, b) => s + (b.payment_method === "online" ? Number(b.guide_payout_amount ?? 0) : 0), 0);
