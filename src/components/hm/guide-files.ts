import { supabase } from "@/integrations/supabase/client";

/** A photo made smaller in the browser; `null` when the file is not a picture. */
export async function shrink(file: File, max: number): Promise<Blob | null> {
  if (file.size > 15 * 1024 * 1024) return null;
  try {
    const img = await createImageBitmap(file, { imageOrientation: "from-image" }), k = Math.min(1, max / Math.max(img.width, img.height));
    const box = document.createElement("canvas");
    box.width = Math.round(img.width * k); box.height = Math.round(img.height * k);
    const pen = box.getContext("2d")!;
    pen.fillStyle = "#fff"; pen.fillRect(0, 0, box.width, box.height); pen.drawImage(img, 0, 0, box.width, box.height);
    img.close();
    return await new Promise((done) => box.toBlob(done, "image/jpeg", 0.86));
  } catch { return null; }
}
export async function put(bucket: string, path: string, body: Blob, upsert = false) {
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType: "image/jpeg", upsert });
  if (error) throw error;
  return path;
}
export const publicUrl = (bucket: string, path: string) => `${supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl}?v=${Date.now()}`;
export const base64 = (b: Blob) => new Promise<string>((done, no) => { const r = new FileReader(); r.onload = () => done(String(r.result).split(",")[1] ?? ""); r.onerror = no; r.readAsDataURL(b); });
