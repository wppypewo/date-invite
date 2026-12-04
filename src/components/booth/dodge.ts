import { useEffect, type RefObject } from "react";

type Box = { left: number; top: number; right: number; bottom: number };
type Spot = { x: number; y: number };

/*
 * 座標一律以機台（.booth）的內框左上角為原點：「不要」用 position: absolute 的 left/top 從這裡算起。
 * getBoundingClientRect() 拿到的是外框，桌面版機台有 8px 白邊，要扣掉 clientLeft/clientTop 才對得上。
 */

/** 機台內框在畫面上的位置與大小 */
export function innerBox(box: HTMLElement) {
  const rect = box.getBoundingClientRect();
  return { left: rect.left + box.clientLeft, top: rect.top + box.clientTop, width: box.clientWidth, height: box.clientHeight };
}

/**
 * 「不要」逃跑時的新位置：在機台畫面裡找一個不壓到「好」與台詞貼紙、離上次夠遠的點。
 * top 是上方要避開的高度（hud）。放在元件外，React Compiler 才不會把亂數當成 render 中的副作用。
 */
export function pickSpot(area: { width: number; height: number }, bw: number, bh: number, avoid: Box[], last: Spot | null, top = 72) {
  let best = { x: 12, y: top };
  for (let i = 0; i < 30; i++) {
    const x = 12 + Math.random() * Math.max(area.width - bw - 24, 0);
    const y = top + Math.random() * Math.max(area.height - bh - top - 12, 0);
    const overlaps = avoid.some((a) => x < a.right && x + bw > a.left && y < a.bottom && y + bh > a.top);
    const farEnough = !last || Math.hypot(x - last.x, y - last.y) > 100;
    best = { x, y };
    if (!overlaps && farEnough) break;
  }
  return best;
}

/** 畫面上看到的範圍（台詞貼紙）換成機台內框座標，外擴 pad */
export function avoidRect(origin: { left: number; top: number }, target: DOMRect, pad = 16): Box {
  return {
    left: target.left - origin.left - pad,
    top: target.top - origin.top - pad,
    right: target.right - origin.left + pad,
    bottom: target.bottom - origin.top + pad,
  };
}

/**
 * 「好」排版落定後的範圍：用 offsetLeft/offsetTop（不受 FLIP 進行中的位移影響），再套上最終的 scale（以中心縮放）。
 * offsetParent 必須是機台本身，座標才和「不要」的 left/top 同一個原點。
 */
export function settledRect(el: HTMLElement, scale: number, pad = 16): Box {
  const cx = el.offsetLeft + el.offsetWidth / 2;
  const cy = el.offsetTop + el.offsetHeight / 2;
  const hw = (el.offsetWidth * scale) / 2 + pad;
  const hh = (el.offsetHeight * scale) / 2 + pad;
  return { left: cx - hw, top: cy - hh, right: cx + hw, bottom: cy + hh };
}

/**
 * 量「好」的位置。「不要」第一次逃跑前還在同一列，它一抽離排版「好」就會移到中央；
 * 所以先讓「不要」暫時脫離排版，量完再還原，量到的才是「好」最後停的位置。
 */
export function yesRectAfterDodge(yes: HTMLElement, no: HTMLElement, pad = 16) {
  const before = no.style.position;
  no.style.position = "absolute";
  // 放大正在過渡中，computed scale 是半途的值；--yes-scale 沒有過渡，是最後的大小
  const scale = Number.parseFloat(getComputedStyle(yes).getPropertyValue("--yes-scale")) || 1;
  const rect = settledRect(yes, scale, pad);
  no.style.position = before;
  return rect;
}

/** 機台尺寸改變（轉向、縮放視窗、網址列收合）時，把逃到外面的「不要」夾回機台裡 */
export function useKeepInside(
  boxRef: RefObject<HTMLElement | null>,
  elRef: RefObject<HTMLElement | null>,
  active: boolean,
  setPos: (update: (pos: Spot | null) => Spot | null) => void,
) {
  useEffect(() => {
    const box = boxRef.current;
    if (!active || !box) return;
    const observer = new ResizeObserver(() => {
      const el = elRef.current;
      if (!el) return;
      const maxX = Math.max(box.clientWidth - el.offsetWidth - 12, 12);
      const maxY = Math.max(box.clientHeight - el.offsetHeight - 12, 12);
      setPos((pos) => (pos && (pos.x > maxX || pos.y > maxY) ? { x: Math.min(pos.x, maxX), y: Math.min(pos.y, maxY) } : pos));
    });
    observer.observe(box);
    return () => observer.disconnect();
  }, [boxRef, elRef, active, setPos]);
}
