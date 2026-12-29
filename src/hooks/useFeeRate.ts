import { useQuery } from "@tanstack/react-query";
import { getPublicServiceFeeRate } from "@/lib/earnings.functions";
import { travellerPrice } from "@/lib/price";

export const useFeeRate = () => useQuery({ queryKey: ["service-fee-rate"], staleTime: 10 * 60_000, queryFn: async () => (await getPublicServiceFeeRate()).rate });

/** The price a traveller pays for the guide's price. Empty until the rate is known: a wrong price is worse than none. */
export function useTravellerPrice() {
  const rate = useFeeRate().data;
  return (price: number | string | null | undefined) => (rate == null || !Number(price) ? null : travellerPrice(Number(price), 0, rate).total);
}
