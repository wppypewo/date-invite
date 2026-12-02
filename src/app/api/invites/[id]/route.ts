import { isLocale } from "@/i18n/routing";
import { authorizeAdmin } from "@/lib/admin";
import { deletePhotos, savePhoto } from "@/lib/photos";
import { checkLimit } from "@/lib/ratelimit";
import { clientIpHash, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";
import { LIMITS, type InviteContent } from "@/lib/types";
import { readUploadImages } from "@/lib/upload";
import { validateInviteContent } from "@/lib/validate";

/** 後台讀取：邀請內容與所有回覆 */
export async function GET(request: Request, ctx: RouteContext<"/api/invites/[id]">) {
  const { id } = await ctx.params;
  if (!(await checkLimit("admin", clientIpHash(request)))) return jsonError(429, "rateLimited");
  const invite = await authorizeAdmin(request, id);
  if (!invite) return jsonError(404, "notFound");

  const responses = await getStore().listResponses(id);
  return Response.json(
    {
      invite: {
        id: invite.id,
        locale: invite.locale,
        content: invite.content,
        hidden: invite.hidden,
        openedAt: invite.openedAt,
        createdAt: invite.createdAt,
        expiresAt: invite.expiresAt,
      },
      responses,
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}

/** 後台刪除：邀請、回覆、照片一起刪 */
export async function DELETE(request: Request, ctx: RouteContext<"/api/invites/[id]">) {
  const { id } = await ctx.params;
  if (!(await checkLimit("admin", clientIpHash(request)))) return jsonError(429, "rateLimited");
  const invite = await authorizeAdmin(request, id);
  if (!invite) return jsonError(404, "notFound");

  await getStore().deleteInvite(id);
  await deletePhotos(invite.content.photos).catch((error) => console.error("deletePhotos failed", error));
  return Response.json({ ok: true });
}

/**
 * 後台修改：multipart，欄位 data（JSON，含 keepPhotos：要留下的舊照片網址）、locale、photo0..photo2（新照片）。
 * 連結、後台 token、回覆、拆信時間都不變。
 */
export async function PATCH(request: Request, ctx: RouteContext<"/api/invites/[id]">) {
  const { id } = await ctx.params;
  const ipHash = clientIpHash(request);
  if (!(await checkLimit("admin", ipHash)) || !(await checkLimit("edit", ipHash))) return jsonError(429, "rateLimited");
  const invite = await authorizeAdmin(request, id);
  if (!invite) return jsonError(404, "notFound");

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return jsonError(400, "badRequest");
  }
  const locale = form.get("locale");
  if (!isLocale(locale)) return jsonError(400, "badLocale");

  let raw: Record<string, unknown>;
  try {
    raw = JSON.parse(String(form.get("data") ?? ""));
  } catch {
    return jsonError(400, "badRequest");
  }

  // 已經約好的舊時段就算過了也能保留，不然有過期時段的邀請永遠改不了
  const { content, errors } = validateInviteContent(raw, Date.now(), invite.content.dates);
  if (errors.length) return Response.json({ error: "invalid", fields: errors }, { status: 422 });

  // 只認原本就屬於這則邀請的照片網址
  const keepRaw = Array.isArray(raw?.keepPhotos) ? raw.keepPhotos : [];
  const kept = invite.content.photos.filter((url) => keepRaw.includes(url));
  const images = await readUploadImages(form, LIMITS.photos - kept.length);
  if (images instanceof Response) return images;

  const added: string[] = [];
  try {
    for (const [i, image] of images.entries()) {
      added.push(await savePhoto(image.bytes, image.type, id, kept.length + i));
    }
    const full: InviteContent = { ...content, photos: [...kept, ...added] };
    await getStore().updateInvite(id, locale, full);
  } catch (error) {
    console.error("updateInvite failed", error);
    await deletePhotos(added).catch(() => {});
    return jsonError(500, "server");
  }

  const removed = invite.content.photos.filter((url) => !kept.includes(url));
  await deletePhotos(removed).catch((error) => console.error("deletePhotos failed", error));
  return Response.json({ ok: true, locale });
}
