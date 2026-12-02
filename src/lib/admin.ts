import "server-only";
import { safeEqualHex, sha256Hex } from "./crypto";
import { getStore } from "./store";
import type { InviteRecord } from "./types";

export function bearerToken(request: Request) {
  const header = request.headers.get("authorization") ?? "";
  return header.startsWith("Bearer ") ? header.slice(7).trim() : "";
}

/** 比對後台 token 與邀請紀錄裡的雜湊 */
export function tokenMatches(invite: InviteRecord, token: string) {
  if (!token || token.length > 100) return false;
  return safeEqualHex(sha256Hex(token), invite.adminHash);
}

/** 從 Authorization: Bearer <token> 驗證後台權限，成功回傳邀請紀錄 */
export async function authorizeAdmin(request: Request, id: string) {
  const token = bearerToken(request);
  if (!token || token.length > 100) return null;
  const invite = await getStore().getInvite(id);
  if (!invite) return null;
  return tokenMatches(invite, token) ? invite : null;
}
