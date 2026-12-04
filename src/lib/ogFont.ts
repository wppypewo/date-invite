import "server-only";

type OgFont = { name: string; data: ArrayBuffer; style: "normal"; weight: 900 };

/**
 * 從 Google Fonts 取只含指定字元的字型檔（satori 不吃 woff2，CSS API 沒帶 UA 時會給 TTF）。
 * 字元先去重、排序，送出去的只是一組字，看不出原句。取不到就回傳 null。
 */
async function loadGoogleFont(family: string, text: string): Promise<OgFont | null> {
  // 跟網站標題一樣用最粗的 900
  const chars = [...new Set(text)].sort().join("");
  const url = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(family)}:wght@900&text=${encodeURIComponent(chars)}`;
  try {
    const css = await (await fetch(url, { signal: AbortSignal.timeout(4000) })).text();
    const src = css.match(/src: url\((.+?)\) format\('(opentype|truetype)'\)/)?.[1];
    if (!src) return null;
    const res = await fetch(src, { signal: AbortSignal.timeout(4000) });
    if (!res.ok) return null;
    return { name: family, data: await res.arrayBuffer(), style: "normal", weight: 900 };
  } catch {
    return null;
  }
}

/** 繁中與英文用網站的圓體（Chiron GoRound TC）；簡中圓體缺字，整句改用 Noto Sans SC，避免同一行混兩種字型 */
export async function loadOgFonts(text: string, simplified: boolean): Promise<OgFont[]> {
  const primary = await loadGoogleFont(simplified ? "Noto Sans SC" : "Chiron GoRound TC", text);
  if (primary) return [primary];
  const fallback = simplified ? await loadGoogleFont("Chiron GoRound TC", text) : null;
  return fallback ? [fallback] : [];
}
