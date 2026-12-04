"use client";

/**
 * 把約定畫成一條拍貼機貼紙（寬 1080，高 1620 起跳、內容多時最高 1920），讓對方長按存下或分享。
 * 版面：螢光粉網點底＋白色紙邊；上面是加白邊的大標題，有照片就排一列拍貼格，中間每一項一格貼紙，最下面是兩個人的名字。
 * 圖片固定用淺色配色，存下來在哪裡看都一樣。
 */

type CardData = {
  title: string;
  rows: { label: string; value: string }[];
  footer: string;
  /** 邀請裡的照片（最多 3 張） */
  photos?: string[];
};

/** 照片最多等這麼久；請求卡住就略過那張，貼紙條照樣印出來 */
const PHOTO_TIMEOUT_MS = 4000;

/** 用 CORS 載入照片；載不到（或主機沒給 CORS、或逾時）就略過，不讓整張圖畫不出來 */
function loadImage(src: string) {
  return new Promise<HTMLImageElement | null>((resolve) => {
    const img = new Image();
    const timer = window.setTimeout(() => {
      img.src = "";
      resolve(null);
    }, PHOTO_TIMEOUT_MS);
    img.crossOrigin = "anonymous";
    img.onload = () => {
      window.clearTimeout(timer);
      resolve(img);
    };
    img.onerror = () => {
      window.clearTimeout(timer);
      resolve(null);
    };
    img.src = src;
  });
}

const W = 1080;
/** 高度：內容少時 2:3；長的選項或留言放不下時往下加長，最多 9:16 */
const MIN_H = 1620;
const MAX_H = 1920;
const INK = "#1a1033";
const PINK = "#ff3ea5";
const PINK_DEEP = "#e6007e";
const BLUE = "#2e6bff";
const LEMON = "#f4ff3a";
/** 每一格標籤的顏色輪流換 */
const TAGS = [
  { fill: PINK_DEEP, text: "#ffffff" },
  { fill: BLUE, text: "#ffffff" },
  { fill: LEMON, text: INK },
  { fill: PINK_DEEP, text: "#ffffff" },
];
const STAR = "M12 0 C13 7 17 11 24 12 C17 13 13 17 12 24 C11 17 7 13 0 12 C7 11 11 7 12 0 Z";

/** 切成字素（表情符號、組合字不會被切半）；舊瀏覽器沒有 Segmenter 就退回 code point */
function graphemes(text: string) {
  if (typeof Intl.Segmenter !== "function") return [...text];
  return [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map((s) => s.segment);
}

/** 切成詞：英文在空白處換行，中文每個詞都是一個片段 */
function words(text: string) {
  if (typeof Intl.Segmenter !== "function") return [...text];
  return [...new Intl.Segmenter(undefined, { granularity: "word" }).segment(text)].map((s) => s.segment);
}

/** 放不下就從尾巴拿掉字素、補上「…」，量到放得下為止 */
function ellipsize(ctx: CanvasRenderingContext2D, text: string, maxWidth: number) {
  if (ctx.measureText(text).width <= maxWidth) return text;
  const chars = graphemes(text);
  while (chars.length && ctx.measureText(chars.join("") + "…").width > maxWidth) chars.pop();
  return chars.join("").trimEnd() + "…";
}

/** 不放在行首的標點（，。！？」等）：遇到時把上一行最後一個字一起帶下來 */
const NO_START = /^[，。、！？；：」』）》〉】,.!?;:)\]}…]/u;

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const fits = (s: string) => ctx.measureText(s).width <= maxWidth;
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    for (const word of words(paragraph)) {
      if (fits(line + word)) {
        line += word;
      } else if (/^\s+$/.test(word)) {
        lines.push(line);
        line = "";
      } else if (fits(word)) {
        const chars = graphemes(line);
        // 標點不放行首：上一行最後一個字跟著換行（上一行至少留一個字）
        const carry = NO_START.test(word) && chars.length > 1 ? chars.pop()! : "";
        lines.push(chars.join("").trimEnd());
        line = carry + word;
      } else {
        // 一個詞比整行還長（一長串英文字母）：逐字素斷開
        for (const char of graphemes(word)) {
          if (!fits(line + char) && line) {
            lines.push(line.trimEnd());
            line = char;
          } else {
            line += char;
          }
        }
      }
    }
    lines.push(line.trimEnd());
  }
  if (lines.length <= maxLines) return lines;
  const kept = lines.slice(0, maxLines);
  kept[maxLines - 1] = ellipsize(ctx, kept[maxLines - 1] + "…", maxWidth);
  return kept;
}

