import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import ui from "@/components/ui.module.css";

export default async function NotFound() {
  const t = await getTranslations("invite");
  return (
    <main className={ui.narrow} style={{ display: "grid", placeItems: "center", minHeight: "80dvh", textAlign: "center" }}>
      <div className="sticker-card" style={{ padding: "28px 22px" }}>
        <h1 style={{ fontWeight: 900, margin: "0 0 8px" }}>{t("unavailableTitle")}</h1>
        <p style={{ margin: "0 0 20px" }}>{t("unavailableBody")}</p>
        <Link href="/" className="btn btn-primary">
          {t("makeOwn")}
        </Link>
      </div>
    </main>
  );
}
