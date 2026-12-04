"use client";

import { useEffect, useState } from "react";
import { useTranslations } from "next-intl";
import s from "@/components/booth/booth.module.css";

export function Countdown({ iso }: { iso: string }) {
  const t = useTranslations("invite");
  const target = Date.parse(iso);
  // 只在對方送出後於瀏覽器端顯示，不會經過伺服器渲染，可以直接讀現在時間
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  const diff = Math.max(target - now, 0);
  // 過了三小時就當作約會已經結束
  if (now - target > 3 * 3600_000) return <p className={s.countdownLabel}>{t("over")}</p>;
  if (diff === 0) return <p className={s.countdownLabel}>{t("started")}</p>;

  const units = [
    { value: Math.floor(diff / 86400_000), label: t("days") },
    { value: Math.floor((diff / 3600_000) % 24), label: t("hours") },
    { value: Math.floor((diff / 60_000) % 60), label: t("minutes") },
    { value: Math.floor((diff / 1000) % 60), label: t("seconds") },
  ];

  return (
    <>
      <p className={s.countdownLabel}>{t("countdown")}</p>
      <div className={s.countdown} role="timer" aria-live="off">
        {units.map((unit) => (
          <span key={unit.label} className={s.unit}>
            {/* key 跟著數值換：只有變了的那一格重新落下，其他不動 */}
            <span key={unit.value} className={s.num}>
              {String(unit.value).padStart(2, "0")}
            </span>
            <span className={s.unitLabel}>{unit.label}</span>
          </span>
        ))}
      </div>
    </>
  );
}
