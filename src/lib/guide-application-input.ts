import { z } from "zod";

const FILE = z.string().max(400).regex(/^applications\/[\w.-]+$/);

/** The guide's application with corrections. Texts may be unfinished until it is sent. Files not sent stay as they were. */
export const MyChangeInput = z.object({
  name: z.string().trim().min(1).max(80), phone: z.string().trim().max(20), about: z.string().trim().max(1000), years: z.number().int().min(0).max(50),
  cities: z.array(z.string().uuid()).max(30), topics: z.array(z.string().uuid()).max(3), langs: z.array(z.string().max(40)).max(20),
  tests: z.array(z.object({ language: z.string().max(40), level: z.string().max(20), transcript: z.string().max(5000), feedback: z.string().max(3000), skipped: z.boolean().optional() })).max(20),
  portrait: FILE.optional(), id: FILE.optional(), paper: FILE.optional(), send: z.boolean().default(false),
});
