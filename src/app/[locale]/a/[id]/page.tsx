import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminView } from "@/components/admin/AdminView";

export const metadata: Metadata = {
  robots: { index: false, follow: false },
  referrer: "no-referrer",
};

/** 秘密後台：token 在網址 # 後面，只在瀏覽器端讀取 */
export default function AdminPage() {
  return (
    <Suspense>
      <AdminView />
    </Suspense>
  );
}
