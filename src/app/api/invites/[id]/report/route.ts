import { checkLimit } from "@/lib/ratelimit";
import { clientIpHash, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";

const REASONS = new Set(["harassment", "spam", "inappropriate", "other"]);

/** 檢舉：同一則邀請累積 3 個不同來源就自動隱藏 */
export async function POST(request: Request, ctx: RouteContext<"/api/invites/[id]/report">) {
  const { id } = await ctx.params;
  const ipHash = clientIpHash(request);
  if (!(await checkLimit("report", ipHash))) return jsonError(429, "rateLimited");

  // 只收 JSON：別的網站用表單偷送的請求帶不了這個 Content-Type（瀏覽器會先擋在預檢）
  if (!request.headers.get("content-type")?.startsWith("application/json")) return jsonError(415, "badRequest");
  let reason = "";
  try {
    const body = (await request.json()) as { reason?: unknown };
    if (typeof body.reason === "string" && REASONS.has(body.reason)) reason = body.reason;
  } catch {
    // 解析失敗就當作沒選理由
  }
  if (!reason) return jsonError(400, "badRequest");

  const store = getStore();
  if (!(await store.getInvite(id))) return jsonError(404, "notFound");
  await store.addReport(id, ipHash, reason);
  return Response.json({ ok: true });
}
