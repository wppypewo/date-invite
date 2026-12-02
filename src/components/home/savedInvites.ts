"use client";

/** 這台裝置建立過的邀請（只存在 localStorage，方便找回後台連結） */
export type SavedInvite = { id: string; locale: string; to: string; adminUrl: string; createdAt: string };

const KEY = "date-invite:mine";

export function readSaved(): SavedInvite[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? "[]");
    return Array.isArray(list) ? (list as SavedInvite[]) : [];
  } catch {
    return [];
  }
}

export function writeSaved(list: SavedInvite[]) {
  try {
    localStorage.setItem(KEY, JSON.stringify(list.slice(0, 20)));
  } catch {
    // 無痕模式等情況寫不進去，略過
  }
}

/** 從後台網址的 # 取出 token */
export function tokenOf(item: SavedInvite) {
  return decodeURIComponent(item.adminUrl.split("#")[1] ?? "");
}

/** 發起人在後台看過的回覆數，用來算「新回覆」 */
const seenKey = (id: string) => `date-invite:seen:${id}`;

export function readSeen(id: string): number {
  try {
    return Number(localStorage.getItem(seenKey(id))) || 0;
  } catch {
    return 0;
  }
}

export function writeSeen(id: string, count: number) {
  try {
    localStorage.setItem(seenKey(id), String(count));
  } catch {
    // 寫不進去就略過
  }
}

/** 修改邀請後同步更新這台裝置的清單（名字、語言） */
export function updateSaved(id: string, patch: Partial<Pick<SavedInvite, "to" | "locale">>) {
  const list = readSaved();
  const item = list.find((x) => x.id === id);
  if (!item) return;
  if (patch.locale && patch.locale !== item.locale) {
    item.adminUrl = item.adminUrl.replace(`/${item.locale}/a/`, `/${patch.locale}/a/`);
    item.locale = patch.locale;
  }
  if (patch.to) item.to = patch.to;
  writeSaved(list);
}
