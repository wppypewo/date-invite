import { ImageResponse } from "next/og";
import { getTranslations } from "next-intl/server";
import { loadOgFonts } from "@/lib/ogFont";
import { getStore } from "@/lib/store";

// 連結貼到 LINE、Messenger、iMessage 時顯示的預覽圖
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "A red envelope · 一封紅色信封";

const PAPER = "#fff7ea";
const INK = "#2e2a47";
const ENVELOPE = "#c8414f";
const FLAP = "#a83240";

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
          background: PAPER,
          backgroundImage:
            "linear-gradient(to right, rgba(46,42,71,0.06) 2px, transparent 2px), linear-gradient(to bottom, rgba(46,42,71,0.06) 2px, transparent 2px)",
          backgroundSize: "48px 48px",
          fontFamily: fonts.map((f) => f.name).join(", ") || undefined,
          color: INK,
        }}
      >
        {/* 信封：外框粗線＋硬陰影，跟網站的手繪貼紙風一致 */}
        <div style={{ display: "flex", transform: "rotate(-5deg)" }}>
          <svg width="420" height="300" viewBox="0 0 420 300">
            <rect x="14" y="14" width="400" height="280" rx="22" fill={INK} />
            <rect x="6" y="6" width="400" height="280" rx="22" fill={ENVELOPE} stroke={INK} strokeWidth="6" />
            <path d="M12 26 L206 168 L400 26" fill="none" stroke={FLAP} strokeWidth="10" strokeLinejoin="round" />
            <path d="M12 26 L206 168 L400 26" fill="none" stroke={INK} strokeWidth="6" strokeLinejoin="round" />
            <circle cx="206" cy="166" r="40" fill={PAPER} stroke={INK} strokeWidth="6" />
            <path
              d="M206 186 C182 170 178 152 190 145 C198 140 204 145 206 151 C208 145 214 140 222 145 C234 152 230 170 206 186 Z"
              fill={ENVELOPE}
            />
          </svg>
        </div>

        {showText ? (
          <div style={{ display: "flex", flexDirection: "column", maxWidth: 560 }}>
            <div style={{ fontSize: 30, color: ENVELOPE, marginBottom: 18 }}>{brand}</div>
            <div style={{ fontSize: title.length > 12 ? 64 : 80, lineHeight: 1.15 }}>{title}</div>
            <div style={{ fontSize: 36, marginTop: 24, color: "#5b5672" }}>{sub}</div>
          </div>
        ) : null}
      </div>
    ),
    { ...size, fonts },
  );
}