/** 從 max 開始每次縮 4px，直到一行放得下（最小 min）；回傳字級 */
function fitFont(ctx: CanvasRenderingContext2D, text: string, weight: number, family: string, max: number, min: number, maxWidth: number) {
  let size = max;
  ctx.font = `${weight} ${size}px ${family}`;
  while (size > min && ctx.measureText(text).width > maxWidth) {
    size -= 4;
    ctx.font = `${weight} ${size}px ${family}`;
  }
  return size;
}

/** 貼紙字：先描粗邊再填色 */
function stickerText(ctx: CanvasRenderingContext2D, text: string, x: number, y: number, fill: string, stroke: string, width: number) {
  ctx.lineJoin = "round";
  ctx.lineWidth = width;
  ctx.strokeStyle = stroke;
  ctx.strokeText(text, x, y);
  ctx.fillStyle = fill;
  ctx.fillText(text, x, y);
}

function star(ctx: CanvasRenderingContext2D, x: number, y: number, size: number, fill: string) {
  ctx.save();
  ctx.translate(x - size / 2, y - size / 2);
  ctx.scale(size / 24, size / 24);
  const path = new Path2D(STAR);
  ctx.fillStyle = fill;
  ctx.fill(path);
  ctx.lineWidth = 1.4;
  ctx.strokeStyle = INK;
  ctx.stroke(path);
  ctx.restore();
}

