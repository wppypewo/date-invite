import { tokenMatches } from "@/lib/admin";
import { checkLimit } from "@/lib/ratelimit";
import { clientIpHash, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";

const MAX_ITEMS = 20;

export type InviteStatus = { responses: number; openedAt: string | null; to: string };

/**
 * 首頁「建立過的邀請」一次查多則的狀態（回覆數、拆信時間）。
 * body：{ items: [{ id, token }] }；token 不對或邀請已過期的回 null。
 */
export async function POST(request: Request) {
  if (!(await checkLimit("status", clientIpHash(request)))) return jsonError(429, "rateLimited");

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonError(400, "badRequest");
  }
  const items = (body as { items?: unknown })?.items;
  if (!Array.isArray(items) || items.length > MAX_ITEMS) return jsonError(400, "badRequest");

  const store = getStore();
  const results: Record<string, InviteStatus | null> = {};
  for (const item of items) {
    const id = typeof item?.id === "string" ? item.id : "";
    const token = typeof item?.token === "string" ? item.token : "";
    if (!/^[A-Za-z0-9]{10}$/.test(id)) continue;
    const invite = await store.getInvite(id);
    results[id] =
      invite && tokenMatches(invite, token)
        ? { responses: await store.countResponses(id), openedAt: invite.openedAt, to: invite.content.toName }
        : null;
  }
  return Response.json({ results }, { headers: { "Cache-Control": "no-store" } });
}
