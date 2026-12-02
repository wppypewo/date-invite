# 小信封：約會邀請產生器

填名字和幾個約會選項，產生一個邀請連結。對方拆信後會看到問句，按「不要」的話按鈕會先變小、換台詞，台詞用完就開始逃跑。答應後依序選時間、吃什麼、做什麼、留言，最後拿到確認單圖片、倒數計時和行事曆連結。發起人用秘密後台連結看回覆。

- 介面：繁中 `/zh-TW`、簡中 `/zh-CN`、英文 `/en`
- 技術：Next.js 16（App Router、Cache Components）、next-intl、Neon Postgres、Vercel Blob、Upstash Redis、canvas-confetti
- 音效與背景音樂：Web Audio 即時合成，沒有音檔

## 本機開發

```bash
npm install
```

Turbopack dev 模式目前下載粉圓體中文字型切片會失敗（`Can't resolve '@vercel/turbopack-next/internal/font/google/font'`），所以用 production 模式跑：

```bash
npm run build && ALLOW_LOCAL_FALLBACK=1 npx next start --port 3210
```

沒設定雲端服務時，資料存在 `.data/dev-db.json`、照片存在 `.data/uploads/`、限流用記憶體。

## 部署到 Vercel

1. 把專案推到 GitHub，在 Vercel 匯入（或在專案資料夾執行 `npx vercel`）。
2. 在 Vercel 專案的 Storage / Marketplace 加入：
   - **Neon**（Postgres）：自動設定 `DATABASE_URL`
   - **Blob**：自動設定 `BLOB_READ_WRITE_TOKEN`
   - **Upstash for Redis**：自動設定 `KV_REST_API_URL`、`KV_REST_API_TOKEN`
3. 在 Environment Variables 手動加：
   - `IP_HASH_SALT`：`openssl rand -hex 32` 產生
   - `CRON_SECRET`：`openssl rand -hex 32` 產生
4. 重新部署。資料表會在第一次使用時自動建立。`vercel.json` 設定了每天清理一次過期邀請。

## 安全設計

- 後台 token 256 bits，資料庫只存 SHA-256；後台網址把 token 放在 `#` 後面，不會進伺服器 log
- IP 只存加鹽雜湊，用於限流與檢舉去重
- 文字欄位禁止網址；照片用檔頭判斷格式，上限 1.5MB×3，瀏覽器端先壓縮並去除 EXIF
- 限流（每 IP）：建立 5 次／小時、回覆 10 次／10 分、檢舉 5 次／小時、後台 60 次／10 分
- 同一則邀請 3 個不同來源檢舉後自動隱藏；每則最多 20 筆回覆；90 天自動刪除
