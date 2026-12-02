"use client";

import { useSyncExternalStore, type CSSProperties, type ReactNode } from "react";
import { ghostOut } from "@/lib/motion";
import c from "./chat.module.css";

/** 左邊：聊天對象的白色泡泡 */
export function Other({
  children,
  avatar = "♥",
  id,
  delay = 0,
  tone,
  wide,
  bare,
}: {
  children: ReactNode;
  avatar?: string;
  id?: string;
  delay?: number;
  tone?: "error";
  wide?: boolean;
  /** 照片這類不加泡泡底色的訊息 */
  bare?: boolean;
}) {
  return (
    <div className={c.row} style={{ "--d": `${delay}ms` } as CSSProperties}>
      <span className={`${c.avatar} ${c.avatarBot}`} aria-hidden="true">
        {avatar}
      </span>
      <div id={id} className={bare ? c.bare : [c.bubble, c.other, tone === "error" && c.error, wide && c.wide].filter(Boolean).join(" ")}>
        {children}
      </div>
    </div>
  );
}

/** 右邊：自己的綠色泡泡；可附刪除鈕 */
export function Me({
  children,
  avatar,
  onRemove,
  removeLabel,
  bare,
  wide,
  delay = 0,
}: {
  children: ReactNode;
  avatar: string;
  onRemove?: () => void;
  removeLabel?: string;
  bare?: boolean;
  /** 撐滿一行（裝選項膠囊時用） */
  wide?: boolean;
  delay?: number;
}) {
  return (
    <div className={`${c.row} ${c.mine}`} style={{ "--d": `${delay}ms` } as CSSProperties}>
      {onRemove && (
        <button
          type="button"
          className={c.remove}
          aria-label={removeLabel}
          onClick={(e) => {
            // 整列留一個殘影淡出，下面的訊息再滑上來補位
            ghostOut(e.currentTarget.parentElement);
            onRemove();
          }}
        >
          <span aria-hidden="true">×</span>
        </button>
      )}
      <div className={bare ? c.bare : [c.bubble, c.self, wide && c.selfWide].filter(Boolean).join(" ")}>{children}</div>
      <span className={`${c.avatar} ${c.avatarMe}`} aria-hidden="true">
        {avatar}
      </span>
    </div>
  );
}

const noSubscribe = () => () => {};

/** 每頁頂端的灰色時間（像聊天軟體的訊息時間）；伺服器端不渲染，避免時區造成 hydration 不一致 */
export function Stamp({ locale }: { locale: string }) {
  const time = useSyncExternalStore(
    noSubscribe,
    () => new Intl.DateTimeFormat(locale, { hour: "2-digit", minute: "2-digit", hour12: false }).format(new Date()),
    () => "",
  );
  return (
    <p className={c.stamp} aria-hidden="true">
      {time}
    </p>
  );
}
