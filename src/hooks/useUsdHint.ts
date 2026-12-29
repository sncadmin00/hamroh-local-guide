import { useQuery } from "@tanstack/react-query";
import { useI18n } from "@/lib/i18n";
import { approxUsd } from "@/lib/money";
import { getUsdRate } from "@/lib/usd-rate.functions";
import { useDetectedLocation } from "./useDetectedLocation";

/** Dollar hint for visitors from abroad and for the English version. Locals see soum only. */
export function useUsdHint() {
  const { lang } = useI18n();
  const { data: geo } = useDetectedLocation();
  const abroad = lang === "en" || (!!geo?.countryCode && geo.countryCode !== "UZ");
  const { data: rate } = useQuery({ queryKey: ["usd-rate"], queryFn: () => getUsdRate(), enabled: abroad, staleTime: 3600000 });
  return (n: number) => (abroad ? approxUsd(n, rate) : "");
}
