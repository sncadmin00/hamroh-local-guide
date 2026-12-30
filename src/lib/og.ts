const SITE = "https://hamrohim.com";
export const OG_IMAGE = `${SITE}/hm/og.jpg`;
/** Link previews need a full address: photos kept on the site itself are stored without a domain. */
export const absoluteUrl = (src: string) => (src.startsWith("/") ? SITE + src : src);
