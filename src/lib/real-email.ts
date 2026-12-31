/** Telegram accounts have a technical address, "Hide my email" of Apple gives a relay: neither is a contact. */
export const realEmail = (email: string | null | undefined) => (email && !/@(telegram\.hamrohim\.com|privaterelay\.appleid\.com)$/i.test(email) ? email : "");
