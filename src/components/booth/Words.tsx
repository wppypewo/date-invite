"use client";

import { useSyncExternalStore } from "react";

/*
 * 中文大標不在詞中間斷行：用瀏覽器內建的 Intl.Segmenter 切詞，每個詞包一個不換行的 span，
 * 換行只會落在詞與詞之間（「約什／麼」→「約什麼」整個換到下一行）。
 * 伺服器與瀏覽器的切詞資料可能不同，所以只在瀏覽器端切：第一次渲染輸出原字串，掛上後才換成分詞版，不會有 hydration 不一致。
 * 只保護短詞：一整串沒有空白的長字（例如 60 個 W）照常斷開，不會撐出畫面。
 */

/** 超過這個字數的片段不包 nowrap */
const KEEP_MAX = 8;

const noop = () => () => {};

const segmenters = new Map<string, Intl.Segmenter>();
function segmenter(lang: string) {
  let seg = segmenters.get(lang);
  if (!seg) {
    seg = new Intl.Segmenter(lang, { granularity: "word" });
    segmenters.set(lang, seg);
  }
  return seg;
}

export function Words({ text, lang = "zh" }: { text: string; lang?: string }) {
  const client = useSyncExternalStore(
    noop,
    () => true,
    () => false,
  );
  if (!client || typeof Intl.Segmenter !== "function") return text;
  return [...segmenter(lang).segment(text)].map((part, i) =>
    // 空白留在 span 外面，英文照樣在空白處換行
    /^\s+$/.test(part.segment) || [...part.segment].length > KEEP_MAX ? (
      part.segment
    ) : (
      <span key={i} style={{ whiteSpace: "nowrap" }}>
        {part.segment}
      </span>
    ),
  );
}
