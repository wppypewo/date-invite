import { deletePhotos } from "@/lib/photos";
import { jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";

/** 每天由 Vercel Cron 呼叫，刪掉超過 90 天的邀請與照片 */
export async function GET(request: Request) {
  const secret = process.env.CRON_SECRET;
  // Vercel Cron 會自動帶 Authorization: Bearer <CRON_SECRET>
  if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) return jsonError(401, "unauthorized");

  const photos = await getStore().deleteExpired();
  await deletePhotos(photos);
  return Response.json({ deletedPhotos: photos.length });
}
