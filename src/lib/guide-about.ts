import { z } from "zod";

/** Answers for «О себе», from the site form and from the app. */
export const BioInput = z.object({
  name: z.string().trim().max(120).optional().default(""),
  city: z.string().trim().max(80).optional().default(""),
  years: z.union([z.string(), z.number()]).optional().default(""),
  languages: z.array(z.string()).max(20).optional().default([]),
  specializations: z.array(z.string()).max(20).optional().default([]),
  specialization: z.string().trim().max(200).optional().default(""),
  highlight: z.string().trim().max(600).optional().default(""),
  style: z.string().trim().max(600).optional().default(""),
  why: z.string().trim().max(600).optional().default(""),
  language_hint: z.string().trim().max(20).optional().default("auto"),
});
