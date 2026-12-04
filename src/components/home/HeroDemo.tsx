"use client";

import { useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { useLocale, useTranslations } from "next-intl";
import { getAudio } from "@/lib/audio";
import { Shots, Sparkles } from "@/components/booth/Booth";
import { avoidRect, innerBox, pickSpot, useKeepInside, yesRectAfterDodge } from "@/components/booth/dodge";
import b from "@/components/booth/booth.module.css";
import { Words } from "@/components/booth/Words";
import { burst } from "@/lib/fx";
import { ghostOut, settleAncestors, useFlip } from "@/lib/motion";
import s from "./home.module.css";

/** 首頁的示範：縮小版的拍貼機問句頁，可以實際按「不要」看它逃跑 */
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
      <DemoBooth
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

function DemoBooth({ question, noLines, onYes }: { question: string; noLines: string[]; onYes: () => void }) {
  const t = useTranslations("home");
  const ti = useTranslations("invite");
  const tx = useTranslations("invite.chat");
  const locale = useLocale();

  const [noCount, setNoCount] = useState(0);
  const [pos, setPos] = useState<{ x: number; y: number } | null>(null);
  const [saidYes, setSaidYes] = useState(false);
  const boxRef = useRef<HTMLElement>(null);
  const yesRef = useRef<HTMLButtonElement>(null);
  const noRef = useRef<HTMLButtonElement>(null);

  const running = noCount >= noLines.length;
  const yesScale = Math.min(1 + noCount * 0.15, 1.6);
  const noScale = running ? 0.85 : Math.max(1 - noCount * 0.08, 0.6);
  const line = noCount > 0 ? noLines[Math.min(noCount, noLines.length) - 1] : "";

  // 「好」變大、「不要」逃跑時從原位滑過去
  useFlip(boxRef, `.${b.yes}, .${b.no}`, `${noCount}|${pos?.x}|${pos?.y}|${saidYes}`);

  function dodge() {
    const box = boxRef.current;
    const no = noRef.current;
    const yes = yesRef.current;
    if (!box || !no || !yes) return;
    // 外層還在進場時，座標原點會暫時變成外層，先讓它跑完
    settleAncestors(no, box);
    const area = innerBox(box);
    const say = box.querySelector(`.${b.say}`);
    const avoid = [yesRectAfterDodge(yes, no)];
    if (say) avoid.push(avoidRect(area, say.getBoundingClientRect(), 8));
    // 也不要蓋住題目
    const title = box.querySelector(`.${b.title}`);
    if (title) avoid.push(avoidRect(area, title.getBoundingClientRect(), 4));
    setPos(pickSpot(area, no.offsetWidth, no.offsetHeight, avoid, pos, 60));
  }
  useKeepInside(boxRef, noRef, running && pos !== null, setPos);

  function pressNo() {
    getAudio().play("boing");
    setNoCount((n) => n + 1);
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
    <section ref={boxRef} className={`${b.booth} ${b.mini}`} data-field="blue" aria-label={t("demoHint")}>
      <Sparkles />
      <header className={b.hud}>
        <span aria-hidden="true" />
        <div className={b.hudMid}>
          <p className={b.hudLabel}>{tx("boothOf", { name: t("demoFrom") })}</p>
          <Shots total={6} current={0} label={tx("shotsLeft", { count: 6 })} />
        </div>
        <span aria-hidden="true" />
      </header>
      <div className={b.stage}>
        <p className={b.title}>
          <Words text={question} lang={locale} />
        </p>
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
      </div>
      <div className={b.foot}>
        <div className={b.answerRow} style={{ "--yes-scale": yesScale, "--no-scale": noScale } as CSSProperties}>
          <button
            ref={yesRef}
            type="button"
            className={b.yes}
            disabled={saidYes}
            onClick={() => {
              getAudio().play("tada");
              ghostOut(noRef.current);
              burst(yesRef.current, 12);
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
              className={`${b.no} ${running && pos ? b.noRunning : ""}`}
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
