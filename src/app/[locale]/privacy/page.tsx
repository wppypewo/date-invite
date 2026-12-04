import { getTranslations } from "next-intl/server";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import ui from "@/components/ui.module.css";
import s from "./privacy.module.css";

const SECTIONS = ["collect", "who", "keep", "report", "service", "cookie"] as const;

export async function generateMetadata() {
  const t = await getTranslations("privacy");
  return { title: t("title") };
}

export default async function PrivacyPage() {
  const t = await getTranslations("privacy");
  return (
    <>
      <div className={ui.narrow}>
        <SiteHeader path="/privacy" />
        <main className={`sticker-card ${s.body}`}>
          <h1>{t("title")}</h1>
          <p className={s.updated}>{t("updated")}</p>
          {SECTIONS.map((key) => (
            <section key={key}>
              <h2>{t(`${key}Title`)}</h2>
              <p>{t(`${key}Body`)}</p>
            </section>
          ))}
        </main>
      </div>
      <SiteFooter />
    </>
  );
}
