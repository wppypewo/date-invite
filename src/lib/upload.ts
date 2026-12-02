import "server-only";
import { jsonError } from "./request";
import { LIMITS } from "./types";
import { sniffImage } from "./validate";

export type UploadImage = { bytes: Uint8Array; type: string };

/** 讀表單裡的 photo0..photo2；全部合格才回傳，否則回傳錯誤回應 */
export async function readUploadImages(form: FormData, max: number): Promise<UploadImage[] | Response> {
  const files = Array.from({ length: LIMITS.photos }, (_, i) => form.get(`photo${i}`)).filter(
    (f): f is File => f instanceof File && f.size > 0,
  );
  if (files.length > max) return jsonError(422, "tooManyPhotos");

  const images: UploadImage[] = [];
  for (const file of files) {
    if (file.size > LIMITS.photoBytes) return jsonError(413, "photoTooLarge");
    const bytes = new Uint8Array(await file.arrayBuffer());
    const type = sniffImage(bytes);
    if (!type) return jsonError(415, "photoType");
    images.push({ bytes, type });
  }
  return images;
}
