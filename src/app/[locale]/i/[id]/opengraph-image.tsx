import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { loadOgFonts } from "@/lib/ogFont";
import { getStore } from "@/lib/store";

// 連結貼到 LINE、Messenger、iMessage 時顯示的預覽圖
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A pink envelope in a photo booth · 拍貼機裡的一封粉紅信封";

// 跟網站同一組顏色：螢光粉場地、白色網點、檸檬黃封口、葡萄墨色
const PINK = "#ff3ea5";
const PINK_DEEP = "#e6007e";
const LEMON = "#f4ff3a";
const ENVELOPE = "#ffc2e2";
const INK = "#1a1033";

export default async function Image({ params }: { params: Promise<{ locale: string; id: string }> }) {
  const { id } = await params;
  const invite = /^[A-Za-z0-9]{10}$/.test(id) ? await getStore().getInvite(id) : null;
  const visible = invite && !invite.hidden ? invite : null;

  // 用邀請本身的語言；找不到邀請時退回繁中，只畫信封不寫名字
  const locale = visible?.locale ?? "zh-TW";
  const t = await getTranslations({ locale, namespace: "meta" });
  const brand = (await getTranslations({ locale, namespace: "common" }))("brand");
  const title = visible ? t("ogTitle", { to: visible.content.toName }) : t("inviteTitle");
  const sub = visible ? t("ogSub") : t("inviteDescription");

  const fonts = await loadOgFonts(title + sub + brand, locale === "zh-CN");
  // 字型取不到時只畫信封，避免中文變成方塊
  const showText = fonts.length > 0;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          gap: 72,
          background: PINK,
          backgroundImage: "radial-gradient(circle, rgba(255,255,255,0.3) 5px, transparent 6px)",
          backgroundSize: "40px 40px",
          border: "18px solid #ffffff",
          fontFamily: fonts.map((f) => f.name).join(", ") || undefined,
          color: INK,
        }}
      >
        {/* 信封：粉紅信封、檸檬黃封口、螢光粉封蠟，跟拆信那一頁同一個 */}
        <div style={{ display: "flex", transform: "rotate(-5deg)" }}>
          <svg width="420" height="300" viewBox="0 0 420 300">
            <rect x="6" y="22" width="400" height="270" rx="24" fill="rgba(26,16,51,0.28)" />
            <rect x="6" y="6" width="400" height="270" rx="24" fill={ENVELOPE} stroke={INK} strokeWidth="7" />
            <path d="M10 20 L206 160 L402 20 Z" fill={LEMON} stroke={INK} strokeWidth="7" strokeLinejoin="round" />
            <circle cx="206" cy="160" r="42" fill={PINK_DEEP} stroke={INK} strokeWidth="7" />
            <path
              d="M206 182 C184 166 180 150 191 143 C198 139 204 143 206 149 C208 143 214 139 221 143 C232 150 228 166 206 182 Z"
              fill="#ffffff"
            />
          </svg>
        </div>

        {showText ? (
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 560 }}>
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                padding: "6px 22px",
                borderRadius: 999,
                background: LEMON,
                fontSize: 30,
                marginBottom: 22,
              }}
            >
              {brand}
            </div>
            <div style={{ fontSize: title.length > 12 ? 64 : 80, lineHeight: 1.15, color: "#ffffff", textShadow: `0 5px 0 ${INK}` }}>{title}</div>
            <div
              style={{
                display: "flex",
                alignSelf: "flex-start",
                marginTop: 26,
                padding: "8px 24px",
                borderRadius: 22,
                background: "#ffffff",
                fontSize: 36,
              }}
            >
              {sub}
            </div>
          </div>
        ) : null}
      </div>
    ),
    { ...size, fonts },
  );
}
