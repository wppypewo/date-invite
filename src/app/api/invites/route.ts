import { isLocale } from "@/i18n/routing";
import { hashIp, newAdminToken, newInviteId, sha256Hex } from "@/lib/crypto";
import { deletePhotos, savePhoto } from "@/lib/photos";
import { checkLimit } from "@/lib/ratelimit";
import { clientIp, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";
import { LIMITS, type InviteContent } from "@/lib/types";
import { readUploadImages } from "@/lib/upload";
import { validateInviteContent } from "@/lib/validate";

/** 建立邀請：multipart，欄位 data（JSON）、locale、photo0..photo2 */
export async function POST(request: Request) {
  const ipHash = hashIp(clientIp(request));
  if (!(await checkLimit("create", ipHash))) return jsonError(429, "rateLimited");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "badRequest");
  }

  const locale = form.get("locale");
  if (!isLocale(locale)) return jsonError(400, "badLocale");

  let raw: unknown;
  try {
    raw = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    return jsonError(400, "badRequest");
  }

  const { content, errors } = validateInviteContent(raw, Date.now());
  if (errors.length) return Response.json({ error: "invalid", fields: errors }, { status: 422 });

  // 先檢查所有照片，全部合格才上傳
  const images = await readUploadImages(form, LIMITS.photos);
  if (images instanceof Response) return images;

  const id = newInviteId();
  const adminToken = newAdminToken();
  const photos: string[] = [];
  try {
    for (const [i, image] of images.entries()) {
      photos.push(await savePhoto(image.bytes, image.type, id, i));
    }
    const full: InviteContent = { ...content, photos };
    await getStore().createInvite({ id, adminHash: sha256Hex(adminToken), locale, content: full, creatorIpHash: ipHash });
  } catch (error) {
    console.error("createInvite failed", error);
    await deletePhotos(photos).catch(() => {});
    return jsonError(500, "server");
  }

  return Response.json({ id, adminToken, locale }, { status: 201 });
}
