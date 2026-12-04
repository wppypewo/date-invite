"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type FormEvent, type PointerEvent, type ReactNode } from "react";
import { useTranslations } from "next-intl";
import confetti from "canvas-confetti";
import { getAudio } from "@/lib/audio";
import { buildIcs, formatDateParts, formatDateTime, googleCalendarUrl, zonedParts, zonedToIso } from "@/lib/datetime";
import { useForeignZone } from "@/lib/useForeignZone";
import { LIMITS, type Answer, type PublicInvite } from "@/lib/types";
import { BackIcon, Shots, SoundIcon, Sparkles } from "@/components/booth/Booth";
import { avoidRect, innerBox, pickSpot, useKeepInside, yesRectAfterDodge } from "@/components/booth/dodge";
import b from "@/components/booth/booth.module.css";
import { Words } from "@/components/booth/Words";
import { readSaved } from "@/components/home/savedInvites";
import { Swap } from "@/components/Swap";
import { burst } from "@/lib/fx";
import { ghostOut, reduceMotion, settleAncestors, useFlip } from "@/lib/motion";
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
/** 一頁一個步驟，每頁都是一個拍貼機畫面 */
const ORDER = ["letter", "ask", "date", "food", "activity", "message", "review", "done"] as const;
type Step = (typeof ORDER)[number];
/** 頂端底片格算的題目（拆信和完成不算） */
const SHOTS: Step[] = ["ask", "date", "food", "activity", "message", "review"];
/** 每一頁的場地色，換頁時整台機台換顏色 */
const FIELD: Record<Step, "pink" | "blue" | "lemon"> = {
  letter: "pink",
  ask: "pink",
  date: "blue",
  food: "lemon",
  activity: "pink",
  message: "blue",
  review: "lemon",
  done: "pink",
};
/** 這幾頁可以按左上角返回 */
const BACK_TO: Partial<Record<Step, Step>> = {
  food: "date",
  activity: "food",
  message: "activity",
  review: "message",
};
/** 選完後停一下，讓 OK 章先蓋上再換頁 */
const ADVANCE_MS = 450;
/** 說好之後：3‧2‧1（每格 240ms）＋喀嚓閃光，閃完再換頁 */
const SHUTTER_MS = 1200;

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

