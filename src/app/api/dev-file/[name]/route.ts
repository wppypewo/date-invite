import { readFile } from "node:fs/promises";
import path from "node:path";
import { LOCAL_UPLOAD_DIR } from "@/lib/photos";
import { allowLocalFallback, jsonError } from "@/lib/request";

const TYPES: Record<string, string> = { ".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };

/** 開發用：提供本機上傳的照片；正式環境改用 Vercel Blob，這裡回 404 */
export async function GET(_request: Request, ctx: RouteContext<"/api/dev-file/[name]">) {
  if (!allowLocalFallback() || process.env.BLOB_READ_WRITE_TOKEN) return jsonError(404, "notFound");
  const { name } = await ctx.params;
  // 只接受我們自己產生的檔名格式，防止路徑穿越
  if (!/^[A-Za-z0-9]+-\d-[a-f0-9]{12}\.(jpg|png|webp)$/.test(name)) return jsonError(404, "notFound");
  try {
    const bytes = await readFile(path.join(LOCAL_UPLOAD_DIR, name));
    return new Response(bytes, { headers: { "Content-Type": TYPES[path.extname(name)] } });
  } catch {
    return jsonError(404, "notFound");
  }
}
