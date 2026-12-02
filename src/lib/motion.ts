"use client";

import { useLayoutEffect, useRef, type RefObject } from "react";

/*
 * JS 端的動效工具：時長與曲線一律讀 globals.css 的 token，不在這裡另外寫數字。
 * CSS 的「減少動態效果」規則管不到 Web Animations API，所以這裡每個動畫都先檢查一次。
 */

/** 系統設定了「減少動態效果」（伺服器端一律當作要減少） */
export function reduceMotion() {
  return typeof window === "undefined" || window.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

function cssVar(name: string) {
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** --dur-1～--dur-4，換成毫秒（正式版的 CSS 壓縮會把 520ms 改寫成 .52s，兩種單位都要認） */
export function dur(level: 1 | 2 | 3 | 4) {
  const raw = cssVar(`--dur-${level}`);
  const value = parseFloat(raw) || 0;
  return raw.endsWith("ms") ? value : value * 1000;
}

/** --ease-out／in／spring／inout */
export function ease(kind: "out" | "in" | "spring" | "inout") {
  return cssVar(`--ease-${kind}`) || "ease";
}

/** 元素目前（含進行中動畫）的 translate 位移 */
function translateOf(el: HTMLElement) {
  const value = getComputedStyle(el).translate;
  if (!value || value === "none") return { x: 0, y: 0 };
  const [x = "0", y = "0"] = value.split(" ");
  return { x: parseFloat(x) || 0, y: parseFloat(y) || 0 };
}

type Spot = { x: number; y: number; parent: Element | null; width: number };

/**
 * FLIP：清單裡的東西因為增刪、換位置而移動時，從舊位置滑到新位置，不瞬間跳過去。
 * 只動 translate（不碰元素自己的 transform，例如「好」的放大），
 * 動畫進行中又移動，就從眼前的位置接著滑，不會先跳回去。
 * key 變了才量（新掛上的清單也要量一次當起點，所以 key 要包含換頁）；
 * 容器寬度變了（轉向、改視窗大小）只更新紀錄、不播動畫。
 * 先把所有位置一次讀完、再一次啟動動畫，不讓前一個動畫影響後一個的測量。
 */
export function useFlip(ref: RefObject<HTMLElement | null>, selector: string, key: unknown) {
  const spots = useRef(new WeakMap<Element, Spot>());

  useLayoutEffect(() => {
    const root = ref.current;
    if (!root) return;
    const still = reduceMotion();
    const width = root.clientWidth;
    const moves: { el: HTMLElement; dx: number; dy: number }[] = [];
    for (const el of root.querySelectorAll<HTMLElement>(`${selector}:not([data-ghost])`)) {
      const now: Spot = { x: el.offsetLeft, y: el.offsetTop, parent: el.offsetParent, width };
      const before = spots.current.get(el);
      spots.current.set(el, now);
      if (still || !before || before.parent !== now.parent || before.width !== width) continue;
      if (before.x === now.x && before.y === now.y) continue;
      const shown = translateOf(el);
      moves.push({ el, dx: before.x + shown.x - now.x, dy: before.y + shown.y - now.y });
    }
    if (!moves.length) return;
    const options = { duration: dur(3), easing: ease("out") };
    for (const { el, dx, dy } of moves) {
      for (const running of el.getAnimations()) if (running.id === "flip") running.cancel();
      const anim = el.animate([{ translate: `${dx}px ${dy}px` }, { translate: "0px 0px" }], options);
      anim.id = "flip";
    }
    // key 是給呼叫端決定「什麼時候該量」的訊號
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
}

/**
 * 把 el 到 stop 之間（不含 stop）祖先身上的進場動畫直接跑完。
 * 進行中的 translate／transform 動畫會讓祖先暫時成為 absolute 的定位原點，
 * 「不要」要跳到以聊天框為原點的座標前先呼叫，免得跑出框外。
 */
export function settleAncestors(el: Element | null, stop: Element | null) {
  for (let node = el?.parentElement; node && node !== stop; node = node.parentElement) {
    for (const anim of node.getAnimations()) anim.finish();
  }
}

/**
 * 東西要從畫面上拿掉時，在 setState 之前呼叫：原地留一個不能互動的複製品淡出縮小。
 * 資料立刻更新（不用等動畫、連按也不會錯亂），畫面上看得到它是「離開」而不是憑空消失。
 * 位置取眼前看到的（含 FLIP 進行中的位移）；外層（offsetParent）要是 position: relative，
 * 而且最好就是它的直接父層，樣式才對得上。複製品只在動畫期間存在，結束就自己拿掉。
 */
export function ghostOut(el: Element | null | undefined) {
  if (!(el instanceof HTMLElement) || reduceMotion()) return;
  const parent = el.offsetParent;
  if (!(parent instanceof HTMLElement)) return;
  const style = getComputedStyle(el);
  const shown = translateOf(el);
  const opacity = Number(style.opacity) || 1;
  const ghost = el.cloneNode(true) as HTMLElement;
  for (const node of [ghost, ...ghost.querySelectorAll("[id]")]) node.removeAttribute("id");
  ghost.setAttribute("aria-hidden", "true");
  ghost.inert = true;
  ghost.dataset.ghost = "";
  Object.assign(ghost.style, {
    position: "absolute",
    left: `${el.offsetLeft + shown.x}px`,
    top: `${el.offsetTop + shown.y}px`,
    width: `${el.offsetWidth}px`,
    height: `${el.offsetHeight}px`,
    margin: "0",
    pointerEvents: "none",
    animation: "none",
    transition: "none",
    translate: "none",
    transform: style.transform === "none" ? "" : style.transform,
    zIndex: "1",
  });
  parent.appendChild(ghost);
  const anim = ghost.animate([{ opacity, scale: "1" }, { opacity: 0, scale: "0.92" }], { duration: dur(2), easing: ease("in"), fill: "forwards" });
  const remove = () => ghost.remove();
  anim.finished.then(remove, remove);
}
