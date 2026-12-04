"use client";

import { useEffect, useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { dur, reduceMotion } from "@/lib/motion";
import s from "./flow.module.css";

type Props = {
  toName: string;
  onOpen: () => void;
  /** 開信動畫結束後呼叫 */
  onOpened: () => void;
  /** 出現後幾毫秒自動拆開（對方已經點過信件卡，不用再點一次） */
  autoOpenMs?: number;
};

/** 拍貼機裡的信封：點一下封口翻開、信紙抽出；動畫只用 transform／translate */
export function Envelope({ toName, onOpen, onOpened, autoOpenMs }: Props) {
  const t = useTranslations("invite");
  const [opened, setOpened] = useState(false);
  const openedRef = useRef(false);
  const openedTimer = useRef<number | undefined>(undefined);

  useEffect(() => () => window.clearTimeout(openedTimer.current), []);

  function open() {
    if (openedRef.current) return;
    openedRef.current = true;
    setOpened(true);
    onOpen();
    // 封口掀開＋信紙抽出（約 1.6 倍 --dur-4），再停一下讓人看到
    openedTimer.current = window.setTimeout(onOpened, reduceMotion() ? 0 : dur(4) * 1.75);
  }

  useEffect(() => {
    if (autoOpenMs === undefined) return;
    const timer = window.setTimeout(open, autoOpenMs);
    return () => window.clearTimeout(timer);
    // 只在出現時排一次
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <button
      type="button"
      className={autoOpenMs === undefined ? `${s.envelopeButton} ${s.waiting}` : s.envelopeButton}
      onClick={open}
      aria-label={t("tapToOpen")}
    >
      <span className={`${s.envelope} ${opened ? s.opened : ""}`}>
        {/* 信封背面 */}
        <svg className={s.envBack} viewBox="0 0 300 200" aria-hidden="true">
          <path d="M4 6 Q150 2 296 5 L295 196 Q150 199 5 195 Z" fill="#ffc2e2" stroke="#1a1033" strokeWidth="4" strokeLinejoin="round" />
        </svg>
        <span className={s.envLetter} aria-hidden="true">
          ♥
        </span>
        {/* 信封正面口袋 */}
        <svg className={s.envFront} viewBox="0 0 300 200" aria-hidden="true">
          <path
            d="M5 70 L150 142 L295 68 L295 196 Q150 199 5 195 Z"
            fill="#ffffff"
            stroke="#1a1033"
            strokeWidth="4"
            strokeLinejoin="round"
          />
        </svg>
        {/* 封口蓋 */}
        <span className={s.envFlap} aria-hidden="true">
          <svg viewBox="0 0 300 128" width="100%" height="100%" preserveAspectRatio="none">
            <path d="M4 6 Q150 2 296 5 L152 122 Z" fill="#f4ff3a" stroke="#1a1033" strokeWidth="4" strokeLinejoin="round" />
            <circle cx="150" cy="96" r="20" fill="#e6007e" stroke="#1a1033" strokeWidth="4" />
            <path d="M150 108 C140 100 136 96 136 91 C136 87 139 84 143 84 C146 84 148 86 150 88 C152 86 154 84 157 84 C161 84 164 87 164 91 C164 96 160 100 150 108 Z" fill="#ffffff" />
          </svg>
        </span>
        <span className={s.toLabel}>{t("envelopeTo", { name: toName })}</span>
      </span>
      {/* 會自己拆開時不叫人點 */}
      {autoOpenMs === undefined && <p className={s.tapHint}>{t("tapToOpen")}</p>}
    </button>
  );
}
