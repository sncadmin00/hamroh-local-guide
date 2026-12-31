/* The check of a guide: six points, the same for the guide, the admin, the site and the app. */

export const POINTS = ["about", "phone", "places", "langs", "passport", "paper"] as const;
export type Point = (typeof POINTS)[number];
/** What the admin said about each point: right, or what to correct. */
export type Review = Partial<Record<Point, { ok: true } | { why: string }>>;
/** fill: with the guide; check: with the admin; done: accepted; declined. */
export type Stage = "fill" | "check" | "done" | "declined";

export type Checked = {
  status: string; full_name: string; about: string | null; phone: string | null; portrait_url: string | null; city_ids: string[] | null; category_ids: string[] | null;
  languages: string[] | null; language_tests: unknown; id_document_url: string | null; certificate_url: string | null; email_confirmed: boolean;
};

type Test = { language: string; skipped?: boolean };
/** What is not there yet, by point. "record:English" is a language without a recording. */
export function missing(a: Checked): Record<Point, string[]> {
  const tests = (Array.isArray(a.language_tests) ? a.language_tests : []) as Test[], langs = a.languages ?? [];
  const list = (...x: (string | false)[]) => x.filter(Boolean) as string[];
  return {
    about: list(!a.portrait_url && "photo", a.full_name.trim().length < 2 && "name", (a.about ?? "").trim().length < 20 && "about"),
    phone: list((a.phone ?? "").replace(/\D/g, "").length < 9 && "phone", !a.email_confirmed && "email"),
    places: list(!a.city_ids?.length && "city", !a.category_ids?.length && "topics"),
    langs: langs.length ? langs.filter((l) => !tests.some((t) => t?.language === l && !t.skipped)).map((l) => `record:${l}`) : ["language"],
    passport: list(!a.id_document_url && "passport"),
    paper: list(!a.certificate_url && "paper"),
  };
}

export const reviewOf = (x: unknown): Review => (x && typeof x === "object" && !Array.isArray(x) ? (x as Review) : {});
export const whyOf = (r: Review, p: Point) => { const x = r[p]; return x && "why" in x ? x.why : ""; };
export const isRight = (r: Review, p: Point) => { const x = r[p]; return !!x && "ok" in x; };
export const isFull = (a: Checked) => Object.values(missing(a)).every((x) => !x.length);

export function stageOf(a: Checked): Stage {
  if (a.status === "approved") return "done";
  if (a.status === "rejected") return "declined";
  return a.status === "pending" && isFull(a) ? "check" : "fill";
}
/** Points that need nothing more from the guide. */
export const readyCount = (a: Checked, r: Review) => { const m = missing(a); return POINTS.filter((p) => !m[p].length && !whyOf(r, p)).length; };
export const canAccept = (a: Checked, r: Review) => stageOf(a) === "check" && POINTS.every((p) => isRight(r, p));
