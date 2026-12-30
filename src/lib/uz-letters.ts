/** Texts written with the old Uzbek letters, shown with the new ones. Addresses and the company's registered name stay as they are. */
export const newLetters = (s: string) => s.split(/(\S+@\S+|https?:\S+|MChJ)/).map((p, i) => (i % 2 ? p : p
  .replace(/o['ʻ’‘`]/g, "ö").replace(/O['ʻ’‘`]/g, "Ö").replace(/g['ʻ’‘`]/g, "ğ").replace(/G['ʻ’‘`]/g, "Ğ").replace(/sh/g, "ş").replace(/S[hH]/g, "Ş").replace(/ch/g, "ç").replace(/C[hH]/g, "Ç"))).join("");
/** An Uzbek text of the database. Where the translation failed the original stands there, and it is not touched. */
export const uzText = (s: string, others: unknown[]) => (others.includes(s) ? s : newLetters(s));
