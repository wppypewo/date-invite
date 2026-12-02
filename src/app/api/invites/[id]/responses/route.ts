import { bearerToken } from "@/lib/admin";
import { DEFAULTS } from "@/lib/defaults";
import { newEditKey, sha256Hex } from "@/lib/crypto";
import { checkLimit } from "@/lib/ratelimit";
import { clientIpHash, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";
import { validateAnswer } from "@/lib/validate";

/** 瀏覽器自己產生的鑰匙：至少 16 bytes 的 base64url */
const EDIT_KEY = /^[A-Za-z0-9_-]{22,100}$/;

/** 對方送出回答 */
export async function POST(request: Request, ctx: RouteContext<"/api/invites/[id]/responses">) {
  const { id } = await ctx.params;
  if (!(await checkLimit("respond", clientIpHash(request)))) return jsonError(429, "rateLimited");

  const store = getStore();
  const invite = await store.getInvite(id);
  if (!invite || invite.hidden) return jsonError(404, "notFound");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "badRequest");
  }

  const { answer, errors } = validateAnswer(body, invite.content, DEFAULTS[invite.locale], Date.now());
  if (errors.length) return Response.json({ error: "invalid", fields: errors }, { status: 422 });

  // 鑰匙由瀏覽器在第一次送出前產生並帶來：沒收到回應而重送時，用同一把鑰匙覆蓋同一筆，後台不會多一筆。
  // 舊版頁面沒帶鑰匙時才由伺服器產生
  const sent = bearerToken(request);
  const editKey = sent && EDIT_KEY.test(sent) ? sent : newEditKey();
  // 名額檢查與寫入在 store 裡一起做；null 代表滿了（或剛好在這之間被刪除）
  const responseId = await store.addResponse(id, answer, sha256Hex(editKey));
  if (responseId === null) return jsonError(409, "full");
  return Response.json({ ok: true, answer, responseId, editKey }, { status: 201 });
}