/** 灑花的顏色跟場地一樣：粉、藍、黃、白 */
const CONFETTI = ["#ff3ea5", "#2e6bff", "#f4ff3a", "#ffffff"];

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

  const [step, setStep] = useState<Step>("letter");
  /** 換頁方向：1 從右滑入、-1 從左滑入、0 不動 */
  const [dir, setDir] = useState(0);
  const [muted, setMuted] = useState(false);
  const [noCount, setNoCount] = useState(0);
  const [noPos, setNoPos] = useState<{ x: number; y: number } | null>(null);
  const [saidYes, setSaidYes] = useState(false);
  /** 說好之後的 3‧2‧1 喀嚓 */
  const [shutter, setShutter] = useState(false);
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
  /** 完成頁畫好的貼紙條；記下是哪一份回覆畫的，改回覆後舊圖不會先跑出來 */
  const [card, setCard] = useState<{ answer: Answer | null; url: string }>({ answer: null, url: "" });
  const cardUrl = saved && card.answer === saved ? card.url : "";
  const [revisit, setRevisit] = useState(false);
  const [swapped, setSwapped] = useState(false);
  /** 從確認頁點進來改某一項：返回與選完都回確認頁 */
  const [fromReview, setFromReview] = useState(false);
  /** 候選時段都不行，改成自己挑時間（只是畫面模式，不代表答案） */
  const [ownTime, setOwnTime] = useState(false);
  /** 送出過的自選時間；選了候選時段就清空。答案只看它跟候選時段，切換畫面不會改到答案 */
  const [ownIso, setOwnIso] = useState("");

  const boothRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const timer = useRef<number | undefined>(undefined);
  const userNav = useRef(false);
  /** 從確認頁點進去改的那一列，回來時把焦點放回去 */
  const editedRow = useRef<Step | null>(null);
  const openSent = useRef(false);
  const pendingKey = useRef<string | undefined>(undefined);
  /** 動畫相關的延遲回呼（灑花、喀嚓）：離開頁面時一起清掉 */
  const laterTimers = useRef<number[]>([]);
  const later = (fn: () => void, ms: number) => {
    laterTimers.current.push(window.setTimeout(fn, ms));
  };

  // 離開頁面時停止音樂與計時器
  useEffect(
    () => () => {
      getAudio().stopMusic();
      window.clearTimeout(timer.current);
      laterTimers.current.forEach((id) => window.clearTimeout(id));
      confetti.reset();
    },
    [],
  );

  // 回訪：這台裝置回覆過，直接顯示約定結果
  useEffect(() => {
    if (preview) return;
    const previous = readAnswered(invite.id);
    if (!previous) return;
    // localStorage 只在瀏覽器端讀得到
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setSaved(previous);
    setRevisit(true);
    setStep("done");
  }, [invite.id, preview]);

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

  // 換頁：回到頂端，焦點放在畫面中間
  useEffect(() => {
    if (!userNav.current) return;
    const stage = stageRef.current;
    stage?.scrollTo({ top: 0 });
    // 焦點放在這一頁的題目上，讀屏會唸出題目；從修改回到確認頁時，放回剛剛點的那一列
    const row = step === "review" && editedRow.current ? stage?.querySelector<HTMLElement>(`[data-row="${editedRow.current}"]`) : null;
    editedRow.current = null;
    (row ?? stage?.querySelector<HTMLElement>(`#invite-q-${step}`) ?? stage)?.focus({ preventScroll: true });
    // 在日期頁切換「候選／自己挑」時，剛按的按鈕會消失，焦點一樣放回畫面
  }, [step, ownTime]);

  // 跳出台詞貼紙或錯誤時捲到看得到的地方
  useEffect(() => {
    const stage = stageRef.current;
    if (stage && userNav.current) stage.scrollTo({ top: stage.scrollHeight, behavior: reduceMotion() ? "instant" : "smooth" });
  }, [noCount, saidYes, error]);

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
    editedRow.current = target;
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
  useFlip(boothRef, `.${b.yes}, .${b.no}`, `${step}|${noCount}|${noPos?.x}|${noPos?.y}|${swapped}|${saidYes}|${noGone}`);
  // 底部按鈕區高度隨頁面改變時，上緣滑到新位置
  useFlip(boothRef, `.${b.foot}`, `${step}|${ownTime}`);

  /** 台詞用完後，「不要」跳到機台裡的隨機位置，避開上方 hud 和「好」 */
  function dodge() {
    const box = boothRef.current;
    const no = noRef.current;
    const yes = yesRef.current;
    if (!box || !no || !yes) return;
    settleAncestors(no, box);
    const area = innerBox(box);
    const say = box.querySelector(`.${b.say}`);
    const avoid = [yesRectAfterDodge(yes, no)];
    if (say) avoid.push(avoidRect(area, say.getBoundingClientRect(), 8));
    // 也不要蓋住題目和照片
    for (const el of box.querySelectorAll(`.${b.title}, .${b.photos}`)) avoid.push(avoidRect(area, el.getBoundingClientRect(), 4));
    setNoPos(pickSpot(area, no.offsetWidth, no.offsetHeight, avoid, noPos));
  }
  useKeepInside(boothRef, noRef, runAway && noPos !== null, setNoPos);

  function pressNo() {
    getAudio().play("boing");
    userNav.current = true;
    setNoCount((n) => n + 1);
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
    burst(yesRef.current, 12);
    userNav.current = true;
    setSaidYes(true);
    if (reduceMotion()) {
      goNextSoon(1200);
      return;
    }
    // 3‧2‧1、閃光、喀嚓，跟改版前一樣 1.2 秒後換頁；音效只有原本那一聲
    setShutter(true);
    later(() => setShutter(false), SHUTTER_MS - 40);
    goNextSoon(SHUTTER_MS);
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
    if (!reduceMotion()) {
      const heart = confetti.shapeFromText({ text: "♥", scalar: 2, color: "#ff3ea5" });
      const pop = (originX: number) =>
        confetti({
          particleCount: 60,
          spread: 70,
          startVelocity: 42,
          origin: { x: originX, y: 0.7 },
          shapes: [heart, "circle", "square"],
          scalar: 1.6,
          colors: CONFETTI,
        });
      // 第一波對齊貼紙條開始印出來，第二波接著從另一邊
      later(() => pop(0.2), 300);
      later(() => pop(0.8), 550);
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

  // ---------- 每一頁的畫面 ----------
  const qid = `invite-q-${step}`;
  let body: ReactNode = null;
  let foot: ReactNode = null;

  switch (step) {
    case "letter":
      body = (
        <>
          <h1 id={qid} className={b.title} tabIndex={-1}>
            <Words text={tx("letterHi", { to: content.toName })} lang={locale} />
          </h1>
          <Envelope
            toName={content.toName}
            onOpen={() => {
              // 點信封這一下就是使用者手勢：先解鎖音效
              const audio = getAudio();
              audio.unlock();
              markOpened();
              audio.play("paper");
              if (content.music) audio.startMusic();
            }}
            onOpened={() => goTo("ask")}
          />
        </>
      );
      break;

    case "ask": {
      // 台詞用完後停在最後一句；說好就換成開心的那張
      const line = noCount > 0 ? noLines[Math.min(noCount, noLines.length) - 1] : "";
      body = (
        <>
          {content.photos.length > 0 && (
            <ul className={b.photos}>
              {content.photos.map((src, i) => (
                <li key={src} className={b.photo} style={{ "--i": i, "--r": `${[-4, 3, -2][i] ?? 0}deg` } as CSSProperties}>
                  {/* 照片來自 Vercel Blob，尺寸已在上傳前壓縮 */}
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={src} alt="" loading="eager" />
                </li>
              ))}
            </ul>
          )}
          <h1 id={qid} className={b.title} tabIndex={-1}>
            <Words text={question} lang={locale} />
          </h1>
          {saidYes ? (
            <p key="yay" className={`${b.say} ${b.yay}`} style={{ "--r": "2deg" } as CSSProperties}>
              <Words text={tx("yay")} lang={locale} />
            </p>
          ) : (
            line && (
              <p key={noCount} className={b.say} style={{ "--r": noCount % 2 ? "2deg" : "-2deg" } as CSSProperties}>
                <Words text={line} lang={locale} />
              </p>
            )
          )}
        </>
      );
      foot = (
        <div className={`${b.answerRow} ${swapped ? b.swapped : ""}`} style={{ "--yes-scale": yesScale, "--no-scale": noScale } as CSSProperties}>
          <button ref={yesRef} type="button" className={b.yes} disabled={saidYes} onClick={sayYes}>
            {t("yes")}
          </button>
          {!saidYes && !noGone && (
            <button
              ref={noRef}
              type="button"
              className={`${b.no} ${runAway && noPos ? b.noRunning : ""}`}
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
    }

    case "date":
      body = (
        <>
          <h1 id={qid} className={b.title} tabIndex={-1}>
            <Words text={t("dateTitle")} lang={locale} />
          </h1>
          {zone && <p className={b.note}>{tx("zoneNote", { zone })}</p>}
          {/* key 不同：在候選時段與自己挑之間切換時，內容重新彈出來，看得出換了 */}
          {pickFromList ? (
            <div key="list" className={`${b.options} ${b.list}`}>
              {openDates.map((iso, i) => {
                const parts = formatDateParts(iso, locale, content.timeZone);
                return (
                  <button
                    key={iso}
                    type="button"
                    className={b.option}
                    style={{ "--i": i } as CSSProperties}
                    aria-pressed={date === iso}
                    disabled={advancing}
                    onClick={(e) => {
                      burst(e.currentTarget);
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
                    <span className={b.optionSub}>{parts.time}</span>
                  </button>
                );
              })}
            </div>
          ) : (
            <p key="free" className={b.hint}>
              {tx("dateFree")}
            </p>
          )}
        </>
      );
      if (pickFromList) {
        // 給的時段都不行時的出口
        foot = (
          <div key="other" className={b.row}>
            <button type="button" className={b.pill} onClick={() => !advancing && setOwnTime(true)}>
              {tx("otherTime")}
            </button>
          </div>
        );
      } else {
        foot = (
          <>
            {openDates.length > 0 && (
              <div key="list" className={b.row}>
                <button type="button" className={b.pill} disabled={advancing} onClick={() => setOwnTime(false)}>
                  {tx("backToList")}
                </button>
              </div>
            )}
            <form className={`${b.inputBar} ${b.dateBar}`} onSubmit={sendFreeDate} noValidate>
              <input
                className={b.textInput}
                type="date"
                min={todayIn(content.timeZone)}
                max={lastDayIn(content.timeZone)}
                value={freeDay}
                aria-label={tx("dateLabel")}
                onChange={(e) => setFreeDay(e.target.value)}
              />
              <input
                className={`${b.textInput} ${b.timeInput}`}
                type="time"
                step={900}
                value={freeTime}
                aria-label={tx("timeLabel")}
                onChange={(e) => setFreeTime(e.target.value)}
              />
              <button type="submit" className={b.send} disabled={!freeDay || !freeTime || advancing}>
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
          <h1 id={qid} className={b.title} tabIndex={-1}>
            <Words text={isFood ? t("foodTitle") : t("activityTitle")} lang={locale} />
          </h1>
          <OptionGrid
            options={isFood ? foods : activities}
            value={value}
            disabled={advancing}
            onPick={(v) => {
              if (isFood) setFood(v);
              else setActivity(v);
              answer(step);
            }}
          />
        </>
      );
      break;
    }

    case "message":
      body = (
        <>
          <h1 id={qid} className={b.title} tabIndex={-1}>
            <Words text={tx("messageAsk")} lang={locale} />
          </h1>
          <p className={b.hint}>{tx("messageHint")}</p>
          {answered.includes("message") && message && (
            <p className={`${b.say} ${b.yay}`} style={{ "--r": "-2deg" } as CSSProperties}>
              {message}
            </p>
          )}
        </>
      );
      foot = (
        <>
          <form className={b.inputBar} onSubmit={sendMessage}>
            <input
              className={b.textInput}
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
            <button type="submit" className={b.send} disabled={!draft.trim() || advancing}>
              {tx("send")}
            </button>
          </form>
          <div className={b.row}>
            <button
              type="button"
              className={b.pill}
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
        </>
      );
      break;

    case "review": {
      // 第四欄：值下面的小字（時區），另起一行，不跟時間擠在兩行截斷裡
      const rows: [Step, string, string, string?][] = [
        ["date", t("reviewDate"), chosenDate ? formatDateTime(chosenDate, locale, content.timeZone) : "", chosenDate && zone ? zone : undefined],
        ["food", t("reviewFood"), food],
        ["activity", t("reviewActivity"), activity],
        ["message", t("reviewMessage"), message || tx("messageNone")],
      ];
      body = (
        <>
          <h1 id={qid} className={b.title} tabIndex={-1}>
            <Words text={tx("reviewAsk")} lang={locale} />
          </h1>
          <div className={b.card}>
            <ul className={b.summary}>
              {rows.map(([target, label, value, sub]) => (
                <li key={target}>
                  <button type="button" data-row={target} disabled={sending} onClick={() => editStep(target)}>
                    <span className={b.sumLabel}>{label}</span>
                    <span>
                      <span className={b.sumValue}>{value}</span>
                      {sub && <span className={b.sumSub}>{sub}</span>}
                    </span>
                    <BackIcon />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <p className={b.note}>{tx("reviewHint")}</p>
        </>
      );
      foot = (
        <button type="button" className={b.big} disabled={sending || !chosenDate || !food || !activity} onClick={submit}>
          <Swap active={sending} off={t("submit")} on={t("submitting")} />
        </button>
      );
      break;
    }

    case "done":
      if (saved) {
        body = <Done invite={invite} answer={saved} qid={qid} revisit={revisit} image={cardUrl} onImage={setCard} />;
        foot = <DoneButtons invite={invite} answer={saved} image={cardUrl} onChange={changeAnswer} />;
      }
      break;
  }

  // 回覆過後按「改時間」，選時間這頁可以回到原本的約定
  // 從確認頁進來的回確認頁；改回覆時的確認頁回完成頁
  const backTarget = fromReview ? "review" : step === "review" && saved ? "done" : BACK_TO[step];
  const shot = SHOTS.indexOf(step);
  const current = step === "done" ? SHOTS.length : Math.max(shot, 0);
  const left = step === "letter" ? SHOTS.length : SHOTS.length - current;

  return (
    <main className={b.invitePage}>
      <section ref={boothRef} className={`${b.booth} ${b.full}`} data-field={FIELD[step]} aria-labelledby={qid}>
        <Sparkles />
        <header className={b.hud}>
          <button
            type="button"
            className={backTarget ? b.hudBtn : `${b.hudBtn} ${b.hudHidden}`}
            aria-label={tf("back")}
            disabled={sending}
            onClick={() => backTarget && goTo(backTarget, false)}
          >
            <BackIcon />
          </button>
          <div className={b.hudMid}>
            <p className={b.hudLabel}>{tx("boothOf", { name: content.fromName })}</p>
            <Shots total={SHOTS.length} current={step === "letter" ? -1 : current} label={tx("shotsLeft", { count: left })} />
          </div>
          <button type="button" className={b.hudBtn} aria-label={muted ? tx("soundOn") : tx("soundOff")} onClick={toggleSound}>
            <SoundIcon muted={muted} />
          </button>
        </header>
        <div ref={stageRef} key={step} className={b.stage} data-dir={dir} data-quick={fromReview || dir === -1} tabIndex={-1}>
          {preview && <p className={b.note}>{tx("previewNote")}</p>}
          {body}
          {error && (
            <p className={b.error} role="alert">
              {error}
            </p>
          )}
        </div>
        {/* 台詞貼紙每換一句就重建，讀屏靠這個一直都在的區域唸出來 */}
        <p className="sr-only" aria-live="polite">
          {step === "ask" ? (saidYes ? tx("yay") : noCount > 0 ? noLines[Math.min(noCount, noLines.length) - 1] : "") : ""}
        </p>
        {/* 沒有底部按鈕的頁也留著空的 foot，換頁時它的上緣才有「從哪滑到哪」 */}
        <div className={b.foot}>{foot}</div>

        {shutter && (
          <div className={b.shutter} aria-hidden="true">
            {[3, 2, 1].map((n, i) => (
              <span key={n} className={b.count} style={{ "--i": i } as CSSProperties}>
                {n}
              </span>
            ))}
            <span className={b.flash} />
            <span className={b.snap}>{tx("snap")}</span>
          </div>
        )}
      </section>

      {!preview && step !== "done" && (
        <footer className={b.report}>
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

/**
 * 完成頁底部：兩欄等寬。第一列「存下貼紙」＋「修改回覆」，第二列兩種行事曆。
 * 貼紙條還在畫的時候，存圖按鈕先占著位置（停用），畫好時不會把其他按鈕擠動。
 */
function DoneButtons({ invite, answer, image, onChange }: { invite: PublicInvite; answer: Answer; image: string; onChange: () => void }) {
  const t = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const { googleUrl, icsUrl } = useCalendar(invite, answer);
  return (
    <div className={b.doneFoot}>
      {image !== CARD_FAILED && (
        <button type="button" className={b.go} disabled={!image} onClick={() => saveCard(image)}>
          <span>
            <Words text={tx("saveCard")} lang={invite.locale} />
          </span>
        </button>
      )}
      <button type="button" className={b.pill} onClick={onChange}>
        <span>
          <Words text={tx("changeAnswer")} lang={invite.locale} />
        </span>
      </button>
      {/* 按鈕窄時會換行：用 Words 讓「日曆」這種詞不被拆開 */}
      <a className={b.pill} href={googleUrl} target="_blank" rel="noreferrer">
        <span>
          <Words text={t("addGoogle")} lang={invite.locale} />
        </span>
      </a>
      <a className={b.pill} href={icsUrl} download="date.ics">
        <span>
          <Words text={t("addIcs")} lang={invite.locale} />
        </span>
      </a>
    </div>
  );
}

const CARD_FAILED = "failed";

type DoneProps = {
  invite: PublicInvite;
  answer: Answer;
  qid: string;
  revisit: boolean;
  image: string;
  /** 直接接 setState：參照固定，畫圖的 effect 才不會每次 render 都重跑 */
  onImage: (card: { answer: Answer; url: string }) => void;
};

function Done({ invite, answer, qid, revisit, image, onImage }: DoneProps) {
  const t = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const { content, locale } = invite;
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
      photos: content.photos,
    })
      .then((url) => {
        if (!cancelled) onImage({ answer, url });
      })
      .catch(() => {
        // 畫不出圖時改用文字列出約定
        if (!cancelled) onImage({ answer, url: CARD_FAILED });
      });
    return () => {
      cancelled = true;
    };
  }, [t, when, answer, content.toName, content.fromName, content.photos, onImage]);

  return (
    <>
      {revisit && <p className={b.hint}>{tx("welcomeBack", { to: content.toName })}</p>}
      <h1 id={qid} className={b.title} tabIndex={-1}>
        <Words text={t("doneTitle")} lang={locale} />
      </h1>
      {image === CARD_FAILED ? (
        <div className={b.card}>
          <span style={{ whiteSpace: "pre-line", fontWeight: 800 }}>{[when, answer.food, answer.activity, answer.message].filter(Boolean).join("\n")}</span>
        </div>
      ) : (
        // 出紙口：貼紙條從上面這條縫裡印出來
        <div className={b.printer}>
          <div className={b.slot} aria-hidden="true" />
          <div className={b.stripWrap}>
            {image ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img className={b.strip} src={image} alt={[`${t("cardTitle")}：${when}`, answer.food, answer.activity, answer.message].filter(Boolean).join("，")} />
            ) : (
              <div className={b.stripSkeleton} />
            )}
          </div>
        </div>
      )}
      <Countdown iso={answer.date} />
    </>
  );
}

/** 存貼紙條：手機能分享圖片就叫出分享（可存到相簿），不行就直接下載 */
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

/** 吃什麼、做什麼的大選項：兩欄方塊，按下噴星星、蓋 OK 章 */
function OptionGrid({ options, value, disabled, onPick }: { options: string[]; value: string; disabled: boolean; onPick: (v: string) => void }) {
  return (
    <div className={b.options}>
      {options.map((option, i) => {
        const { emoji, text } = splitEmoji(option);
        return (
          <button
            key={option}
            type="button"
            className={b.option}
            style={{ "--i": i } as CSSProperties}
            aria-pressed={value === option}
            disabled={disabled}
            onClick={(e) => {
              burst(e.currentTarget);
              onPick(option);
            }}
          >
            {emoji && (
              <span className={b.optionEmoji} aria-hidden="true">
                {emoji}
              </span>
            )}
            <span>{text}</span>
          </button>
        );
      })}
    </div>
  );
}
