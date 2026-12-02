import type { Locale } from "@/i18n/routing";

/** 台詞用完後「不要」按鈕的行為：逃跑／和「好」交換位置／越變越小 */
export const NO_MODES = ["run", "swap", "shrink"] as const;
export type NoMode = (typeof NO_MODES)[number];

/** 發起人填寫的邀請內容（存成 JSON） */
export type InviteContent = {
  toName: string;
  fromName: string;
  question: string;
  /** 「不要」按鈕依序顯示的台詞；空陣列時用預設 */
  noLines: string[];
  /** 候選時段，UTC ISO 字串；空陣列代表讓對方自己選日期時間 */
  dates: string[];
  foods: string[];
  activities: string[];
  /** 照片網址，最多 3 張 */
  photos: string[];
  music: boolean;
  noMode: NoMode;
  /** 發起人所在時區（IANA），顯示時間時用 */
  timeZone: string;
};

/** 對方看得到的邀請資料（不含任何秘密欄位） */
export type PublicInvite = {
  id: string;
  locale: Locale;
  content: InviteContent;
};

/** 資料庫中的完整邀請紀錄 */
export type InviteRecord = PublicInvite & {
  adminHash: string;
  hidden: boolean;
  reportCount: number;
  /** 對方第一次拆信的時間；還沒拆是 null */
  openedAt: string | null;
  createdAt: string;
  expiresAt: string;
};

/** 對方的回答 */
export type Answer = {
  /** UTC ISO 字串 */
  date: string;
  food: string;
  activity: string;
  message: string;
  /** 按了幾次「不要」 */
  noCount: number;
};

export type ResponseRow = {
  id: number;
  answer: Answer;
  createdAt: string;
};

/** 欄位長度與數量上限，前後端共用 */
export const LIMITS = {
  name: 20,
  question: 60,
  noLine: 30,
  noLines: 8,
  option: 24,
  dates: 6,
  options: 8,
  photos: 3,
  photoBytes: 1_500_000,
  message: 300,
  responsesPerInvite: 20,
  reportsToHide: 3,
  ttlDays: 90,
} as const;
