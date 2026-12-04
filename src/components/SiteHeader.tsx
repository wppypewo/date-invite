import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { HeartIcon } from "./booth/Booth";
import { LangSwitch } from "./LangSwitch";
import s from "./ui.module.css";

export async function SiteHeader({ path }: { path: "/" | "/privacy" }) {
  const t = await getTranslations("common");
  return (
    <header className={s.topbar}>
      <Link href="/" className={s.brand}>
        <span className={s.brandMark} aria-hidden="true">
          <HeartIcon size={20} />
        </span>
        {t("brand")}
      </Link>
      <LangSwitch path={path} />
    </header>
  );
}

export async function SiteFooter() {
  const t = await getTranslations("common");
  const th = await getTranslations("home");
  return (
    <footer className={s.footer}>
      <p>{th("footerNote")}</p>
      <Link href="/privacy">{t("privacy")}</Link>
    </footer>
  );
}
