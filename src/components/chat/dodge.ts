type Box = { left: number; top: number; right: number; bottom: number };

/**
 * 「不要」逃跑時的新位置：在聊天框裡找一個不壓到「好」、離上次夠遠的點。
 * top 是上方要避開的高度（標題列）。放在元件外，React Compiler 才不會把亂數當成 render 中的副作用。
 */
export function pickSpot(area: DOMRect, bw: number, bh: number, avoid: Box, last: { x: number; y: number } | null, top = 72) {
  let best = { x: 12, y: top };
  for (let i = 0; i < 30; i++) {
    const x = 12 + Math.random() * Math.max(area.width - bw - 24, 0);
    const y = top + Math.random() * Math.max(area.height - bh - top - 12, 0);
    const overlaps = x < avoid.right && x + bw > avoid.left && y < avoid.bottom && y + bh > avoid.top;
    const farEnough = !last || Math.hypot(x - last.x, y - last.y) > 100;
    best = { x, y };
    if (!overlaps && farEnough) break;
  }
  return best;
}

/** 以聊天框為原點、外擴 pad 的「好」按鈕範圍 */
export function avoidBox(area: DOMRect, target: DOMRect, pad = 16): Box {
  return {
    left: target.left - area.left - pad,
    top: target.top - area.top - pad,
    right: target.right - area.left + pad,
    bottom: target.bottom - area.top + pad,
  };
}
