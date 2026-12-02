"use client";

import { Fragment, useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import { getAudio } from "@/lib/audio";
import { buildIcs, formatDateParts, formatDateTime, googleCalendarUrl, zonedParts, zonedToIso } from "@/lib/datetime";
import { useForeignZone } from "@/lib/useForeignZone";
import { LIMITS, type Answer, type PublicInvite } from "@/lib/types";
import { Me, Other, Stamp } from "@/components/chat/Bubbles";
import { avoidBox, pickSpot } from "@/components/chat/dodge";
import { readSaved } from "@/components/home/savedInvites";
import { Swap } from "@/components/Swap";
import { dur, ghostOut, reduceMotion, settleAncestors, useFlip } from "@/lib/motion";
import c from "@/components/chat/chat.module.css";
import { Countdown } from "./Countdown";
import { Envelope } from "./Envelope";
import { ReportButton } from "./ReportButton";
import { renderSummaryCard } from "./summaryCard";
import { ANSWER_MAX_DAYS } from "@/lib/validate";

type Defaults = {
  question: string;
  noLines: string[];
  foods: string[];
  activities: string[];
};
/** 一頁一個步驟，每頁都是一個聊天畫面 */
const ORDER = ["letter", "ask", "date", "food", "activity", "message", "review", "done"] as const;
type Step = (typeof ORDER)[number];
/** 這幾頁可以按左上角返回 */
const BACK_TO: Partial<Record<Step, Step>> = {
  food: "date",
  activity: "food",
  message: "activity",
  review: "message",
};
/** 選完後停一下，讓綠色泡泡先出現再換頁 */
const ADVANCE_MS = 450;

/** 把「🍜 拉麵」拆成表情符號和文字 */
function splitEmoji(option: string) {
  const match = option.match(/^(\p{Extended_Pictographic}️?)\s*(.*)$/u);
  return match ? { emoji: match[1], text: match[2] } : { emoji: "", text: option };
}

function futureOnly(dates: string[]) {
  const now = Date.now();
  return dates.filter((iso) => Date.parse(iso) > now);
}

/* 自己挑時間時，輸入框的日期與鐘點都以邀請時區為準，跟發起人、確認頁、後台看到的一樣 */

function todayIn(timeZone: string) {
  return zonedParts(new Date().toISOString(), timeZone).day;
}

/** 自己挑的日期最晚到一年後（與伺服器規則一致） */
function lastDayIn(timeZone: string) {
  return zonedParts(new Date(Date.now() + (ANSWER_MAX_DAYS - 1) * 86400_000).toISOString(), timeZone).day;
}

/** 選的日期時間是否已經過去 */
function isPast(day: string, time: string, timeZone: string) {
  return Date.parse(zonedToIso(day, time, timeZone)) <= Date.now();
}

function firstChar(name: string, fallback: string) {
  return [...name.trim()][0] ?? fallback;
}

/** 這台裝置回覆過的答案，回訪時直接顯示結果 */
const answeredKey = (id: string) => `date-invite:answered:${id}`;

/** 回覆內容加上改回覆用的編號與鑰匙（舊資料沒有這兩個欄位） */
type Stored = Answer & { rid?: number; key?: string };

function readAnswered(id: string): Stored | null {
  try {
    const raw = JSON.parse(localStorage.getItem(answeredKey(id)) ?? "null");
    return raw && typeof raw.date === "string" ? (raw as Stored) : null;
  } catch {
    return null;
  }
}

function writeAnswered(id: string, answer: Stored) {
  try {
    localStorage.setItem(answeredKey(id), JSON.stringify(answer));
    localStorage.removeItem(pendingKeyName(id));
  } catch {
    // 無痕模式寫不進去就算了
  }
}

/** 第一次送出前產生的改回覆鑰匙；沒收到回應而重送（就算重新整理過）也用同一把，後台不會多一筆 */
const pendingKeyName = (id: string) => `date-invite:pending-key:${id}`;

function pendingEditKey(id: string) {
  try {
    const kept = localStorage.getItem(pendingKeyName(id));
    if (kept && /^[A-Za-z0-9_-]{22,100}$/.test(kept)) return kept;
  } catch {
    // 讀不到就產生新的
  }
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  const key = btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");
  try {
    localStorage.setItem(pendingKeyName(id), key);
  } catch {
    // 無痕模式寫不進去：同一頁裡重送仍會拿到這把（存在呼叫端）
  }
  return key;
}

/** 換頁或對方回話時，標題列顯示「正在輸入…」的時間 */
const TYPING_MS = 800;

export function InviteFlow({ invite, defaults, preview = false }: { invite: PublicInvite; defaults: Defaults; preview?: boolean }) {
  const t = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const tf = useTranslations("form.chat");
  const { content, locale } = invite;
  // 對方裝置的鐘點跟邀請時區不同時，標出時間是哪個時區
  const zone = useForeignZone(locale, content.timeZone);

  const question = content.question || defaults.question;
  const noLines = content.noLines.length ? content.noLines : defaults.noLines;
  const foods = content.foods.length ? content.foods : defaults.foods;
  const activities = content.activities.length ? content.activities : defaults.activities;
  const them = firstChar(content.fromName, "♥");
  const me = firstChar(content.toName, tf("me"));

  const [step, setStep] = useState<Step>("letter");
  /** 換頁方向：1 從右滑入、-1 從左滑入、0 不動 */
  const [dir, setDir] = useState(0);
  /** 拆信遮罩：拆完先淡出（closing）再拿掉 */
  const [envelope, setEnvelope] = useState<"closed" | "open" | "closing">("closed");
  const [muted, setMuted] = useState(false);
  const [noCount, setNoCount] = useState(0);
  const [noPos, setNoPos] = useState<{ x: number; y: number } | null>(null);
  const [saidYes, setSaidYes] = useState(false);
  const [date, setDate] = useState("");
  const [freeDay, setFreeDay] = useState("");
  const [freeTime, setFreeTime] = useState("18:30");
  const [food, setFood] = useState("");
  const [activity, setActivity] = useState("");
  const [message, setMessage] = useState("");
  const [draft, setDraft] = useState("");
  const [answered, setAnswered] = useState<Step[]>([]);
  const [advancing, setAdvancing] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState<Stored | null>(null);
  const [revisit, setRevisit] = useState(false);
  const [typing, setTyping] = useState(true);
  const [swapped, setSwapped] = useState(false);
  /** 從確認頁點進來改某一項：返回與選完都回確認頁 */
  const [fromReview, setFromReview] = useState(false);
  /** 候選時段都不行，改成自己挑時間（只是畫面模式，不代表答案） */
  const [ownTime, setOwnTime] = useState(false);
  /** 送出過的自選時間；選了候選時段就清空。答案只看它跟候選時段，切換畫面不會改到答案 */
  const [ownIso, setOwnIso] = useState("");

  const chatRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const typingTimer = useRef<number | undefined>(undefined);
  const userNav = useRef(false);
  const openSent = useRef(false);
  const pendingKey = useRef<string | undefined>(undefined);
  /** 動畫相關的延遲回呼（灑花、遮罩收起）：離開頁面時一起清掉 */
  const laterTimers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    laterTimers.current.push(window.setTimeout(fn, ms));
  };

  // 離開頁面時停止音樂與計時器
  useEffect(
    () => () => {
      getAudio().stopMusic();
      window.clearTimeout(timer.current);
      window.clearTimeout(typingTimer.current);
      laterTimers.current.forEach((id) => window.clearTimeout(id));
      confetti.reset();
    },
    [],
  );

  // 第一頁的「正在輸入…」
  useEffect(() => {
    typingTimer.current = window.setTimeout(() => setTyping(false), TYPING_MS);
  }, []);

  // 回訪：這台裝置回覆過，直接顯示約定結果
  useEffect(() => {
    if (preview) return;
    const previous = readAnswered(invite.id);
    if (!previous) return;
    // localStorage 只在瀏覽器端讀得到
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(previous);
    setRevisit(true);
    window.clearTimeout(typingTimer.current);
    setTyping(false);
    setStep("done");
  }, [invite.id, preview]);

  function flashTyping(ms = TYPING_MS) {
    window.clearTimeout(typingTimer.current);
    setTyping(true);
    typingTimer.current = window.setTimeout(() => setTyping(false), ms);
  }

  /** 拆信時通知後台；發起人在自己的裝置上預覽不算 */
  function markOpened() {
    if (preview || openSent.current) return;
    openSent.current = true;
    if (readSaved().some((x) => x.id === invite.id)) return;
    const send = () =>
      fetch(`/api/invites/${invite.id}/open`, {
        method: "POST",
        keepalive: true,
      }).then((res) => res.ok);
    // 網路一時不通就三秒後再試一次
    send()
      .catch(() => false)
      .then((ok) => {
        if (!ok) window.setTimeout(() => void send().catch(() => {}), 3000);
      });
  }

  // 換頁：回到頂端，焦點放在對話區
  useEffect(() => {
    if (!userNav.current) return;
    const body = bodyRef.current;
    body?.scrollTo({ top: 0 });
    body?.focus({ preventScroll: true });
    // 在日期頁切換「候選／自己挑」時，剛按的按鈕會消失，焦點一樣放回對話區
  }, [step, ownTime]);

  // 對話變長時捲到最底下
  useEffect(() => {
    const body = bodyRef.current;
    if (body && userNav.current) body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion() ? "instant" : "smooth" });
  }, [noCount, saidYes, answered, error]);

  // 已經過了的候選時段不給選；全部過了就改成自己挑時間
  const openDates = futureOnly(content.dates);
  const pickFromList = openDates.length > 0 && !ownTime;
  const freeIso = freeDay && freeTime ? zonedToIso(freeDay, freeTime, content.timeZone) : "";
  const listDate = openDates.includes(date) ? date : "";
  // 送出過自選時間就用它；只是切換畫面、還沒送出時，保留原本選的候選時段
  const chosenDate = ownIso || listDate;

  function goTo(next: Step, forward = ORDER.indexOf(next) >= ORDER.indexOf(step)) {
    window.clearTimeout(timer.current);
    if (next === "review") setFromReview(false);
    userNav.current = true;
    setDir(forward ? 1 : -1);
    setAdvancing(false);
    setError(null);
    if (next === "message") setDraft(message);
    flashTyping(next === "done" ? 1400 : TYPING_MS);
    setStep(next);
  }

  function goNext() {
    // 從確認頁點進來改的，改完退回確認頁
    if (fromReview) goTo("review", false);
    else goTo(ORDER[ORDER.indexOf(step) + 1]);
  }

  function goNextSoon(ms = ADVANCE_MS) {
    setAdvancing(true);
    timer.current = window.setTimeout(() => {
      getAudio().play("pop");
      goNext();
    }, ms);
  }

  function answer(target: Step) {
    setAnswered((prev) => (prev.includes(target) ? prev : [...prev, target]));
    goNextSoon();
  }

  function editStep(target: Step) {
    getAudio().play("pop");
    // 點確認頁的某一列是「點進去」，跟往下一頁同方向
    goTo(target, true);
    setFromReview(true);
  }

  function toggleSound() {
    const next = !muted;
    setMuted(next);
    getAudio().setMuted(next);
  }

  // ---------- 問句頁：「不要」 ----------
  const noMode = content.noMode;
  const running = noCount >= noLines.length;
  const extraNo = Math.max(noCount - noLines.length, 0);
  const yesScale = Math.min(1 + noCount * 0.15, 1.6);
  // 越變越小：台詞用完後每按一次縮小三成，太小就消失
  const noScale = !running ? Math.max(1 - noCount * 0.08, 0.6) : noMode === "shrink" ? 0.6 * 0.7 ** extraNo : 0.85;
  const noGone = noMode === "shrink" && running && noScale < 0.2;
  const runAway = running && noMode === "run";
  // 「好」變大、「不要」逃跑或換位置時，兩顆按鈕從原位滑到新位置（連按也能接著滑）
  useFlip(chatRef, `.${c.yes}, .${c.no}`, `${step}|${noCount}|${noPos?.x}|${noPos?.y}|${swapped}|${saidYes}|${noGone}`);
  // 底部輸入區高度隨頁面改變時，上緣滑到新位置
  useFlip(chatRef, `.${c.foot}`, `${step}|${ownTime}`);

  /** 台詞用完後，「不要」跳到聊天畫面裡的隨機位置，避開標題列和「好」 */
  function dodge() {
    const box = chatRef.current;
    const no = noRef.current;
    const yes = yesRef.current;
    if (!box || !no || !yes) return;
    const area = box.getBoundingClientRect();
    settleAncestors(no, box);
    const bw = no.offsetWidth;
    const bh = no.offsetHeight;
    const yesRect = avoidBox(area, yes.getBoundingClientRect());
    setNoPos(pickSpot(area, bw, bh, yesRect, noPos));
  }

  function pressNo() {
    getAudio().play("boing");
    userNav.current = true;
    setNoCount((n) => n + 1);
    if (noCount < noLines.length) flashTyping(500);
    // 台詞用完的那一下就開始逃跑
    if (noMode === "run" && noCount + 1 >= noLines.length) requestAnimationFrame(dodge);
  }

  /** 台詞用完後的閃避：逃跑或跟「好」交換位置 */
  function evade() {
    setNoCount((n) => n + 1);
    if (noMode === "run") dodge();
    else setSwapped((v) => !v);
  }

  function onNoClick() {
    if (!running) pressNo();
    else if (noMode === "shrink") {
      getAudio().play("boing");
      // 這一下會縮到看不見：留一個殘影淡出，不是突然不見
      if (noScale * 0.7 < 0.2) ghostOut(noRef.current);
      setNoCount((n) => n + 1);
    } else evade();
  }

  function onNoPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!running || noMode === "shrink") return;
    // 觸控時在按下瞬間就躲開，不讓 click 發生
    event.preventDefault();
    getAudio().play("boing");
    evade();
  }

  function onNoPointerEnter(event: PointerEvent<HTMLButtonElement>) {
    if (running && noMode !== "shrink" && event.pointerType === "mouse") evade();
  }

  function sayYes() {
    getAudio().play("chime");
    ghostOut(noRef.current);
    userNav.current = true;
    setSaidYes(true);
    goNextSoon(1200);
  }

  // ---------- 送出 ----------
  async function submit() {
    const result: Answer = {
      date: chosenDate,
      food,
      activity,
      message: message.trim(),
      noCount,
    };
    if (preview) {
      finish(result);
      return;
    }
    setSending(true);
    setError(null);
    try {
      // 改回覆：有鑰匙就覆蓋原本那筆；鑰匙失效（例如舊資料）才新增一筆
      if (saved?.rid && saved.key) {
        const res = await fetch(`/api/invites/${invite.id}/responses/${saved.rid}`, {
          method: "PUT",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${saved.key}`,
          },
          body: JSON.stringify(result),
        });
        if (res.ok) {
          const body = (await res.json()) as { answer: Answer };
          finish({ ...body.answer, rid: saved.rid, key: saved.key });
          return;
        }
        if (res.status !== 404) {
          setError(t(`errors.${res.status === 429 ? "rateLimited" : res.status === 422 ? "invalid" : "server"}`));
          return;
        }
      }
      pendingKey.current ??= pendingEditKey(invite.id);
      const res = await fetch(`/api/invites/${invite.id}/responses`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${pendingKey.current}` },
        body: JSON.stringify(result),
      });
      if (res.ok) {
        const body = (await res.json()) as {
          answer: Answer;
          responseId: number;
          editKey: string;
        };
        finish({ ...body.answer, rid: body.responseId, key: body.editKey });
        return;
      }
      const code =
        res.status === 409 ? "full" : res.status === 429 ? "rateLimited" : res.status === 422 ? "invalid" : res.status === 404 ? "notFound" : "server";
      setError(t(`errors.${code}`));
    } catch {
      setError(t("errors.network"));
    } finally {
      setSending(false);
    }
  }

  function finish(result: Stored) {
    if (!preview) writeAnswered(invite.id, result);
    pendingKey.current = undefined;
    setSaved(result);
    setRevisit(false);
    goTo("done");
    getAudio().play("tada");
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      const heart = confetti.shapeFromText({
        text: "♥",
        scalar: 2,
        color: "#d93a4a",
      });
      const burst = (originX: number) =>
        confetti({
          particleCount: 60,
          spread: 70,
          startVelocity: 42,
          origin: { x: originX, y: 0.7 },
          shapes: [heart],
          scalar: 2,
          colors: ["#d93a4a", "#ff8fa0", "#07c160"],
        });
      // 第一波對齊「約好了」泡泡（延遲 300ms）出現，第二波接著從另一邊
      later(() => burst(0.2), 300);
      later(() => burst(0.8), 550);
    }
  }

  /** 回覆過以後想改：帶入上次的答案，直接到確認頁，想改哪項點哪項 */
  function changeAnswer() {
    if (!saved) return;
    if (openDates.includes(saved.date)) {
      setDate(saved.date);
      setFreeDay("");
      setOwnIso("");
      setOwnTime(false);
    } else {
      setOwnIso(saved.date);
      setOwnTime(openDates.length > 0);
      const local = zonedParts(saved.date, content.timeZone);
      setFreeDay(local.day);
      setFreeTime(local.time);
    }
    setFood(saved.food);
    setActivity(saved.activity);
    setMessage(saved.message);
    setNoCount(saved.noCount);
    setSaidYes(true);
    setAnswered([]);
    getAudio().play("pop");
    goTo("review", true);
  }

  function sendFreeDate(event: FormEvent) {
    event.preventDefault();
    if (!freeDay || !freeTime || advancing) return;
    const lastDay = lastDayIn(content.timeZone);
    if (isPast(freeDay, freeTime, content.timeZone) || freeDay > lastDay) {
      setError(tf(freeDay > lastDay ? "dateTooFar" : "datePast"));
      return;
    }
    setError(null);
    setOwnIso(freeIso);
    answer("date");
  }

  function sendMessage(event: FormEvent) {
    event.preventDefault();
    if (!draft.trim() || advancing) return;
    setMessage(draft.trim());
    answer("message");
  }

  // ---------- 每一頁的對話內容 ----------
  const qid = `invite-q-${step}`;
  let body: ReactNode = null;
  let foot: ReactNode = null;

  switch (step) {
    case "letter":
      body = (
        <>
          <Other avatar={them} id={qid}>
            <h1 className={c.ask}>{tx("letterHi", { to: content.toName })}</h1>
          </Other>
          <Other avatar={them} bare delay={300}>
            <button
              type="button"
              className={c.letter}
              onClick={() => {
                // 這一下就是使用者手勢：先解鎖音效，信封出現後自動拆開
                getAudio().unlock();
                setEnvelope("open");
              }}
            >
              <span className={c.letterTop}>
                <span className={c.letterIcon} aria-hidden="true">
                  💌
                </span>
                <span>
                  <span className={c.letterTitle}>{tx("letterCard", { to: content.toName })}</span>
                  <span className={c.letterTap}>{tx("letterTap")}</span>
                </span>
              </span>
              <span className={c.letterFoot}>{content.fromName}</span>
            </button>
          </Other>
        </>
      );
      break;

    case "ask":
      body = (
        <>
          {content.photos.map((src) => (
            <Other key={src} avatar={them} bare>
              {/* 照片來自 Vercel Blob，尺寸已在上傳前壓縮 */}
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={c.photo} src={src} alt="" loading="eager" />
            </Other>
          ))}
          <Other avatar={them} id={qid} delay={content.photos.length ? 200 : 0}>
            <h1 className={c.ask}>{question}</h1>
          </Other>
          {noLines.slice(0, noCount).map((line, i) => (
            <Fragment key={i}>
              <Me avatar={me}>{t("no")}</Me>
              <Other avatar={them} delay={250}>
                {line}
              </Other>
            </Fragment>
          ))}
          {saidYes && (
            <>
              <Me avatar={me}>{t("yes")}</Me>
              <Other avatar={them} delay={350}>
                {tx("yay")}
              </Other>
            </>
          )}
        </>
      );
      foot = (
        <div className={`${c.answerRow} ${swapped ? c.swapped : ""}`} style={{ "--yes-scale": yesScale, "--no-scale": noScale } as CSSProperties}>
          <button ref={yesRef} type="button" className={c.yes} disabled={saidYes} onClick={sayYes}>
            {t("yes")}
          </button>
          {!saidYes && !noGone && (
            <button
              ref={noRef}
              type="button"
              className={`${c.no} ${runAway && noPos ? c.noRunning : ""}`}
              style={runAway && noPos ? { left: noPos.x, top: noPos.y } : undefined}
              onClick={onNoClick}
              onPointerDown={onNoPointerDown}
              onPointerEnter={onNoPointerEnter}
            >
              {t("no")}
            </button>
          )}
        </div>
      );
      break;

    case "date":
      body = (
        <>
          <Other avatar={them} id={qid}>
            <h1 className={c.ask}>{t("dateTitle")}</h1>
          </Other>
          {zone && <p className={c.stamp}>{tx("zoneNote", { zone })}</p>}
          {/* key 不同：在候選時段與自己挑之間切換時，泡泡重新冒出來，看得出內容換了 */}
          {pickFromList ? (
            <Other key="list" avatar={them} wide delay={200}>
              <div className={c.options}>
                {openDates.map((iso) => {
                  const parts = formatDateParts(iso, locale, content.timeZone);
                  return (
                    <button
                      key={iso}
                      type="button"
                      className={c.option}
                      aria-pressed={date === iso}
                      disabled={advancing}
                      onClick={() => {
                        setDate(iso);
                        // 選了候選時段，就清掉之前自己挑的時間
                        setFreeDay("");
                        setOwnIso("");
                        answer("date");
                      }}
                    >
                      <span>
                        {parts.date}（{parts.weekday}）
                      </span>
                      <span className={c.optionSub}>{parts.time}</span>
                    </button>
                  );
                })}
              </div>
            </Other>
          ) : (
            <Other key="free" avatar={them} delay={200}>
              {tx("dateFree")}
            </Other>
          )}
          {answered.includes("date") && chosenDate && <Me avatar={me}>{formatDateTime(chosenDate, locale, content.timeZone)}</Me>}
        </>
      );
      if (pickFromList) {
        // 給的時段都不行時的出口
        foot = (
          <div key="other" className={c.quick}>
            <button type="button" className={c.qr} disabled={advancing} onClick={() => setOwnTime(true)}>
              {tx("otherTime")}
            </button>
          </div>
        );
      } else {
        foot = (
          <>
            {openDates.length > 0 && (
              <div key="list" className={c.quick}>
                <button type="button" className={c.qr} disabled={advancing} onClick={() => setOwnTime(false)}>
                  {tx("backToList")}
                </button>
              </div>
            )}
            <form className={c.inputBar} onSubmit={sendFreeDate} noValidate>
              <input
                className={c.textInput}
                type="date"
                min={todayIn(content.timeZone)}
                max={lastDayIn(content.timeZone)}
                value={freeDay}
                aria-label={tx("dateLabel")}
                onChange={(e) => setFreeDay(e.target.value)}
              />
              <input
                className={`${c.textInput} ${c.timeInput}`}
                type="time"
                step={900}
                value={freeTime}
                aria-label={tx("timeLabel")}
                onChange={(e) => setFreeTime(e.target.value)}
              />
              <button type="submit" className={c.send} disabled={!freeDay || !freeTime || advancing}>
                {tx("send")}
              </button>
            </form>
          </>
        );
      }
      break;

    case "food":
    case "activity": {
      const isFood = step === "food";
      const value = isFood ? food : activity;
      body = (
        <>
          <Other avatar={them} id={qid}>
            <h1 className={c.ask}>{isFood ? t("foodTitle") : t("activityTitle")}</h1>
          </Other>
          <OptionList
            avatar={them}
            options={isFood ? foods : activities}
            value={value}
            disabled={advancing}
            onPick={(v) => {
              if (isFood) setFood(v);
              else setActivity(v);
              answer(step);
            }}
          />
          {answered.includes(step) && value && <Me avatar={me}>{value}</Me>}
        </>
      );
      break;
    }

    case "message":
      body = (
        <>
          <Other avatar={them} id={qid}>
            <h1 className={c.ask}>{tx("messageAsk")}</h1>
          </Other>
          {answered.includes("message") && <Me avatar={me}>{message || tx("messageSkip")}</Me>}
        </>
      );
      foot = (
        <>
          <div className={c.quick}>
            <button
              type="button"
              className={c.qr}
              disabled={advancing}
              onClick={() => {
                setMessage("");
                setDraft("");
                answer("message");
              }}
            >
              {tx("messageSkip")}
            </button>
          </div>
          <form className={c.inputBar} onSubmit={sendMessage}>
            <input
              className={c.textInput}
              value={draft}
              maxLength={LIMITS.message}
              placeholder={tx("messageInput")}
              aria-label={tx("messageAsk")}
              enterKeyHint="send"
              autoComplete="off"
              disabled={advancing}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={(e) => {
                // 注音／拼音選字時按 Enter 不送出
                if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
              }}
            />
            <button type="submit" className={c.send} disabled={!draft.trim() || advancing}>
              {tx("send")}
            </button>
          </form>
        </>
      );
      break;

    case "review": {
      // 第四欄：值下面的小字（時區），另起一行，不跟時間擠在兩行截斷裡
      const rows: [Step, string, string, string?][] = [
        ["date", t("reviewDate"), chosenDate ? formatDateTime(chosenDate, locale, content.timeZone) : "", chosenDate && zone ? zone : undefined],
        ["food", t("reviewFood"), food],
        ["activity", t("reviewActivity"), activity],
        ["message", t("reviewMessage"), message || tx("messageSkip")],
      ];
      body = (
        <>
          <Other avatar={them} id={qid}>
            <h1 className={c.ask}>{tx("reviewAsk")}</h1>
          </Other>
          <Other avatar={them} wide delay={200}>
            <ul className={c.summary}>
              {rows.map(([target, label, value, sub]) => (
                <li key={target}>
                  <button type="button" disabled={sending} onClick={() => editStep(target)}>
                    <span className={c.sumLabel}>{label}</span>
                    <span>
                      <span className={c.sumValue}>{value}</span>
                      {sub && <span className={c.sumSub}>{sub}</span>}
                    </span>
                    <span aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </Other>
          <Other avatar={them} delay={400}>
            {tx("reviewHint")}
          </Other>
        </>
      );
      foot = (
        <div className={c.submitBar}>
          <button type="button" className={c.bigBtn} disabled={sending || !chosenDate || !food || !activity} onClick={submit}>
            <Swap active={sending} off={t("submit")} on={t("submitting")} />
          </button>
        </div>
      );
      break;
    }

    case "done":
      if (saved) {
        body = <Done invite={invite} answer={saved} them={them} me={me} qid={qid} revisit={revisit} />;
        foot = <CalendarLinks invite={invite} answer={saved} onChange={changeAnswer} />;
      }
      break;
  }

  // 回覆過後按「改時間」，選時間這頁可以回到原本的約定
  // 從確認頁進來的回確認頁；改回覆時的確認頁回完成頁
  const backTarget = fromReview ? "review" : step === "review" && saved ? "done" : BACK_TO[step];

  return (
    <main className={c.invitePage}>
      <section ref={chatRef} className={`${c.chat} ${c.full}`} aria-labelledby={qid}>
        <header className={c.bar}>
          <button
            type="button"
            className={backTarget ? c.barBack : `${c.barBack} ${c.barHidden}`}
            aria-label={tf("back")}
            disabled={sending}
            onClick={() => backTarget && goTo(backTarget, false)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <p className={c.barTitle} aria-live="off">
            {typing ? (
              <span key="typing" className={`${c.typing} ${c.barSwap}`}>
                {tx("typing")}
              </span>
            ) : (
              <span key="name" className={c.barSwap}>
                {content.fromName}
              </span>
            )}
          </p>
          <button type="button" className={c.barSound} aria-label={muted ? tx("soundOn") : tx("soundOff")} onClick={toggleSound}>
            <span key={String(muted)} aria-hidden="true">
              {muted ? "🔇" : "🔊"}
            </span>
          </button>
        </header>
        <div ref={bodyRef} key={step} className={c.body} data-dir={dir} data-quick={fromReview || dir === -1} tabIndex={-1} aria-live="polite">
          <Stamp locale={locale} />
          {preview && <p className={c.stamp}>{tx("previewNote")}</p>}
          {body}
          {error && (
            <Other avatar={them} tone="error">
              {error}
            </Other>
          )}
        </div>
        {/* 沒有底部按鈕的頁也留著空的 foot，換頁時它的上緣才有「從哪滑到哪」 */}
        <div className={c.foot}>{foot}</div>

        {envelope !== "closed" && (
          <div className={envelope === "closing" ? `${c.overlay} ${c.overlayOut}` : c.overlay}>
            <Envelope
              toName={content.toName}
              autoOpenMs={650}
              onOpen={() => {
                markOpened();
                const audio = getAudio();
                audio.play("paper");
                if (content.music) audio.startMusic();
              }}
              onOpened={() => {
                // 問句頁先在遮罩底下排好，遮罩再淡出：信紙像是攤開成聊天
                goTo("ask");
                setEnvelope("closing");
                later(() => setEnvelope("closed"), reduceMotion() ? 0 : dur(3));
              }}
            />
          </div>
        )}
      </section>

      {!preview && step !== "done" && (
        <footer className={c.report}>
          <ReportButton inviteId={invite.id} />
        </footer>
      )}
    </main>
  );
}

function useCalendar(invite: PublicInvite, answer: Answer) {
  const t = useTranslations("invite");
  const title = t("calendarTitle", { name: invite.content.fromName });
  const details = [answer.food, answer.activity, answer.message].filter(Boolean).join("\n");
  const icsUrl = useMemo(() => {
    const ics = buildIcs(title, details, answer.date, `${invite.id}-${answer.date}`);
    return `data:text/calendar;charset=utf-8,${encodeURIComponent(ics)}`;
  }, [title, details, answer.date, invite.id]);
  return { googleUrl: googleCalendarUrl(title, details, answer.date), icsUrl };
}

function CalendarLinks({ invite, answer, onChange }: { invite: PublicInvite; answer: Answer; onChange: () => void }) {
  const t = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const { googleUrl, icsUrl } = useCalendar(invite, answer);
  return (
    <div className={c.quick}>
      <a className={c.qr} href={googleUrl} target="_blank" rel="noreferrer">
        {t("addGoogle")}
      </a>
      <a className={c.qr} href={icsUrl} download="date.ics">
        {t("addIcs")}
      </a>
      {/* 常用的行事曆放前面，改回覆放最後 */}
      <button type="button" className={c.qr} onClick={onChange}>
        {tx("changeAnswer")}
      </button>
    </div>
  );
}

const CARD_FAILED = "failed";

function Done({ invite, answer, them, me, qid, revisit }: { invite: PublicInvite; answer: Answer; them: string; me: string; qid: string; revisit: boolean }) {
  const t = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const { content, locale } = invite;
  const [image, setImage] = useState("");
  const zone = useForeignZone(locale, content.timeZone);
  const raw = formatDateTime(answer.date, locale, content.timeZone);
  const when = zone ? tx("withZone", { when: raw, zone }) : raw;

  useEffect(() => {
    let cancelled = false;
    renderSummaryCard({
      title: t("cardTitle"),
      rows: [
        { label: t("reviewDate"), value: when },
        { label: t("reviewFood"), value: answer.food },
        { label: t("reviewActivity"), value: answer.activity },
        { label: t("reviewMessage"), value: answer.message },
      ],
      footer: t("cardFooter", { to: content.toName, from: content.fromName }),
    })
      .then((url) => {
        if (!cancelled) setImage(url);
      })
      .catch(() => {
        // 畫不出圖時改用文字列出約定
        if (!cancelled) setImage(CARD_FAILED);
      });
    return () => {
      cancelled = true;
    };
  }, [t, when, answer, content.toName, content.fromName]);

  return (
    <>
      {revisit ? <Other avatar={them}>{tx("welcomeBack", { to: content.toName })}</Other> : <Me avatar={me}>{t("submit")}</Me>}
      <Other avatar={them} id={qid} delay={300}>
        <h1 className={c.ask}>{t("doneTitle")}</h1>
      </Other>
      <Other avatar={them} wide delay={500}>
        <div className={c.cardBody}>
          <Countdown iso={answer.date} />
        </div>
      </Other>
      {image === CARD_FAILED ? (
        <Other avatar={them} delay={700}>
          <span style={{ whiteSpace: "pre-line" }}>{[when, answer.food, answer.activity, answer.message].filter(Boolean).join("\n")}</span>
        </Other>
      ) : (
        <Other avatar={them} bare delay={700}>
          {image ? (
            <div className={c.cardWrap}>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={c.cardImage} src={image} alt={`${t("cardTitle")}：${when}，${answer.food}，${answer.activity}`} />
              <button type="button" className="btn btn-small" onClick={() => saveCard(image)}>
                {tx("saveCard")}
              </button>
            </div>
          ) : (
            <div className={c.cardSkeleton} />
          )}
        </Other>
      )}
    </>
  );
}

/** 存確認單：手機能分享圖片就叫出分享（可存到相簿），不行就直接下載 */
async function saveCard(dataUrl: string) {
  try {
    const blob = await (await fetch(dataUrl)).blob();
    const file = new File([blob], "date.png", { type: "image/png" });
    if (navigator.canShare?.({ files: [file] })) {
      await navigator.share({ files: [file] });
      return;
    }
  } catch (error) {
    // 使用者自己關掉分享面板就不再下載
    if (error instanceof DOMException && error.name === "AbortError") return;
  }
  const link = document.createElement("a");
  link.href = dataUrl;
  link.download = "date.png";
  link.click();
}

function OptionList({
  avatar,
  options,
  value,
  disabled,
  onPick,
}: {
  avatar: string;
  options: string[];
  value: string;
  disabled: boolean;
  onPick: (v: string) => void;
}) {
  return (
    <Other avatar={avatar} wide delay={200}>
      <div className={c.options}>
        {options.map((option) => {
          const { emoji, text } = splitEmoji(option);
          return (
            <button key={option} type="button" className={c.option} aria-pressed={value === option} disabled={disabled} onClick={() => onPick(option)}>
              {emoji && (
                <span className={c.optionEmoji} aria-hidden="true">
                  {emoji}
                </span>
              )}
              <span>{text}</span>
            </button>
          );
        })}
      </div>
    </Other>
  );
}