export async function renderSummaryCard(data: CardData): Promise<string> {
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = MIN_H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  const family = getComputedStyle(document.body).fontFamily || "sans-serif";
  // 圓體的中文字是分段載入的：先把圖上會用到的字載好，畫出來才不會變成系統字
  const allText = [data.title, data.footer, ...data.rows.flatMap((r) => [r.label, r.value])].join("");
  await Promise.all(["900", "800"].map((w) => document.fonts?.load(`${w} 60px ${family}`, allText).catch(() => [])));
  await document.fonts?.ready;
  const photos = (await Promise.all((data.photos ?? []).slice(0, 3).map(loadImage))).filter((x): x is HTMLImageElement => x !== null);

  // ---------- 先量版面 ----------
  // 中間的格子：有內容的才畫。每格 = 標籤 + 內容行；先縮字級、還放不下才少印幾行（最後一行補「…」）
  const rows = data.rows.filter((r) => r.value);
  const top = photos.length ? 590 : 320;
  const gap = 28;
  const boxX = 100;
  const boxW = W - 200;
  /** 卡片底到圖片底：放名字的空間 */
  const footerSpace = 190;
  const cardHeight = (lines: number, size: number) => 104 + size * 1.45 + (lines - 1) * size * 1.25;
  let layout = { size: 40, lines: rows.map(() => [] as string[]), heights: rows.map(() => 0), total: 0 };
  search: for (const maxLines of [4, 3, 2, 1]) {
    for (const size of [56, 52, 48, 44, 40]) {
      ctx.font = `800 ${size}px ${family}`;
      const lines = rows.map((r) => wrapLines(ctx, r.value, boxW - 96, maxLines));
      const heights = lines.map((l) => cardHeight(l.length, size));
      const total = heights.reduce((a, h) => a + h, 0) + gap * Math.max(rows.length - 1, 0);
      layout = { size, lines, heights, total };
      if (top + total + footerSpace <= MAX_H) break search;
    }
  }
  const H = Math.min(Math.max(Math.ceil(top + layout.total + footerSpace), MIN_H), MAX_H);
  // 內容少時每格加高一點（最多 100），留白分給卡片，不要全堆在上下
  const spare = H - footerSpace - top - layout.total;
  const extra = rows.length ? Math.min(Math.max(spare / rows.length, 0), 100) : 0;
  canvas.height = H;

  // 底：螢光粉＋白色網點
  ctx.fillStyle = PINK;
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "rgba(255,255,255,0.28)";
  for (let y = 22; y < H; y += 44) {
    for (let x = 22; x < W; x += 44) {
      ctx.beginPath();
      ctx.arc(x, y, 5, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  // 白色紙邊
  ctx.strokeStyle = "#ffffff";
  ctx.lineWidth = 36;
  ctx.strokeRect(18, 18, W - 36, H - 36);

  // 標題（左右留給星星）
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  const titleSize = fitFont(ctx, data.title, 900, family, 104, 60, W - 340);
  stickerText(ctx, data.title, W / 2, 230, INK, "#ffffff", titleSize / 4);
  star(ctx, 150, 150, 70, LEMON);
  star(ctx, 935, 120, 52, "#ffffff");
  star(ctx, 960, 250, 34, LEMON);

  // 拍貼格：每張照片一格白框，稍微歪一點，像剛從機台撕下來的
  if (photos.length) {
    const cellH = 260;
    const cellW = 195;
    const gapX = 36;
    const startX = (W - (cellW * photos.length + gapX * (photos.length - 1))) / 2;
    photos.forEach((img, i) => {
      const x = startX + i * (cellW + gapX);
      const y = 290;
      ctx.save();
      ctx.translate(x + cellW / 2, y + cellH / 2);
      ctx.rotate([-0.05, 0.035, -0.025][i] ?? 0);
      ctx.translate(-(x + cellW / 2), -(y + cellH / 2));
      ctx.fillStyle = "rgba(122,0,70,0.35)";
      ctx.beginPath();
      ctx.roundRect(x, y + 12, cellW, cellH, 18);
      ctx.fill();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.roundRect(x, y, cellW, cellH, 18);
      ctx.fill();
      // 照片裁成 3:4 塞進白框裡（下緣白邊留寬一點，像拍貼）
      const iw = cellW - 28;
      const ih = cellH - 56;
      const scale = Math.max(iw / img.naturalWidth, ih / img.naturalHeight);
      const sw = iw / scale;
      const sh = ih / scale;
      ctx.beginPath();
      ctx.roundRect(x + 14, y + 14, iw, ih, 10);
      ctx.clip();
      ctx.drawImage(img, (img.naturalWidth - sw) / 2, (img.naturalHeight - sh) / 2, sw, sh, x + 14, y + 14, iw, ih);
      ctx.restore();
    });
  }

  let y = top + Math.max(spare - extra * rows.length, 0) / 2;
  rows.forEach((row, i) => {
    const tag = TAGS[i % TAGS.length];
    const boxH = layout.heights[i] + extra;
    const tilt = (i % 2 ? 1 : -1) * 0.012;
    ctx.save();
    ctx.translate(W / 2, y + boxH / 2);
    ctx.rotate(tilt);
    ctx.translate(-W / 2, -(y + boxH / 2));
    // 貼紙厚度＋白卡
    ctx.fillStyle = "rgba(122,0,70,0.35)";
    ctx.beginPath();
    ctx.roundRect(boxX, y + 12, boxW, boxH, 40);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.beginPath();
    ctx.roundRect(boxX, y, boxW, boxH, 40);
    ctx.fill();

    // 左上角的標籤
    ctx.font = `900 40px ${family}`;
    ctx.textAlign = "left";
    const tagW = Math.min(ctx.measureText(row.label).width + 56, boxW - 72);
    ctx.fillStyle = tag.fill;
    ctx.beginPath();
    ctx.roundRect(boxX + 36, y + 30, tagW, 64, 32);
    ctx.fill();
    ctx.fillStyle = tag.text;
    ctx.fillText(ellipsize(ctx, row.label, tagW - 56), boxX + 64, y + 76);

    // 內容：第一行基線在標籤下方 size 處，行距 1.25；加高的部分平均分在上下
    const size = layout.size;
    ctx.font = `800 ${size}px ${family}`;
    ctx.fillStyle = INK;
    layout.lines[i].forEach((line, j) => ctx.fillText(line, boxX + 48, y + extra / 2 + 104 + size + j * size * 1.25));
    ctx.restore();
    y += boxH + gap;
  });

  // 最下面：兩個人的名字
  ctx.textAlign = "center";
  const footerSize = fitFont(ctx, data.footer, 900, family, 60, 36, W - 180);
  stickerText(ctx, ellipsize(ctx, data.footer, W - 180), W / 2, H - 92, "#ffffff", INK, footerSize / 3.75);

  return canvas.toDataURL("image/png");
}
