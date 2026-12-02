import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// 沒有語言前綴的網址（例如 /）依瀏覽器語言導到 /zh-TW、/zh-CN 或 /en
export default createMiddleware(routing);

export const config = {
  matcher: "/((?!api|_next|_vercel|.*\\..*).*)",
};
