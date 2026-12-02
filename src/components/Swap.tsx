import type { ReactNode } from "react";

/**
 * 同一個位置換字：off／on 兩段字疊在同一格，按鈕寬度不跟著跳；
 * 換字時舊字往上淡出、新字從下淡入（樣式在 globals.css 的 .swap）。
 * 看不見的那段對輔助科技隱藏，讀到的永遠是目前那段。
 */
export function Swap({ on, off, active }: { on: ReactNode; off: ReactNode; active: boolean }) {
  return (
    <span className="swap" data-on={active}>
      <span aria-hidden={active || undefined}>{off}</span>
      <span aria-hidden={!active || undefined}>{on}</span>
    </span>
  );
}
