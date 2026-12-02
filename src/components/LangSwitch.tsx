import { getLocale, getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { locales } from "@/i18n/routing";
import s from "./ui.module.css";

const SHORT = { "zh-TW": "繁", "zh-CN": "简", en: "EN" } as const;
const FULL = { "zh-TW": "繁體中文", "zh-CN": "简体中文", en: "English" } as const;

export async function LangSwitch({ path }: { path: "/" | "/privacy" }) {
  const current = await getLocale();
  const t = await getTranslations("common");
  return (
    <nav aria-label={t("language")}>
      <ul className={s.langs}>
        {locales.map((l) => (
          <li key={l}>
            <Link href={path} locale={l} aria-current={l === current} aria-label={FULL[l]} lang={l}>
              {SHORT[l]}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
