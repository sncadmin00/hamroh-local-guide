/** Same limits as the storage buckets, checked before sending so the person sees a clear answer at once. */
export const IMAGE_MAX = 15 * 1024 * 1024;
const IMAGE = /^image\/(jpeg|png|webp|heic|heif|gif|avif)$/;
const IMAGE_EXT = /\.(jpe?g|png|webp|heic|heif|gif|avif)$/i;

type Lang = "en" | "ru" | "uz";
const T: Record<"type" | "size", Record<Lang, string>> = {
  type: { en: "Choose a photo", ru: "Выберите фото", uz: "Surat tanlang" },
  size: { en: "The file is larger than 15 MB", ru: "Файл больше 15 МБ", uz: "Fayl 15 MB dan katta" },
};

/** null when the file is fine, otherwise a short text to show. */
export function badUpload(file: File, lang: Lang, pdf = false): string | null {
  const isPdf = file.type === "application/pdf" || (!file.type && /\.pdf$/i.test(file.name));
  const isImage = file.type ? IMAGE.test(file.type) : IMAGE_EXT.test(file.name);
  if (!isImage && !(pdf && isPdf)) return T.type[lang];
  return file.size > IMAGE_MAX ? T.size[lang] : null;
}
