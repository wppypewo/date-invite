import "server-only";
import { hashIp } from "./crypto";

/** 取得請求來源 IP（Vercel 會放在 x-forwarded-for 第一個） */
export function clientIp(request: Request): string {
  const forwarded = request.headers.get("x-forwarded-for");
  if (forwarded) return forwarded.split(",")[0].trim();
  return request.headers.get("x-real-ip") ?? "local";
}

export function clientIpHash(request: Request): string {
  return hashIp(clientIp(request));
}

export function jsonError(status: number, code: string) {
  return Response.json({ error: code }, { status });
}

/** 雲端服務沒設定時，是否允許改用本機替代（只在開發或明確開啟時） */
export function allowLocalFallback(): boolean {
  return process.env.NODE_ENV !== "production" || process.env.ALLOW_LOCAL_FALLBACK === "1";
}
