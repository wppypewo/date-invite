"use client";

import { dur, ease, reduceMotion } from "./motion";

/*
 * 拍貼機的點擊特效：按下選項、說「好」時，從按鈕中心噴出幾顆星星。
 * 只用 transform／opacity，數量固定（低階手機也穩），動畫完就把節點拿掉。
 * 減少動態效果時完全不做。
 */

const COLORS = ["#ff3ea5", "#2e6bff", "#f4ff3a", "#ffffff"];
const STAR = "M12 0 C13 7 17 11 24 12 C17 13 13 17 12 24 C11 17 7 13 0 12 C7 11 11 7 12 0 Z";

/** 從 el 的中心噴星星；count 預設 8 顆 */
export function burst(el: Element | null | undefined, count = 8) {
  if (!(el instanceof HTMLElement) || reduceMotion()) return;
  const rect = el.getBoundingClientRect();
  const cx = rect.left + rect.width / 2;
  const cy = rect.top + rect.height / 2;
  const reach = Math.max(rect.width, rect.height) * 0.6 + 36;
  const layer = document.createElement("div");
  layer.setAttribute("aria-hidden", "true");
  Object.assign(layer.style, { position: "fixed", inset: "0", pointerEvents: "none", zIndex: "50", overflow: "hidden" });
  document.body.appendChild(layer);
  const anims: Animation[] = [];
  for (let i = 0; i < count; i++) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.6;
    const dist = reach * (0.7 + Math.random() * 0.5);
    const size = 12 + Math.random() * 12;
    const star = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    star.setAttribute("viewBox", "0 0 24 24");
    star.setAttribute("width", String(size));
    star.setAttribute("height", String(size));
    star.innerHTML = `<path d="${STAR}" fill="${COLORS[i % COLORS.length]}" stroke="#1a1033" stroke-width="1.2"/>`;
    Object.assign(star.style, { position: "absolute", left: `${cx - size / 2}px`, top: `${cy - size / 2}px` });
    layer.appendChild(star);
    anims.push(
      star.animate(
        [
          { transform: "translate(0, 0) scale(0.3) rotate(0deg)", opacity: 1 },
          { transform: `translate(${Math.cos(angle) * dist}px, ${Math.sin(angle) * dist}px) scale(1) rotate(${90 + Math.random() * 90}deg)`, opacity: 1, offset: 0.7 },
          { transform: `translate(${Math.cos(angle) * dist * 1.1}px, ${Math.sin(angle) * dist * 1.1 + 18}px) scale(0.6) rotate(180deg)`, opacity: 0 },
        ],
        { duration: dur(4) + 160, easing: ease("out"), fill: "forwards" },
      ),
    );
  }
  Promise.all(anims.map((a) => a.finished)).then(
    () => layer.remove(),
    () => layer.remove(),
  );
}
