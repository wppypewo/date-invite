"use client";

import { useEffect, useRef, useState } from "react";
import { useLocale, useTranslations } from "next-intl";
import type { InviteStatus } from "@/app/api/invites/status/route";
import { ghostOut, useFlip } from "@/lib/motion";
import { readSaved, readSeen, tokenOf, writeSaved, type SavedInvite } from "./savedInvites";
import s from "./home.module.css";

type Statuses = Record<string, InviteStatus | null>;

/** 列出這台裝置建立過的邀請，方便找回後台；有新回覆時顯示紅點 */
export function SavedList() {
  const t = useTranslations("saved");
  const locale = useLocale();
  const shortDate = (iso: string) => new Intl.DateTimeFormat(locale, { month: "numeric", day: "numeric" }).format(new Date(iso));
  const [items, setItems] = useState<SavedInvite[]>([]);
  const [statuses, setStatuses] = useState<Statuses>({});
  // 剛移除的（可能連續好幾則），幾秒內都能復原（清單裡的後台連結可能是唯一一份）
  const [removed, setRemoved] = useState<{ item: SavedInvite; index: number }[]>([]);
  const undoTimer = useRef<number | undefined>(undefined);
  const listRef = useRef<HTMLUListElement>(null);
  const barRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => () => window.clearTimeout(undoTimer.current), []);
  // 移除或復原時，其他列滑到新位置
  useFlip(listRef, "li", items.map((x) => x.id).join());

  function remove(index: number) {
    const item = items[index];
    const next = items.filter((x) => x.id !== item.id);
    writeSaved(next);
    setItems(next);
    setRemoved((prev) => [...prev, { item, index }]);
    // 每移除一則就重新計時，期限內全部都能復原
    window.clearTimeout(undoTimer.current);
    undoTimer.current = window.setTimeout(() => {
      ghostOut(barRef.current);
      setRemoved([]);
    }, 6000);
  }

  function undo() {
    if (!removed.length) return;
    const next = [...items];
    // 倒著放回去，每一則回到移除時的位置
    for (const { item, index } of [...removed].reverse()) next.splice(Math.min(index, next.length), 0, item);
    writeSaved(next);
    setItems(next);
    window.clearTimeout(undoTimer.current);
    ghostOut(barRef.current);
    setRemoved([]);
  }

  useEffect(() => {
    let cancelled = false;
    async function refresh() {
      const list = readSaved();
      setItems(list);
      if (!list.length) return;
      try {
        const res = await fetch("/api/invites/status", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ items: list.map((item) => ({ id: item.id, token: tokenOf(item) })) }),
          cache: "no-store",
        });
        if (res.ok && !cancelled) setStatuses(((await res.json()) as { results: Statuses }).results);
      } catch {
        // 查不到狀態就只列出連結
      }
    }
    // 回到這個分頁時重查（可能在別的分頁刪了邀請或有新回覆）
    const onVisible = () => {
      if (document.visibilityState === "visible") void refresh();
    };
    void refresh();
    window.addEventListener("date-invite:saved", refresh);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      cancelled = true;
      window.removeEventListener("date-invite:saved", refresh);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, []);

  if (!items.length && !removed.length) return null;

  return (
    <section className={s.saved} aria-labelledby="saved-title">
      <h2 id="saved-title" className={s.sectionTitle}>
        {t("title")}
      </h2>
      <p className="help">{t("help")}</p>
      <ul ref={listRef}>
        {items.map((item, index) => {
          const status = statuses[item.id];
          const fresh = status ? Math.max(status.responses - readSeen(item.id), 0) : 0;
          return (
            <li key={item.id}>
              <span className={s.savedName}>
                {t("to", { to: status?.to ?? item.to })}
                {/* 建立日期分得出寄給同一個人的兩封 */}
                <span className={s.savedStatus}>
                  {shortDate(item.createdAt)}
                  {/* 狀態查回來才補上：淡入，不是突然多一段字 */}
                  {status !== undefined && (
                    <span className={s.statusIn}>
                      {` · ${status === null ? t("gone") : status.responses ? t("replied", { count: status.responses }) : status.openedAt ? t("opened") : t("unopened")}`}
                    </span>
                  )}
                </span>
              </span>
              {/* 已過期或刪除的就不放「看回覆」 */}
              {status !== null && (
                <a className={`btn btn-small ${s.savedOpen}`} href={item.adminUrl}>
                  {t("open")}
                  {fresh > 0 && (
                    <span className={s.badge} aria-label={t("fresh", { count: fresh })}>
                      {fresh}
                    </span>
                  )}
                </a>
              )}
              <button
                type="button"
                className="btn-text"
                onClick={(e) => {
                  // 這一列留殘影淡出，下面的列滑上來補位
                  ghostOut(e.currentTarget.closest("li"));
                  remove(index);
                }}
              >
                {t("forget")}
              </button>
            </li>
          );
        })}
      </ul>
      {removed.length > 0 && (
        <p ref={barRef} className={s.undoBar} role="status">
          {t("removed", { to: removed.map((r) => r.item.to).join(t("sep")) })}
          <button type="button" className="btn btn-small" onClick={undo}>
            {t("undo")}
          </button>
          {/* 還剩多久能復原：6 秒線性縮短；每移除一則就重來 */}
          <span key={removed.length} className={s.undoTimer} aria-hidden="true" />
        </p>
      )}
    </section>
  );
}
