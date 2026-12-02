"use client";

/** 在瀏覽器把照片縮到長邊 1280px 並轉成 JPEG，減少上傳量也去掉 EXIF（含 GPS） */
export async function compressImage(file: File, maxBytes = 1_400_000): Promise<Blob> {
  let source: ImageBitmap | HTMLImageElement;
  try {
    source = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    // 舊版 Safari 不支援 createImageBitmap 選項時，改用 <img> 解碼
    const url = URL.createObjectURL(file);
    source = await new Promise<HTMLImageElement>((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = reject;
      img.src = url;
    }).finally(() => URL.revokeObjectURL(url));
  }

  const sizes = [1280, 1024, 800];
  const qualities = [0.82, 0.72, 0.62];
  for (let i = 0; i < sizes.length; i++) {
    const scale = Math.min(1, sizes[i] / Math.max(source.width, source.height));
    const canvas = document.createElement("canvas");
    canvas.width = Math.round(source.width * scale);
    canvas.height = Math.round(source.height * scale);
    const ctx = canvas.getContext("2d");
    if (!ctx) break;
    ctx.drawImage(source, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/jpeg", qualities[i]));
    if (blob && (blob.size <= maxBytes || i === sizes.length - 1)) return blob;
  }
  throw new Error("compress failed");
}
