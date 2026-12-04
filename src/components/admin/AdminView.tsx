"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { useParams } from "next/navigation";
import { useFormatter, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { HeartIcon } from "@/components/booth/Booth";
import { CopyField } from "@/components/CopyField";
import { CreateForm } from "@/components/home/CreateForm";
import { updateSaved, writeSeen } from "@/components/home/savedInvites";
import { isLocale } from "@/i18n/routing";
import { buildIcs, formatDateTime, googleCalendarUrl } from "@/lib/datetime";
import { useForeignZone } from "@/lib/useForeignZone";
import type { Answer, InviteContent, ResponseRow } from "@/lib/types";
import ui from "@/components/ui.module.css";
import s from "./admin.module.css";

type Data = {
  invite: {
    id: string;
    locale: string;
    content: InviteContent;
    hidden: boolean;
    openedAt: string | null;
    createdAt: string;
    expiresAt: string;
  };
  responses: ResponseRow[];
};

type State =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  | { kind: "ready"; data: Data }
  | { kind: "deleted" };

export function AdminView() {
  const t = useTranslations("admin");
  const tc = useTranslations("common");
  const format = useFormatter();
  const params = useParams<{ locale: string; id: string }>();
  const [state, setState] = useState<State>({ kind: "loading" });
  const [token, setToken] = useState<string | null>(null);
  const [editing, setEditing] = useState(false);
  const [savedNote, setSavedNote] = useState(false);
  const [deleteError, setDeleteError] = useState(false);
  const deleted = state.kind === "deleted";
  // 發起人人在別的時區時，標出回覆的時間是邀請時區
  const ready = state.kind === "ready" ? state.data.invite : null;
  const zone = useForeignZone(ready?.locale ?? "en", ready?.content.timeZone ?? "UTC");

  const load = useCallback(
    /** quiet：背景自動更新，失敗時保留原畫面 */
    async (key: string, quiet = false) => {
      setState((prev) => (prev.kind === "ready" ? prev : { kind: "loading" }));
      try {
        const res = await fetch(`/api/invites/${params.id}`, { headers: { Authorization: `Bearer ${key}` }, cache: "no-store" });
        if (res.ok) {
          const data = (await res.json()) as Data;
          // 記下看過幾則回覆，首頁的紅點就會消失
          writeSeen(params.id, data.responses.length);
          setState((prev) => (prev.kind === "deleted" ? prev : { kind: "ready", data }));
        } else if (!quiet || res.status === 404) {
          const message = res.status === 429 ? t("rateLimited") : t("notFound");
          setState((prev) => (prev.kind === "deleted" ? prev : { kind: "error", message }));
        }
      } catch {
        if (!quiet) setState((prev) => (prev.kind === "deleted" ? prev : { kind: "error", message: t("notFound") }));
      }
    },
    [params.id, t],
  );

  useEffect(() => {
    const key = decodeURIComponent(window.location.hash.slice(1));
    // 讀取 hash 後才知道 token，必須在 effect 裡設定
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setToken(key);
    if (key) void load(key);
    else setState({ kind: "error", message: t("noToken") });
  }, [load, t]);

  // 回覆會自己出現：回到這個分頁時、開著時每 30 秒更新一次（編輯中不更新）
  useEffect(() => {
    if (!token || editing || deleted) return;
    const refresh = () => {
      if (document.visibilityState === "visible") void load(token, true);
    };
    const timer = window.setInterval(refresh, 30_000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
    };
  }, [token, editing, deleted, load]);

  async function remove() {
    if (!token || !window.confirm(t("deleteConfirm"))) return;
    setDeleteError(false);
    const res = await fetch(`/api/invites/${params.id}`, { method: "DELETE", headers: { Authorization: `Bearer ${token}` } }).catch(() => null);
    if (!res?.ok) {
      setDeleteError(true);
      return;
    }
    setState({ kind: "deleted" });
    // 同步移除這台裝置上的紀錄
    try {
      const list = JSON.parse(localStorage.getItem("date-invite:mine") ?? "[]") as { id: string }[];
      localStorage.setItem("date-invite:mine", JSON.stringify(list.filter((item) => item.id !== params.id)));
    } catch {
      // localStorage 不可用時略過
    }
  }

  return (
    <main className={ui.narrow}>
      <header className={ui.topbar}>
        <Link href="/" className={ui.brand}>
          <span className={ui.brandMark} aria-hidden="true">
            <HeartIcon size={20} />
          </span>
          {tc("home")}
        </Link>
      </header>

      {state.kind === "loading" && (
        <div className={s.skeleton} aria-busy="true">
          <span className="sr-only">{t("loading")}</span>
        </div>
      )}

      {state.kind === "error" && <p className={`sticker-card ${s.notice}`}>{state.message}</p>}

      {state.kind === "deleted" && (
        <>
          <p className={`sticker-card ${s.notice}`}>{t("deleted")}</p>
          <Link href="/#write" className="btn btn-primary">
            {t("writeAnother")}
          </Link>
        </>
      )}

      {state.kind === "ready" && editing && token && isLocale(state.data.invite.locale) && (
        <div className={s.editWrap}>
          <button
            type="button"
            className="btn btn-small"
            onClick={() => {
              setEditing(false);
              window.scrollTo({ top: 0 });
            }}
          >
            {t("cancelEdit")}
          </button>
          <CreateForm
            edit={{
              id: state.data.invite.id,
              token,
              locale: state.data.invite.locale,
              content: state.data.invite.content,
              onSaved: (locale, to) => {
                updateSaved(params.id, { locale, to });
                setEditing(false);
                setSavedNote(true);
                window.scrollTo({ top: 0 });
                void load(token);
              },
            }}
          />
        </div>
      )}

      {state.kind === "ready" && !editing && (
        <div className={s.view}>
          <div className={s.titleRow}>
            <h1 className={s.title}>{t("title", { to: state.data.invite.content.toName })}</h1>
            <button
              type="button"
              className="btn btn-small"
              onClick={() => {
                setSavedNote(false);
                setEditing(true);
                window.scrollTo({ top: 0 });
              }}
            >
              {t("edit")}
            </button>
          </div>
          <p className={s.meta}>{t("expires", { date: format.dateTime(new Date(state.data.invite.expiresAt), { dateStyle: "medium" }) })}</p>
          {/* 有回覆卻沒有拆信紀錄，代表是在發起人自己的裝置上回的，不顯示「還沒拆信」 */}
          {(state.data.invite.openedAt || !state.data.responses.length) && (
            <p className={s.opened}>
              {state.data.invite.openedAt
                ? t("opened", { time: format.dateTime(new Date(state.data.invite.openedAt), { dateStyle: "medium", timeStyle: "short" }) })
                : t("notOpened", { to: state.data.invite.content.toName })}
            </p>
          )}
          {state.data.invite.hidden && <p className={s.warn}>{t("hidden")}</p>}
          {savedNote && (
            <p className={s.savedNote} role="status">
              {t("savedEdit")}
            </p>
          )}

          <CopyField
            id="share-link"
            label={t("shareLink")}
            value={`${window.location.origin}/${state.data.invite.locale}/i/${state.data.invite.id}`}
          />

          <div className={s.listHeader}>
            <h2>{t("responses", { count: state.data.responses.length })}</h2>
          </div>

          {state.data.responses.length === 0 ? (
            <p className={s.empty}>{t("empty", { to: state.data.invite.content.toName })}</p>
          ) : (
            <ul className={s.list}>
              {state.data.responses.map((r, i) => (
                <li key={r.id} className={s.response} style={{ "--i": Math.min(i, 6) } as CSSProperties}>
                  <p className={s.when}>
                    {formatDateTime(r.answer.date, state.data.invite.locale, state.data.invite.content.timeZone)}
                    {zone && <span className={s.zone}>{zone}</span>}
                  </p>
                  <p className={s.picks}>
                    <span>{r.answer.food}</span>
                    <span>{r.answer.activity}</span>
                  </p>
                  <p className={r.answer.message ? s.message : s.noMessage}>{r.answer.message || t("noMessage")}</p>
                  <p className={s.footnote}>
                    {t("noCount", { count: r.answer.noCount })}
                    <br />
                    {t("answeredAt", { time: format.relativeTime(new Date(r.createdAt)) })}
                  </p>
                  <CalendarRow id={r.id} answer={r.answer} to={state.data.invite.content.toName} />
                </li>
              ))}
            </ul>
          )}

          <div className={s.danger}>
            <button type="button" className="btn-text" onClick={remove}>
              {t("delete")}
            </button>
            {deleteError && (
              <p className={s.warn} role="alert">
                {t("deleteFailed")}
              </p>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

/** 發起人自己的行事曆連結 */
function CalendarRow({ id, answer, to }: { id: number; answer: Answer; to: string }) {
  const t = useTranslations("admin");
  const ti = useTranslations("invite");
  const title = t("calendarTitle", { to });
  const details = [answer.food, answer.activity, answer.message].filter(Boolean).join("\n");
  const ics = `data:text/calendar;charset=utf-8,${encodeURIComponent(buildIcs(title, details, answer.date, `response-${id}`))}`;
  return (
    <p className={s.calendar}>
      <a className="btn btn-small" href={googleCalendarUrl(title, details, answer.date)} target="_blank" rel="noreferrer">
        {ti("addGoogle")}
      </a>
      <a className="btn btn-small" href={ics} download="date.ics">
        {ti("addIcs")}
      </a>
    </p>
  );
}
