import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { NextIntlClientProvider } from "next-intl";
import { getMessages, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { InviteFlow } from "@/components/invite/InviteFlow";
import { DEFAULTS } from "@/lib/defaults";
import { getStore } from "@/lib/store";
import s from "@/components/invite/flow.module.css";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("meta");
  return {
    title: t("inviteTitle"),
    description: t("inviteDescription"),
    // 邀請頁不讓搜尋引擎收錄
    robots: { index: false, follow: false },
    referrer: "no-referrer",
  };
}

export default function InvitePage({ params, searchParams }: PageProps<"/[locale]/i/[id]">) {
  return (
    <Suspense
      fallback={
        <main className={s.stage}>
          <div className={s.skeletonEnvelope} aria-hidden="true" />
        </main>
      }
    >
      <InviteLoader params={params} searchParams={searchParams} />
    </Suspense>
  );
}

async function InviteLoader({
  params,
  searchParams,
}: {
  params: PageProps<"/[locale]/i/[id]">["params"];
  searchParams: PageProps<"/[locale]/i/[id]">["searchParams"];
}) {
  const { id } = await params;
  // 發起人自己試玩：不送回覆、不記拆信、不留紀錄
  const preview = (await searchParams).preview === "1";
  // 邀請內容每次都要讀最新的（修改、隱藏、過期），明確標成請求時渲染
  await connection();
  const invite = /^[A-Za-z0-9]{10}$/.test(id) ? await getStore().getInvite(id) : null;

  if (!invite || invite.hidden) {
    const t = await getTranslations("invite");
    return (
      <main className={s.stage}>
        <div className={`sticker-card ${s.card}`} style={{ textAlign: "center" }}>
          <h1 className={s.stepTitle}>{t("unavailableTitle")}</h1>
          <p>{t("unavailableBody")}</p>
          <Link href="/" className="btn btn-primary">
            {t("makeOwn")}
          </Link>
        </div>
      </main>
    );
  }

  // 邀請用發起人選的語言顯示，不論網址前綴是哪一種
  const messages = await getMessages({ locale: invite.locale });
  return (
    <NextIntlClientProvider locale={invite.locale} messages={messages}>
      <InviteFlow
        invite={{ id: invite.id, locale: invite.locale, content: invite.content }}
        defaults={DEFAULTS[invite.locale]}
        preview={preview}
      />
    </NextIntlClientProvider>
  );
}
