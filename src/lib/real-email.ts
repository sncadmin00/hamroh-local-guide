/** Telegram accounts have a technical address, "Hide my email" of Apple gives a relay: neither is a contact. */
export const realEmail = (email: string | null | undefined) => (email && !/@(telegram\.hamrohim\.com|privaterelay\.appleid\.com)$/i.test(email) ? email : "");

/** The address of the account once it is proven: by Google or Apple, or by a code from a letter. A password sign-up alone proves nothing. */
export const provenEmail = (u: { email?: string | null; app_metadata?: Record<string, any>; identities?: { provider: string; identity_data?: Record<string, any> }[] | null } | null | undefined) => {
  const mail = realEmail(u?.email).toLowerCase();
  const same = (x: unknown) => typeof x === "string" && x.toLowerCase() === mail;
  return mail && (same(u?.app_metadata?.contact_email) || u?.identities?.some((i) => /^(google|apple)$/.test(i.provider) && same(i.identity_data?.email))) ? mail : "";
};
