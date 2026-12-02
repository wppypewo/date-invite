import * as rootParams from "next/root-params";
import { notFound } from "next/navigation";
import { getRequestConfig } from "next-intl/server";
import { isLocale } from "./routing";

export default getRequestConfig(async ({ locale }) => {
  // 呼叫端明確指定 locale 時直接用；否則讀 [locale] 網址片段
  if (!locale) {
    const paramValue = await rootParams.locale();
    if (isLocale(paramValue)) {
      locale = paramValue;
    } else {
      notFound();
    }
  }

  return {
    locale,
    messages: (await import(`../../messages/${locale}.json`)).default,
    timeZone: "Asia/Taipei",
  };
});
