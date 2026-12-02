"use client";

import { Fragment, useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getAudio } from "@/lib/audio";
import { Me, Other, Stamp } from "@/components/chat/Bubbles";
import { avoidBox, pickSpot } from "@/components/chat/dodge";
import { ghostOut, reduceMotion, settleAncestors, useFlip } from "@/lib/motion";
import c from "@/components/chat/chat.module.css";
import s from "./home.module.css";

/** 首頁右側的示範：縮小版的邀請聊天框，可以實際按「不要」看它逃跑 */
export function HeroDemo({ question, noLines }: { question: string; noLines: string[] }) {
  const t = useTranslations("home");
  const ti = useTranslations("invite");
  const [round, setRound] = useState(0);
  const [said, setSaid] = useState(false);

  return (
    <div className={s.demo}>
      <p key={String(said)} className={s.demoHint}>
        {said ? ti("doneTitle") : t("demoHint")}
      </p>
      <DemoChat
        key={round}
        question={question}
        noLines={noLines.slice(0, 4)}
        onYes={() => {
          setSaid(true);
          window.setTimeout(() => {
            setSaid(false);
            setRound((r) => r + 1);
          }, 2200);
        }}
      />
    </div>
  );
}

function DemoChat({ question, noLines, onYes }: { question: string; noLines: string[]; onYes: () => void }) {
  const t = useTranslations("home");
  const ti = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const locale = useLocale();
  const from = t("demoFrom");
  const them = [...from][0] ?? "♥";
  const me = [...t("demoTo")][0] ?? "♥";

  const [noCount, setNoCount] = useState(0);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [saidYes, setSaidYes] = useState(false);
  const [typing, setTyping] = useState(false);
  const boxRef = useRef<HTMLElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);
  const typingTimer = useRef<number | undefined>(undefined);

  const running = noCount >= noLines.length;
  const yesScale = Math.min(1 + noCount * 0.15, 1.6);
  const noScale = running ? 0.85 : Math.max(1 - noCount * 0.08, 0.6);

  useEffect(() => () => window.clearTimeout(typingTimer.current), []);
  // 「好」變大、「不要」逃跑時從原位滑過去
  useFlip(boxRef, `.${c.yes}, .${c.no}`, `${noCount}|${pos?.x}|${pos?.y}|${saidYes}`);

  // 對話變長時只捲動示範框本身，不動整頁
  useEffect(() => {
    const body = bodyRef.current;
    if (body && (noCount || saidYes)) body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion() ? "instant" : "smooth" });
  }, [noCount, saidYes]);

  function flashTyping() {
    window.clearTimeout(typingTimer.current);
    setTyping(true);
    typingTimer.current = window.setTimeout(() => setTyping(false), 500);
  }

  function dodge() {
    const box = boxRef.current;
    const no = noRef.current;
    const yes = yesRef.current;
    if (!box || !no || !yes) return;
    // 外層還在進場時，座標原點會暫時變成外層，先讓它跑完
    settleAncestors(no, box);
    const area = box.getBoundingClientRect();
    setPos(pickSpot(area, no.offsetWidth, no.offsetHeight, avoidBox(area, yes.getBoundingClientRect()), pos, 60));
  }

  function pressNo() {
    getAudio().play("boing");
    setNoCount((n) => n + 1);
    flashTyping();
    if (noCount + 1 >= noLines.length) requestAnimationFrame(dodge);
  }

  function onNoPointerDown(event: PointerEvent<HTMLButtonElement>) {
    if (!running) return;
    // 觸控時在按下瞬間就跑掉，不讓 click 發生
    event.preventDefault();
    getAudio().play("boing");
    dodge();
  }

  function onNoPointerEnter(event: PointerEvent<HTMLButtonElement>) {
    if (running && event.pointerType === "mouse") dodge();
  }

  return (
    <section ref={boxRef} className={`${c.chat} ${c.mini}`} aria-label={t("demoHint")}>
      <header className={c.bar}>
        <span aria-hidden="true" />
        <p className={c.barTitle} aria-live="off">
          {typing ? (
            <span key="typing" className={`${c.typing} ${c.barSwap}`}>
              {tx("typing")}
            </span>
          ) : (
            <span key="name" className={c.barSwap}>
              {from}
            </span>
          )}
        </p>
        <span aria-hidden="true" />
      </header>
      <div ref={bodyRef} className={c.body}>
        <Stamp locale={locale} />
        <Other avatar={them}>
          <p className={c.ask}>{question}</p>
        </Other>
        {noLines.slice(0, noCount).map((line, i) => (
          <Fragment key={i}>
            <Me avatar={me}>{ti("no")}</Me>
            <Other avatar={them} delay={250}>
              {line}
            </Other>
          </Fragment>
        ))}
        {saidYes && (
          <>
            <Me avatar={me}>{ti("yes")}</Me>
            <Other avatar={them} delay={350}>
              {tx("yay")}
            </Other>
          </>
        )}
      </div>
      <div className={c.foot}>
        <div className={c.answerRow} style={{ "--yes-scale": yesScale, "--no-scale": noScale } as CSSProperties}>
          <button
            ref={yesRef}
            type="button"
            className={c.yes}
            disabled={saidYes}
            onClick={() => {
              getAudio().play("tada");
              ghostOut(noRef.current);
              setSaidYes(true);
              onYes();
            }}
          >
            {ti("yes")}
          </button>
          {!saidYes && (
            <button
              ref={noRef}
              type="button"
              className={`${c.no} ${running && pos ? c.noRunning : ""}`}
              style={running && pos ? { left: pos.x, top: pos.y } : undefined}
              onClick={running ? dodge : pressNo}
              onPointerDown={onNoPointerDown}
              onPointerEnter={onNoPointerEnter}
            >
              {ti("no")}
            </button>
          )}
        </div>
      </div>
    </section>
  );
}
