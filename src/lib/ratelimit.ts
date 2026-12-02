import "server-only";
import { Ratelimit, type Duration } from "@upstash/ratelimit";
import { Redis } from "@upstash/redis";
import { allowLocalFallback } from "./request";

type Rule = { tokens: number; window: Duration; ms: number };

// 各動作的頻率上限（每個 IP）
const RULES = {
  create: { tokens: 5, window: "1 h", ms: 3600_000 },
  respond: { tokens: 10, window: "10 m", ms: 600_000 },
  report: { tokens: 5, window: "1 h", ms: 3600_000 },
  admin: { tokens: 60, window: "10 m", ms: 600_000 },
  edit: { tokens: 20, window: "1 h", ms: 3600_000 },
  open: { tokens: 30, window: "10 m", ms: 600_000 },
  status: { tokens: 60, window: "10 m", ms: 600_000 },
} satisfies Record<string, Rule>;

export type LimitKind = keyof typeof RULES;

let limiters: Record<LimitKind, Ratelimit> | null = null;
const memory = new Map<string, number[]>();

function redisConfig() {
  // Vercel Marketplace 的 Upstash 整合用 KV_REST_API_*；自己開的用 UPSTASH_REDIS_REST_*
  const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
  const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
  return url && token ? { url, token } : null;
}

/** 回傳 true 代表可以繼續；false 代表超過頻率 */
export async function checkLimit(kind: LimitKind, key: string): Promise<boolean> {
  const config = redisConfig();
  if (config) {
    limiters ??= Object.fromEntries(
      Object.entries(RULES).map(([name, rule]) => [
        name,
        new Ratelimit({
          redis: new Redis(config),
          limiter: Ratelimit.slidingWindow(rule.tokens, rule.window),
          prefix: `date-invite:${name}`,
        }),
      ]),
    ) as Record<LimitKind, Ratelimit>;
    const { success } = await limiters[kind].limit(key);
    return success;
  }
  if (!allowLocalFallback()) throw new Error("Upstash Redis is not configured");

  // 開發用：記憶體滑動視窗
  const rule = RULES[kind];
  const now = Date.now();
  const id = `${kind}:${key}`;
  const hits = (memory.get(id) ?? []).filter((t) => t > now - rule.ms);
  if (hits.length >= rule.tokens) {
    memory.set(id, hits);
    return false;
  }
  hits.push(now);
  memory.set(id, hits);
  return true;
}
