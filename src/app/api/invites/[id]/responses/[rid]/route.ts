import { bearerToken } from "@/lib/admin";
import { sha256Hex } from "@/lib/crypto";
import { DEFAULTS } from "@/lib/defaults";
import { checkLimit } from "@/lib/ratelimit";
import { clientIpHash, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";
import { validateAnswer } from "@/lib/validate";

/** 對方改回覆：帶著送出時拿到的鑰匙，覆蓋原本那一筆 */
export async function PUT(request: Request, ctx: RouteContext<"/api/invites/[id]/responses/[rid]">) {
  const { id, rid } = await ctx.params;
  if (!(await checkLimit("respond", clientIpHash(request)))) return jsonError(429, "rateLimited");

  const key = bearerToken(request);
  const responseId = Number(rid);
  if (!key || key.length > 100 || !Number.isSafeInteger(responseId) || responseId <= 0) return jsonError(404, "notFound");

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

  if (!(await store.updateResponse(id, responseId, sha256Hex(key), answer))) return jsonError(404, "notFound");
  return Response.json({ ok: true, answer });
}
