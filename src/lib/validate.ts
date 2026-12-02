import { LIMITS, NO_MODES, type Answer, type InviteContent, type NoMode } from "./types";

// 文字欄位不允許網址，避免被拿來做釣魚連結
const URL_PATTERN = /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|xyz|top|app|me|cc|tw|cn|ly|link)\b)/i;
// 控制字元（保留換行，留言欄位會用到）
const CONTROL_CHARS = /[\u0000-\u0009\u000B-\u001F\u007F​-‏‪-‮⁦-⁩]/g;

export type ValidationError = { field: string; code: "required" | "tooLong" | "tooMany" | "link" | "invalid" };

function cleanText(value: unknown, max: number, field: string, errors: ValidationError[], required = false): string {
  const text = typeof value === "string" ? value.replace(CONTROL_CHARS, "").trim() : "";
  if (required && !text) errors.push({ field, code: "required" });
  if ([...text].length > max) errors.push({ field, code: "tooLong" });
  if (URL_PATTERN.test(text)) errors.push({ field, code: "link" });
  return text;
}

function cleanList(value: unknown, maxItems: number, maxLen: number, field: string, errors: ValidationError[]): string[] {
  if (value === undefined) return [];
  if (!Array.isArray(value)) {
    errors.push({ field, code: "invalid" });
    return [];
  }
  const items = value
    .map((item, i) => cleanText(item, maxLen, `${field}.${i}`, errors))
    .filter(Boolean);
  // 去除重複
  const unique = [...new Set(items)];
  if (unique.length > maxItems) errors.push({ field, code: "tooMany" });
  return unique.slice(0, maxItems);
}

function isValidTimeZone(tz: unknown): tz is string {
  if (typeof tz !== "string" || tz.length > 64) return false;
  try {
    new Intl.DateTimeFormat("en", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
}

function isFutureIso(value: unknown, now: number): value is string {
  if (typeof value !== "string" || value.length > 40) return false;
  const t = Date.parse(value);
  // 允許一小時誤差；最多一年內
  return Number.isFinite(t) && t > now - 3600_000 && t < now + 366 * 86400_000;
}

/** 驗證發起人送來的內容（照片另外處理）；keepDates 是修改時原本就有的時段，過期也照收 */
export function validateInviteContent(raw: unknown, now: number, keepDates: string[] = []) {
  const errors: ValidationError[] = [];
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const dates = Array.isArray(input.dates) ? input.dates : [];
  if (dates.length > LIMITS.dates) errors.push({ field: "dates", code: "tooMany" });
  const validDates = [...new Set(dates.filter((d) => keepDates.includes(d as string) || isFutureIso(d, now)))]
    .map((d) => new Date(d).toISOString())
    .sort()
    .slice(0, LIMITS.dates);
  if (validDates.length !== Math.min(dates.length, LIMITS.dates)) errors.push({ field: "dates", code: "invalid" });

  const content: Omit<InviteContent, "photos"> = {
    toName: cleanText(input.toName, LIMITS.name, "toName", errors, true),
    fromName: cleanText(input.fromName, LIMITS.name, "fromName", errors, true),
    question: cleanText(input.question, LIMITS.question, "question", errors),
    noLines: cleanList(input.noLines, LIMITS.noLines, LIMITS.noLine, "noLines", errors),
    dates: validDates,
    foods: cleanList(input.foods, LIMITS.options, LIMITS.option, "foods", errors),
    activities: cleanList(input.activities, LIMITS.options, LIMITS.option, "activities", errors),
    music: input.music === true,
    noMode: (NO_MODES as readonly unknown[]).includes(input.noMode) ? (input.noMode as NoMode) : "run",
    timeZone: isValidTimeZone(input.timeZone) ? input.timeZone : "Asia/Taipei",
  };

  return { content, errors };
}

/** 驗證對方的回答：選項必須是邀請裡有的（或在允許自訂時是合理時間） */
/** 回覆的時間：嚴格晚於現在、一年內（前端的日期輸入框用同一個上限） */
function isAnswerTime(value: unknown, now: number): value is string {
  if (typeof value !== "string" || value.length > 40) return false;
  const t = Date.parse(value);
  return Number.isFinite(t) && t > now && t < now + ANSWER_MAX_DAYS * 86400_000;
}

export const ANSWER_MAX_DAYS = 365;

export function validateAnswer(raw: unknown, invite: InviteContent, defaults: { foods: string[]; activities: string[] }, now: number) {
  const errors: ValidationError[] = [];
  const input = (raw && typeof raw === "object" ? raw : {}) as Record<string, unknown>;

  const foods = invite.foods.length ? invite.foods : defaults.foods;
  const activities = invite.activities.length ? invite.activities : defaults.activities;

  // 候選時段或對方自己挑的時間都可以（候選都不行時對方會自己挑），但都要是未來
  let date = "";
  if (isAnswerTime(input.date, now)) date = new Date(input.date).toISOString();
  else errors.push({ field: "date", code: "invalid" });

  const food = typeof input.food === "string" && foods.includes(input.food) ? input.food : "";
  if (!food) errors.push({ field: "food", code: "invalid" });
  const activity = typeof input.activity === "string" && activities.includes(input.activity) ? input.activity : "";
  if (!activity) errors.push({ field: "activity", code: "invalid" });

  const message = cleanText(input.message, LIMITS.message, "message", errors);
  const noCount = Number.isInteger(input.noCount) ? Math.min(Math.max(input.noCount as number, 0), 999) : 0;

  const answer: Answer = { date, food, activity, message, noCount };
  return { answer, errors };
}

/** 用檔頭判斷圖片格式，不信任瀏覽器給的 MIME */
export function sniffImage(bytes: Uint8Array): "image/jpeg" | "image/png" | "image/webp" | null {
  if (bytes.length > 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return "image/jpeg";
  if (bytes.length > 8 && bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return "image/png";
  if (
    bytes.length > 12 &&
    String.fromCharCode(...bytes.slice(0, 4)) === "RIFF" &&
    String.fromCharCode(...bytes.slice(8, 12)) === "WEBP"
  )
    return "image/webp";
  return null;
}
