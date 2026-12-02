import "server-only";
import { del, put } from "@vercel/blob";
import { mkdirSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import { randomBytes } from "node:crypto";
import { allowLocalFallback } from "./request";

const EXT: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
export const LOCAL_UPLOAD_DIR = path.join(process.cwd(), ".data", "uploads");
const LOCAL_PREFIX = "/api/dev-file/";

function blobEnabled() {
  if (process.env.BLOB_READ_WRITE_TOKEN) return true;
  if (allowLocalFallback()) return false;
  throw new Error("BLOB_READ_WRITE_TOKEN is not set");
}

/** 存一張照片，回傳公開網址 */
export async function savePhoto(bytes: Uint8Array, contentType: string, inviteId: string, index: number): Promise<string> {
  const ext = EXT[contentType];
  if (blobEnabled()) {
    // 加隨機尾碼，網址無法從邀請 ID 推算
    const blob = await put(`invites/${inviteId}/${index}.${ext}`, Buffer.from(bytes), {
      access: "public",
      addRandomSuffix: true,
      contentType,
      cacheControlMaxAge: 60 * 60 * 24 * 30,
    });
    return blob.url;
  }
  mkdirSync(LOCAL_UPLOAD_DIR, { recursive: true });
  const name = `${inviteId}-${index}-${randomBytes(6).toString("hex")}.${ext}`;
  writeFileSync(path.join(LOCAL_UPLOAD_DIR, name), bytes);
  return LOCAL_PREFIX + name;
}

export async function deletePhotos(urls: string[]) {
  if (!urls.length) return;
  const local = urls.filter((u) => u.startsWith(LOCAL_PREFIX));
  const remote = urls.filter((u) => !u.startsWith(LOCAL_PREFIX));
  for (const url of local) {
    rmSync(path.join(LOCAL_UPLOAD_DIR, path.basename(url)), { force: true });
  }
  if (remote.length && process.env.BLOB_READ_WRITE_TOKEN) await del(remote);
}
