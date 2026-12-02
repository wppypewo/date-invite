"use client";

import { useRef, useState } from "react";
import { useTranslations } from "next-intl";
import { Swap } from "@/components/Swap";
import s from "./flow.module.css";

const REASONS = ["harassment", "spam", "inappropriate", "other"] as const;

export function ReportButton({ inviteId }: { inviteId: string }) {
  const t = useTranslations("invite");
  const tc = useTranslations("common");
  const dialogRef = useRef<HTMLDialogElement>(null);
  // 不預先勾選理由，避免手滑送出
  const [reason, setReason] = useState<(typeof REASONS)[number] | null>(null);
  const [state, setState] = useState<"idle" | "sending" | "done" | "failed">("idle");

  async function send() {
    if (!dialogRef.current?.open) return;
    setState("sending");
    try {
      const res = await fetch(`/api/invites/${inviteId}/report`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ reason }),
      });
      // 斷線、太頻繁或伺服器出錯時留在原畫面，理由保留，可以再按一次
      setState(res.ok || res.status === 404 ? "done" : "failed");
    } catch {
      setState("failed");
    }
  }

  return (
    <>
      <button type="button" className="btn-text" onClick={() => dialogRef.current?.showModal()}>
        {t("report")}
      </button>
      <dialog ref={dialogRef} className={s.dialog} aria-labelledby="report-title">
        <h2 id="report-title">{t("reportTitle")}</h2>
        {state === "done" ? (
          <p className={s.dialogSwap}>{t("reportDone")}</p>
        ) : (
          <fieldset className={s.reasonList}>
            <legend className="sr-only">{t("reportTitle")}</legend>
            {REASONS.map((r) => (
              <label key={r}>
                <input type="radio" name="reason" value={r} checked={reason === r} onChange={() => setReason(r)} />
                {t(`reasons.${r}`)}
              </label>
            ))}
          </fieldset>
        )}
        {state === "failed" && (
          <p role="alert" className={s.dialogSwap} style={{ margin: "0 0 12px", color: "var(--danger)" }}>
            {t("reportFailed")}
          </p>
        )}
        <div style={{ display: "flex", justifyContent: "space-between", gap: 12 }}>
          <button type="button" className="btn btn-small" onClick={() => dialogRef.current?.close()}>
            {tc("close")}
          </button>
          {state !== "done" && (
            <button type="button" className="btn btn-small btn-primary" disabled={!reason || state === "sending"} onClick={send}>
              <Swap active={state === "sending"} off={t("reportSend")} on={t("submitting")} />
            </button>
          )}
        </div>
      </dialog>
    </>
  );
}
