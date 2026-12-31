import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { adminListBookings } from "@/lib/admin-desk.functions";
import { supabase } from "@/integrations/supabase/client";
import type { AdminBooking } from "./BookingsDesk";
import type { Rec } from "./Drawer";

/* Rows and queries of the admin. Every list has the key ["admin", name]. */

export type City = {
  id: string;
  name: string;
  slug: string;
  lat: number;
  lng: number;
  sort_order: number;
};

export type Guide = {
  id: string;
  name: string;
  slug: string;
  city_id: string;
  tagline: string;
  bio: string;
  price_per_day: number;
  rating: number;
  reviews: number;
  verified: boolean;
  instant_book: boolean;
  photo_url: string | null;
  specialties: string[];
  languages: string[];
  verified_languages: Record<string, string> | null;
  user_id: string | null;
  published: boolean;
};

export type Article = {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  cover_url: string | null;
  body_md: string;
  published: boolean;
  published_at: string | null;
  sort_order: number;
};

export type Embed = {
  id: string;
  platform: "instagram" | "tiktok" | "youtube" | "x";
  url: string;
  caption: string;
  sort_order: number;
  visible: boolean;
};

export type GuideApplication = {
  id: string;
  full_name: string;
  category_ids: string[] | null;
  email: string;
  phone: string;
  telegram: string;
  city: string;
  city_ids: string[] | null;
  proposed_cities: string[] | null;
  languages: string[];
  specialization: string;
  experience_years: number;
  about: string;
  status: string;
  created_at: string;
  portrait_url: string | null;
  video_url: string | null;
  photo_urls: string[] | null;
  id_document_url: string | null;
  has_certificate: boolean;
  certificate_url: string | null;
  certificate_confirmed: boolean;
  tax_id: string | null;
  has_transport: boolean | null;
  transport_seats: number | null;
  language_tests: Array<{ language: string; level: string; transcript?: string; feedback?: string; skipped?: boolean }> | null;
  user_id: string | null;
  /** As stored: the signed links above expire and must never be written back. */
  raw_photos: string[];
};

async function toSignedUrl(rawUrl: string | null | undefined, defaultBucket?: string): Promise<string | null> {
  if (!rawUrl) return null;
  let bucket: string | null = null;
  let path: string | null = null;
  const m = rawUrl.match(/\/object\/(?:public|sign)\/([^/]+)\/([^?]+)/);
  if (m) {
    bucket = m[1]!;
    path = decodeURIComponent(m[2]!);
  } else if (defaultBucket && !/^https?:\/\//i.test(rawUrl)) {
    // Mobile app stores bare storage paths (e.g. "applications/xxx.jpg")
    bucket = defaultBucket;
    path = rawUrl.replace(/^\/+/, "");
  } else {
    return rawUrl;
  }
  try {
    const { data } = await supabase.storage.from(bucket).createSignedUrl(path, 3600);
    return data?.signedUrl ?? rawUrl;
  } catch {
    return rawUrl;
  }
}

async function signApplicationMedia(apps: GuideApplication[]): Promise<GuideApplication[]> {
  return Promise.all(apps.map(async (a) => ({
    ...a,
    raw_photos: a.photo_urls ?? [],
    portrait_url: await toSignedUrl(a.portrait_url, "guide-application-photos"),
    video_url: await toSignedUrl(a.video_url, "guide-application-videos"),
    id_document_url: await toSignedUrl(a.id_document_url, "guide-application-photos"),
    certificate_url: await toSignedUrl(a.certificate_url, "guide-application-photos"),
    photo_urls: a.photo_urls ? await Promise.all(a.photo_urls.map((u) => toSignedUrl(u, "guide-application-photos").then((s) => s ?? u))) : a.photo_urls,
  })));
}

export type Category = {
  id: string;
  slug: string;
  name: string;
  icon: string;
  description: string;
  sort_order: number;
};

export type GuideCategoryLink = { guide_id: string; category_id: string };

export type Place = {
  id: string;
  city_id: string;
  category: string;
  slug: string;
  name: string;
  short_description: string;
  body_md: string;
  address: string;
  lat: number | null;
  lng: number | null;
  photo_url: string | null;
  tags: string[];
  published: boolean;
  sort_order: number;
};

export type PlaceGuideLink = { place_id: string; guide_id: string };

export type Language = {
  id: string;
  name: string;
  code: string | null;
  sort_order: number;
  is_active: boolean;
};

export type PlaceSuggestion = {
  id: string;
  city_id: string | null;
  city_name: string;
  category: string;
  name: string;
  description: string;
  source_url: string;
  raw_query: string;
  status: string;
  created_at: string;
  source?: string | null;
  contact_email?: string | null;
  guide_id?: string | null;
};

