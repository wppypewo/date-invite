import "server-only";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";

// 去掉容易看錯的 0/O、1/l/I
const ALPHABET = "23456789abcdefghijkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ";

/** 產生公開的邀請 ID（約 57 bits，不可猜） */
export function newInviteId(length = 10): string {
  const out: string[] = [];
  while (out.length < length) {
    for (const byte of randomBytes(length * 2)) {
      // 拒絕取樣，避免分布偏差
      if (byte < 256 - (256 % ALPHABET.length)) {
        out.push(ALPHABET[byte % ALPHABET.length]);
        if (out.length === length) break;
      }
    }
  }
  return out.join("");
}

/** 產生後台用的秘密 token（256 bits） */
export function newAdminToken(): string {
  return randomBytes(32).toString("base64url");
}

/** 對方改回覆用的鑰匙（128 bits），只存在對方的瀏覽器 */
export function newEditKey(): string {
  return randomBytes(16).toString("base64url");
}

export function sha256Hex(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

/** 以固定時間比較兩個 hex 雜湊，避免時間側通道 */
export function safeEqualHex(a: string, b: string): boolean {
  const ba = Buffer.from(a, "hex");
  const bb = Buffer.from(b, "hex");
  return ba.length === bb.length && ba.length > 0 && timingSafeEqual(ba, bb);
}

/** IP 只存加鹽雜湊，不存原始值 */
export function hashIp(ip: string): string {
  const salt = process.env.IP_HASH_SALT ?? "dev-only-salt";
  return sha256Hex(`${salt}:${ip}`).slice(0, 32);
}
