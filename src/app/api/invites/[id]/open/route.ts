import { checkLimit } from "@/lib/ratelimit";
import { clientIpHash, jsonError } from "@/lib/request";
import { getStore } from "@/lib/store";

/** 對方拆信：只記第一次的時間，給發起人在後台看 */
export async function POST(request: Request, ctx: RouteContext<"/api/invites/[id]/open">) {
  const { id } = await ctx.params;
  if (!/^[A-Za-z0-9]{10}$/.test(id)) return jsonError(404, "notFound");
  if (!(await checkLimit("open", clientIpHash(request)))) return jsonError(429, "rateLimited");

  const store = getStore();
  const invite = await store.getInvite(id);
  if (!invite || invite.hidden) return jsonError(404, "notFound");
  if (!invite.openedAt) await store.markOpened(id);
  return new Response(null, { status: 204 });
}
