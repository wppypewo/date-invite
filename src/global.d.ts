import type messages from "../messages/zh-TW.json";
import type { Locale } from "@/i18n/routing";

// 讓 next-intl 的 t() 檢查翻譯 key 是否存在
declare module "next-intl" {
  interface AppConfig {
    Locale: Locale;
    Messages: typeof messages;
  }
}