/** Asks for one list; an error is shown by the section, not swallowed. */
async function rows<R>(q: PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<R[]> {
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  return (data ?? []) as R[];
}
/** The API returns at most 1000 rows per request. */
async function allRows<R>(page: (from: number, to: number) => PromiseLike<{ data: unknown; error: { message: string } | null }>): Promise<R[]> {
  const out: R[] = [];
  for (let from = 0; ; from += 1000) {
    const part = await rows<R>(page(from, from + 999));
    out.push(...part);
    if (part.length < 1000) return out;
  }
}

export function useBookingRows(on: boolean) {
  const list = useServerFn(adminListBookings);
  return useQuery({ queryKey: ["admin", "bookings"], enabled: on, queryFn: async () => (await list()) as unknown as AdminBooking[] });
}
export const useApplicationRows = (on: boolean) => useQuery({
  queryKey: ["admin", "applications"], enabled: on,
  queryFn: async () => signApplicationMedia(await rows<GuideApplication>(supabase.from("guide_applications").select("*").order("created_at", { ascending: false }))),
});
export const useCityRows = (on: boolean) => useQuery({ queryKey: ["admin", "cities"], enabled: on, queryFn: () => rows<City>(supabase.from("cities").select("*").order("sort_order")) });
export const useCategoryRows = (on: boolean) => useQuery({ queryKey: ["admin", "categories"], enabled: on, queryFn: () => rows<Category>(supabase.from("categories").select("*").order("sort_order")) });

const GUIDE_FIELDS = "id, slug, name, city_id, photo_url, tagline, bio, languages, specialties, price_per_day, rating, reviews, verified, instant_book, sort_order, created_at, updated_at, user_id, locale, referral_code, extra_city_ids, verified_languages, identity_verified, identity_submitted_at, intro_video_url, intro_video_verified, intro_video_submitted_at, completed_tours_count, avg_response_minutes, has_transport, transport_seats, cover_url, licensed, licensed_at, buffer_minutes, published";

/** Everything the sections under «More» need; loaded only when one of them opens. */
export const useCatalog = (on: boolean) => useQuery({
  queryKey: ["admin", "catalog"], enabled: on,
  queryFn: async () => {
    const [guides, articles, embeds, guideCategories, places, placeGuides, suggestions, languages, tours, contacts, spotlights, articleCities, embedCities] = await Promise.all([
      rows<Guide>(supabase.from("guides").select(GUIDE_FIELDS).order("sort_order")),
      rows<Article>(supabase.from("articles").select("*").order("sort_order").order("created_at", { ascending: false })),
      rows<Embed>(supabase.from("social_embeds").select("*").order("sort_order")),
      allRows<GuideCategoryLink>((a, b) => supabase.from("guide_categories").select("guide_id, category_id").order("guide_id").order("category_id").range(a, b)),
      allRows<Place>((a, b) => supabase.from("places").select("*").order("sort_order").order("created_at", { ascending: false }).order("id").range(a, b)),
      allRows<PlaceGuideLink>((a, b) => supabase.from("place_guides").select("place_id, guide_id").order("place_id").order("guide_id").range(a, b)),
      rows<PlaceSuggestion>(supabase.from("place_suggestions").select("*").eq("status", "pending").order("created_at", { ascending: false })),
      rows<Language>(supabase.from("languages").select("*").order("sort_order")),
      allRows<Rec>((a, b) => supabase.from("tours").select("*, tour_categories(category_id), tour_schedules(weekday, start_time, is_active)").order("sort_order").order("id").range(a, b)),
      rows<Rec>(supabase.from("emergency_contacts").select("*").order("sort_order").order("label")),
      rows<Rec>(supabase.from("spotlights").select("*").order("sort_order")),
      rows<{ article_id: string; city_id: string }>(supabase.from("article_cities").select("article_id, city_id")),
      rows<{ embed_id: string; city_id: string }>(supabase.from("social_embed_cities").select("embed_id, city_id")),
    ]);
    return { guides, articles, embeds, guideCategories, places, placeGuides, suggestions, languages, tours, contacts, spotlights, articleCities, embedCities };
  },
});

/** Numbers next to the section names. */
export const useCounts = (on: boolean) => useQuery({
  queryKey: ["admin", "counts"], enabled: on,
  queryFn: async () => {
    const names = { guides: "guides", tours: "tours", languages: "languages", articles: "articles", social: "social_embeds", places: "places", spotlights: "spotlights", emergency: "emergency_contacts" } as const;
    return Object.fromEntries(await Promise.all(Object.entries(names).map(async ([k, table]) => [k, (await supabase.from(table).select("id", { count: "exact", head: true })).count ?? 0]))) as Record<keyof typeof names, number>;
  },
});
