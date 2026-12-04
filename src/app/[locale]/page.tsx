import { getLocale, getTranslations } from "next-intl/server";
import { CreateForm } from "@/components/home/CreateForm";
import { HeroDemo } from "@/components/home/HeroDemo";
import { SavedList } from "@/components/home/SavedList";
import { SiteFooter, SiteHeader } from "@/components/SiteHeader";
import { DEFAULTS } from "@/lib/defaults";
import type { Locale } from "@/i18n/routing";
import ui from "@/components/ui.module.css";
import s from "@/components/home/home.module.css";

export default async function HomePage() {
  const t = await getTranslations("home");
  const locale = (await getLocale()) as Locale;
  const defaults = DEFAULTS[locale];

  return (
    <div className={s.field}>
      <div className={ui.page}>
        <SiteHeader path="/" />
        <main>
          {/* 回來看回覆的人一進來就看到自己的邀請；第一次來的人這塊不出現 */}
          <SavedList />
          <section className={s.hero}>
            <div className={s.heroText}>
              <h1 className={s.headline}>
                {t.rich("headline", {
                  mark: (chunks) => <mark>{chunks}</mark>,
                  // 中文標題的詞組不拆開（例如「做成一台」不會斷成「做成一／台」）
                  nb: (chunks) => <span className={s.nb}>{chunks}</span>,
                })}
              </h1>
              <p className={s.sub}>{t("sub")}</p>
              <a href="#write" className={`btn btn-primary ${s.cta}`}>
                {t("cta")}
              </a>
            </div>
            <HeroDemo question={defaults.question} noLines={defaults.noLines} />
          </section>

          <section id="write" className={s.write}>
            <CreateForm />
          </section>
        </main>
      </div>
      <SiteFooter />
    </div>
  );
}
