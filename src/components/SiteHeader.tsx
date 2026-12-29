import { Header } from "@/components/hm/Header";

/** The header of the pages around the new home page. */
export function SiteHeader({ sticky = true }: { transparent?: boolean; sticky?: boolean } = {}) {
  return <div className={`hm hm-top ${sticky ? "hm-stick" : ""}`}><Header /></div>;
}
