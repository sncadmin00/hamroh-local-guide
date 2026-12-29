import { createHmac, timingSafeEqual } from "crypto";

/** Private bucket: photos are only ever reachable through short-lived signed URLs. */
export const TRIP_BUCKET = "traveler-media";
export const tripPhotoPath = (bookingId: string) => `trips/${bookingId}.jpg`;

function sign(bookingId: string) {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Server misconfigured");
  return createHmac("sha256", secret).update(`trip:${bookingId}`).digest().subarray(0, 9).toString("base64url");
}

/** Short link code: booking id + signature, so a leaked booking id alone opens nothing. */
export const tripCode = (bookingId: string) => Buffer.from(bookingId.replace(/-/g, ""), "hex").toString("base64url") + sign(bookingId);

export function readTripCode(code: string): string | null {
  if (!/^[\w-]{34}$/.test(code)) return null;
  const hex = Buffer.from(code.slice(0, 22), "base64url").toString("hex");
  if (hex.length !== 32) return null;
  const id = hex.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5");
  const a = Buffer.from(code.slice(22)), b = Buffer.from(sign(id));
  return a.length === b.length && timingSafeEqual(a, b) ? id : null;
}

/** Tours run on Tashkent time, UTC+5 all year. */
export const tashkent = (date: string, time?: string | null) => Date.parse(`${date}T${(time ?? "00:00").slice(0, 5)}:00+05:00`);
