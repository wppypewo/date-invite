"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Swap } from "./Swap";
import s from "./ui.module.css";

export function CopyField({ label, value, id }: { label: string; value: string; id: string }) {
  const t = useTranslations("common");
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | undefined>(undefined);

  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
      window.clearTimeout(timer.current);
    };
  }, []);

  async function copy() {
    try {
      await navigator.clipboard.writeText(value);
    } catch {
      // 部分 App 內建瀏覽器不支援 clipboard API，改用選取文字的舊方法
      const input = document.getElementById(id) as HTMLInputElement | null;
      input?.select();
      // 舊方法也失敗時，連結已經選起來，讓人自己長按複製，不顯示「已複製」
      if (!document.execCommand("copy")) return;
    }
    if (!alive.current) return;
    setCopied(true);
    // 連按時重新計時，不會被上一次的計時提早切回「複製」
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setCopied(false), 1800);
  }

  return (
    <div className={s.copyField}>
      <label className="label" htmlFor={id}>
        {label}
      </label>
      <div className={s.copyRow}>
        <input id={id} className="input" readOnly value={value} onFocus={(e) => e.target.select()} />
        <button type="button" className="btn btn-small" onClick={copy} aria-live="polite">
          <Swap active={copied} off={t("copy")} on={t("copied")} />
        </button>
      </div>
    </div>
  );
}
