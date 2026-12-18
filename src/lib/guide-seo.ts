const NON_INDEXABLE_GUIDE_SLUG = /(?:^|[-_])(?:appreview|test|testing|demo|service|internal|qa)(?:[-_0-9]|$)/i;

export function isGuideIndexable(slug: string | null | undefined): boolean {
  return typeof slug === "string" && slug.trim().length > 0 && !NON_INDEXABLE_GUIDE_SLUG.test(slug);
}
