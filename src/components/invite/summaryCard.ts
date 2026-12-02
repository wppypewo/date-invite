"use client";

/** 把約會內容畫成一張直式圖片（1080×1350），讓對方長按存下或分享 */

type CardData = {
  title: string;
  rows: { label: string; value: string }[];
  footer: string;
};

function wrapLines(ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) {
  const lines: string[] = [];
  for (const paragraph of text.split("\n")) {
    let line = "";
    // 逐字斷行，中文沒有空格也能換行
    for (const char of [...paragraph]) {
      const next = line + char;
      if (ctx.measureText(next).width > maxWidth && line) {
        lines.push(line);
        line = char;
      } else {
        line = next;
      }
    }
    lines.push(line);
  }
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    kept[maxLines - 1] = kept[maxLines - 1].slice(0, -1) + "…";
    return kept;
  }
  return lines;
}

export async function renderSummaryCard(data: CardData): Promise<string> {
  const W = 1080;
  const H = 1350;
  const canvas = document.createElement("canvas");
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext("2d");
  if (!ctx) return "";

  await document.fonts?.ready;
  const family = getComputedStyle(document.body).fontFamily || "sans-serif";

  // 圖片固定用淺色紙張配色，存下來在哪裡看都一樣
  const paper = "#fff7ea";
  const ink = "#2e2a47";
  const soft = "#5b5672";
  const accent = "#d93a4a";
  const accentSoft = "#ffd9d3";

  ctx.fillStyle = paper;
  ctx.fillRect(0, 0, W, H);
  ctx.strokeStyle = "rgba(46,42,71,0.07)";
  ctx.lineWidth = 2;
  for (let x = 0; x <= W; x += 54) {
    ctx.beginPath();
    ctx.moveTo(x, 0);
    ctx.lineTo(x, H);
    ctx.stroke();
  }
  for (let y = 0; y <= H; y += 54) {
    ctx.beginPath();
    ctx.moveTo(0, y);
    ctx.lineTo(W, y);
    ctx.stroke();
  }

  // 貼紙陰影＋卡片
  const card = { x: 90, y: 110, w: W - 180, h: H - 220 };
  ctx.fillStyle = ink;
  ctx.beginPath();
  ctx.roundRect(card.x + 14, card.y + 14, card.w, card.h, 36);
  ctx.fill();
  ctx.fillStyle = "#fffdf8";
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7;
  ctx.beginPath();
  ctx.roundRect(card.x, card.y, card.w, card.h, 36);
  ctx.fill();
  ctx.stroke();

  // 標題底下的螢光筆
  ctx.font = `84px ${family}`;
  const titleWidth = ctx.measureText(data.title).width;
  ctx.fillStyle = accentSoft;
  ctx.fillRect(W / 2 - titleWidth / 2 - 16, card.y + 150, titleWidth + 32, 34);
  ctx.fillStyle = accent;
  ctx.textAlign = "center";
  ctx.textBaseline = "alphabetic";
  ctx.fillText(data.title, W / 2, card.y + 170);
  ctx.fillText("♥", W / 2, card.y + 70 + 10);

  let y = card.y + 290;
  const left = card.x + 80;
  const valueLeft = card.x + 260;
  const valueWidth = card.x + card.w - 80 - valueLeft;
  ctx.textAlign = "left";
  for (const row of data.rows) {
    if (!row.value) continue;
    ctx.font = `40px ${family}`;
    ctx.fillStyle = soft;
    ctx.fillText(row.label, left, y);
    ctx.font = `50px ${family}`;
    ctx.fillStyle = ink;
    const lines = wrapLines(ctx, row.value, valueWidth, 4);
    lines.forEach((line, i) => ctx.fillText(line, valueLeft, y + i * 66));
    y += Math.max(lines.length, 1) * 66 + 54;
    // 虛線分隔
    ctx.strokeStyle = "rgba(46,42,71,0.25)";
    ctx.setLineDash([12, 12]);
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(left, y - 52);
    ctx.lineTo(card.x + card.w - 80, y - 52);
    ctx.stroke();
    ctx.setLineDash([]);
  }

  ctx.font = `44px ${family}`;
  ctx.fillStyle = ink;
  ctx.textAlign = "center";
  ctx.fillText(data.footer, W / 2, card.y + card.h - 70);

  return canvas.toDataURL("image/png");
}
