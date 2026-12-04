import type { CSSProperties } from "react";
import b from "./booth.module.css";

/** 場地上的閃粉：幾顆四角星在角落閃，純裝飾 */
export function Sparkles() {
  const spots = [
    { left: "6%", top: "16%", size: 22, delay: 0 },
    { left: "88%", top: "12%", size: 16, delay: 700 },
    { left: "92%", top: "48%", size: 24, delay: 1400 },
    { left: "4%", top: "62%", size: 14, delay: 2100 },
    { left: "70%", top: "80%", size: 18, delay: 400 },
  ];
  return (
    <div className={b.sparkles} aria-hidden="true">
      {spots.map((s, i) => (
        <svg
          key={i}
          className={b.sparkle}
          viewBox="0 0 24 24"
          width={s.size}
          height={s.size}
          style={{ left: s.left, top: s.top, "--d": `${s.delay}ms` } as CSSProperties}
        >
          <path d="M12 0 C13 7 17 11 24 12 C17 13 13 17 12 24 C11 17 7 13 0 12 C7 11 11 7 12 0 Z" />
        </svg>
      ))}
    </div>
  );
}

/** 頂端的底片格：答完的蓋星星、目前這格亮黃、還沒到的空框 */
export function Shots({ total, current, label }: { total: number; current: number; label: string }) {
  return (
    <div className={b.shots} role="img" aria-label={label}>
      {Array.from({ length: total }, (_, i) => (
        <span key={i} className={i < current ? `${b.shot} ${b.shotDone}` : i === current ? `${b.shot} ${b.shotNow}` : b.shot}>
          {i < current && (
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d="M12 0 C13 7 17 11 24 12 C17 13 13 17 12 24 C11 17 7 13 0 12 C7 11 11 7 12 0 Z" />
            </svg>
          )}
        </span>
      ))}
    </div>
  );
}

export function BackIcon() {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M15 4 L7 12 L15 20" fill="none" stroke="currentColor" strokeWidth="3.4" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

export function SoundIcon({ muted }: { muted: boolean }) {
  return (
    <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true">
      <path d="M3 9 H7 L12 4.5 V19.5 L7 15 H3 Z" fill="currentColor" stroke="currentColor" strokeWidth="1.6" strokeLinejoin="round" />
      {muted ? (
        <path d="M16 9 L22 15 M22 9 L16 15" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
      ) : (
        <path d="M16 8.5 Q19 12 16 15.5 M18.5 6 Q23.5 12 18.5 18" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
      )}
    </svg>
  );
}

export function HeartIcon({ size = 22 }: { size?: number }) {
  return (
    <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true">
      <path d="M12 21 C5 15.5 2 12.3 2 8.4 C2 5.4 4.4 3 7.3 3 C9.3 3 11 4.1 12 5.8 C13 4.1 14.7 3 16.7 3 C19.6 3 22 5.4 22 8.4 C22 12.3 19 15.5 12 21 Z" fill="currentColor" />
    </svg>
  );
}

export function CloseIcon() {
  return (
    <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true">
      <path d="M6 6 L18 18 M18 6 L6 18" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}
