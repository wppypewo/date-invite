/** 時間顯示與行事曆工具（前後端都能用） */

export function formatDateParts(iso: string, locale: string, timeZone: string) {
  const d = new Date(iso);
  return {
    weekday: new Intl.DateTimeFormat(locale, { weekday: "short", timeZone }).format(d),
    date: new Intl.DateTimeFormat(locale, { month: "long", day: "numeric", timeZone }).format(d),
    time: new Intl.DateTimeFormat(locale, { hour: "numeric", minute: "2-digit", timeZone }).format(d),
  };
}

export function formatDateTime(iso: string, locale: string, timeZone: string) {
  return new Intl.DateTimeFormat(locale, {
    month: "long",
    day: "numeric",
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone,
  }).format(new Date(iso));
}

/** 某時區在某個時刻比 UTC 快多少毫秒 */
function zoneOffsetMs(timeZone: string, at: number) {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  }).formatToParts(new Date(at));
  const get = (type: string) => Number(parts.find((p) => p.type === type)?.value ?? 0);
  const wall = Date.UTC(get("year"), get("month") - 1, get("day"), get("hour"), get("minute"), get("second"));
  return wall - Math.floor(at / 1000) * 1000;
}

/** 邀請時區的牆上時間（YYYY-MM-DD、HH:mm）→ UTC ISO；跨日光節約時再校正一次 */
export function zonedToIso(day: string, time: string, timeZone: string) {
  const [y, m, d] = day.split("-").map(Number);
  const [h, mi] = time.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  let at = guess - zoneOffsetMs(timeZone, guess);
  const second = zoneOffsetMs(timeZone, at);
  if (guess - second !== at) at = guess - second;
  return new Date(at).toISOString();
}

/** UTC ISO → 邀請時區的日期與時間（輸入框用） */
export function zonedParts(iso: string, timeZone: string) {
  const at = Date.parse(iso);
  const shifted = new Date(at + zoneOffsetMs(timeZone, at));
  const pad = (n: number) => String(n).padStart(2, "0");
  return {
    day: `${shifted.getUTCFullYear()}-${pad(shifted.getUTCMonth() + 1)}-${pad(shifted.getUTCDate())}`,
    time: `${pad(shifted.getUTCHours())}:${pad(shifted.getUTCMinutes())}`,
  };
}

/** 這台裝置跟邀請時區的鐘點不同時，回傳時區名稱（例如「台北標準時間」）；相同就回傳 null。只能在瀏覽器端呼叫 */
export function foreignZoneName(locale: string, timeZone: string, at = Date.now()) {
  const deviceOffset = -new Date(at).getTimezoneOffset() * 60_000;
  if (zoneOffsetMs(timeZone, at) === deviceOffset) return null;
  const part = new Intl.DateTimeFormat(locale, { timeZone, timeZoneName: "long" })
    .formatToParts(new Date(at))
    .find((p) => p.type === "timeZoneName");
  return part?.value ?? timeZone;
}

/** 20261224T110000Z 格式 */
function toCalendarStamp(d: Date) {
  return d.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
}

const DATE_LENGTH_MS = 3 * 3600_000;

export function googleCalendarUrl(title: string, details: string, iso: string) {
  const start = new Date(iso);
  const end = new Date(start.getTime() + DATE_LENGTH_MS);
  const params = new URLSearchParams({
    action: "TEMPLATE",
    text: title,
    details,
    dates: `${toCalendarStamp(start)}/${toCalendarStamp(end)}`,
  });
  return `https://calendar.google.com/calendar/render?${params.toString()}`;
}

function escapeIcs(text: string) {
  return text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
}

export function buildIcs(title: string, details: string, iso: string, uid: string) {
  const start = new Date(iso);
  const end = new Date(start.getTime() + DATE_LENGTH_MS);
  return [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//date-invite//EN",
    "BEGIN:VEVENT",
    `UID:${uid}@date-invite`,
    `DTSTAMP:${toCalendarStamp(new Date())}`,
    `DTSTART:${toCalendarStamp(start)}`,
    `DTEND:${toCalendarStamp(end)}`,
    `SUMMARY:${escapeIcs(title)}`,
    `DESCRIPTION:${escapeIcs(details)}`,
    "BEGIN:VALARM",
    "TRIGGER:-PT2H",
    "ACTION:DISPLAY",
    `DESCRIPTION:${escapeIcs(title)}`,
    "END:VALARM",
    "END:VEVENT",
    "END:VCALENDAR",
  ].join("\r\n");
}
