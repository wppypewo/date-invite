"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent, type ReactNode, type RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { DEFAULTS, TONES, TONE_PRESETS, type Tone } from "@/lib/defaults";
import { LIMITS, NO_MODES, type InviteContent, type NoMode } from "@/lib/types";
import type { ValidationError } from "@/lib/validate";
import { CopyField } from "@/components/CopyField";
import { Swap } from "@/components/Swap";
import { burst } from "@/lib/fx";
import { ghostOut, reduceMotion, useFlip } from "@/lib/motion";
import { compressImage } from "./compressImage";
import { readSaved, writeSaved, type SavedInvite } from "./savedInvites";
import { BackIcon, CloseIcon, Shots, Sparkles } from "@/components/booth/Booth";
import b from "@/components/booth/booth.module.css";
import { Words } from "@/components/booth/Words";

const LANG_NAMES: Record<Locale, string> = { "zh-TW": "繁體中文", "zh-CN": "简体中文", en: "English" };

/** 一頁一題：每一步是一個拍貼機畫面 */
const STEPS = ["to", "from", "lang", "question", "photos", "no", "nomode", "dates", "foods", "activities", "music", "review"] as const;
type Step = (typeof STEPS)[number];
const REVIEW = STEPS.length - 1;
/** 需要自動叫出鍵盤的文字題 */
const TEXT_STEPS = new Set<Step>(["to", "from", "question"]);
/** 伺服器回傳的欄位錯誤對應到哪一頁 */
const FIELD_STEP: Record<string, Step> = {
  toName: "to",
  fromName: "from",
  question: "question",
  noLines: "no",
  dates: "dates",
  foods: "foods",
  activities: "activities",
};
/** 系統能先決定的頁：一般流程直接跳過，要改從確認頁點進去（語言跟著頁面、台詞跟著語氣、躲法預設逃跑、音樂預設開） */
const AUTO_STEPS: Step[] = ["lang", "no", "nomode", "music"];
/** 上次用過的署名，下次直接帶入 */
const FROM_KEY = "date-invite:from";

function readFrom() {
  try {
    return localStorage.getItem(FROM_KEY) ?? "";
  } catch {
    return "";
  }
}

function writeFrom(name: string) {
  try {
    localStorage.setItem(FROM_KEY, name);
  } catch {
    // 寫不進去就下次再問
  }
}

/** 每一頁的場地色，換頁時整台機台換顏色 */
const FIELD: Record<Step, "pink" | "blue" | "lemon"> = {
  to: "pink",
  from: "blue",
  lang: "lemon",
  question: "lemon",
  photos: "pink",
  no: "blue",
  nomode: "pink",
  dates: "blue",
  foods: "lemon",
  activities: "pink",
  music: "blue",
  review: "lemon",
};

/** 送出後停一下，讓貼紙先彈出來再換頁 */
const ADVANCE_MS = 450;

/** 新照片有 blob；修改邀請時已經上傳過的照片只有網址 */
type Photo = { blob?: Blob; url: string };
type Created = { id: string; adminToken: string; locale: Locale; to: string; from: string };

/** 後台「修改邀請」時傳進來的原內容 */
export type EditTarget = {
  id: string;
  token: string;
  locale: Locale;
  content: InviteContent;
  onSaved: (locale: Locale, to: string) => void;
};

const TONE_KEY = { sweet: "toneSweet", funny: "toneFunny", direct: "toneDirect" } as const;
const NO_MODE_KEY = { run: "noModeRun", swap: "noModeSwap", shrink: "noModeShrink" } as const;
const NO_MODE_DESC = { run: "noModeRunDesc", swap: "noModeSwapDesc", shrink: "noModeShrinkDesc" } as const;

/** UTC ISO → datetime-local 輸入框用的本地時間字串 */
function toLocalInput(iso: string) {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** 日期頁的快選：接下來的週五晚、週六下午、週六晚、週日中午（已過的往後推一週） */
const QUICK_SLOTS = [
  { day: 5, hour: 19, minute: 0 },
  { day: 6, hour: 14, minute: 0 },
  { day: 6, hour: 18, minute: 30 },
  { day: 0, hour: 12, minute: 0 },
];

function quickDateOptions() {
  const now = new Date();
  return QUICK_SLOTS.map(({ day, hour, minute }) => {
    const d = new Date(now);
    d.setHours(hour, minute, 0, 0);
    d.setDate(d.getDate() + ((day - d.getDay() + 7) % 7));
    // 至少一小時後才算來得及
    if (d.getTime() < now.getTime() + 3_600_000) d.setDate(d.getDate() + 7);
    return toLocalInput(d.toISOString());
  }).sort();
}

function isPastLocal(value: string) {
  return new Date(value).getTime() <= Date.now();
}

function nowLocalInput() {
  return toLocalInput(new Date().toISOString());
}

function stepOfField(field: string): Step | undefined {
  return FIELD_STEP[field.split(".")[0]];
}

export function CreateForm({ edit }: { edit?: EditTarget } = {}) {
  const t = useTranslations("form");
  const tc = useTranslations("form.chat");
  const brand = useTranslations("common")("brand");
  const pageLocale = useLocale() as Locale;

  const init = edit?.content;
  const [inviteLocale, setInviteLocale] = useState<Locale>(edit?.locale ?? pageLocale);
  const defaults = DEFAULTS[inviteLocale];
  const [tone, setTone] = useState<Tone>("sweet");
  const preset = TONE_PRESETS[inviteLocale][tone];

  const [toName, setToName] = useState(init?.toName ?? "");
  const [fromName, setFromName] = useState(init?.fromName ?? "");
  const [question, setQuestion] = useState(init?.question ?? "");
  const [photos, setPhotos] = useState<Photo[]>(() => (init?.photos ?? []).map((url) => ({ url })));
  const [photoBusy, setPhotoBusy] = useState(false);
  const [noLines, setNoLines] = useState<string[] | null>(init?.noLines.length ? init.noLines : null);
  const [noMode, setNoMode] = useState<NoMode>(init?.noMode ?? "run");
  const [dates, setDates] = useState<string[]>(() => (init?.dates ?? []).map(toLocalInput));
  const [foods, setFoods] = useState<string[] | null>(init?.foods.length ? init.foods : null);
  const [activities, setActivities] = useState<string[] | null>(init?.activities.length ? init.activities : null);
  const [music, setMusic] = useState(init?.music ?? true);
  const [answered, setAnswered] = useState<Step[]>(edit ? [...STEPS] : []);
  const [errors, setErrors] = useState<ValidationError[]>([]);
  const [localError, setLocalError] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const [created, setCreated] = useState<Created | null>(null);

  const [index, setIndex] = useState(edit ? REVIEW : 0);
  const [rememberedFrom, setRememberedFrom] = useState(false);
  const [draft, setDraft] = useState("");
  const [dateDraft, setDateDraft] = useState("");
  const [advancing, setAdvancing] = useState(false);
  /** 換頁方向：1 往後（從右滑入）、-1 往回（從左滑入）、0 第一次載入不動 */
  const [dir, setDir] = useState(0);
  /** 剛加進清單的選項，只有它彈出來，其他不動 */
  const [fresh, setFresh] = useState("");
  /** 從確認頁點進來改某一項：返回與下一步都回確認頁 */
  const [fromReview, setFromReview] = useState(false);

  const step = STEPS[index];
  const userNav = useRef(false);
  const timer = useRef<number | undefined>(undefined);
  const bodyRef = useRef<HTMLDivElement>(null);
  const boothRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // 沒被改過的清單跟著邀請語言（和語氣）換成對應的預設值
  const lines = noLines ?? preset.noLines;
  const foodList = foods ?? defaults.foods;
  const activityList = activities ?? defaults.activities;
  const itemCount = photos.length + lines.length + dates.length + foodList.length + activityList.length;
  // 清單增刪時，留下來的膠囊和照片滑到新位置
  useFlip(bodyRef, `.${b.chip}, .${b.photo}`, `${step}|${itemCount}`);
  // 底部按鈕區高度隨頁面改變時，上緣滑到新位置，不是一下跳過去
  useFlip(boothRef, `.${b.foot}, .${b.pill}`, `${step}|${itemCount}|${Boolean(created)}`);

  // 帶入上次的署名（localStorage 只在瀏覽器端讀得到）
  useEffect(() => {
    if (edit) return;
    const name = readFrom();
    if (!name) return;
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setFromName(name);
    setRememberedFrom(true);
  }, [edit]);

  useEffect(
    () => () => {
      window.clearTimeout(timer.current);
    },
    [],
  );

  // 換頁：回到頂端；文字題叫出鍵盤，其他頁把焦點放在畫面中間
  useEffect(() => {
    if (!userNav.current) return;
    const body = bodyRef.current;
    body?.scrollTo({ top: 0 });
    if (TEXT_STEPS.has(step)) inputRef.current?.focus();
    // 其他頁把焦點放在題目上，讀屏會唸出題目
    else (body?.querySelector<HTMLElement>(`.${b.title}`) ?? body)?.focus({ preventScroll: true });
  }, [step, created]);

  // 新增或刪除項目、出現錯誤時捲到最底下
  useEffect(() => {
    const body = bodyRef.current;
    if (body && userNav.current) body.scrollTo({ top: body.scrollHeight, behavior: reduceMotion() ? "instant" : "smooth" });
  }, [itemCount, localError, errors]);

  function draftFor(target: Step) {
    if (target === "to") return toName;
    if (target === "from") return fromName;
    if (target === "question") return question;
    return "";
  }

  function goTo(target: number, forward = target >= index) {
    window.clearTimeout(timer.current);
    if (target === REVIEW) setFromReview(false);
    userNav.current = true;
    setDir(forward ? 1 : -1);
    setFresh("");
    setAdvancing(false);
    setLocalError(null);
    setDraft(draftFor(STEPS[target]));
    setDateDraft("");
    setIndex(target);
  }

  /** 一般流程會經過的頁（跳過系統已決定的） */
  const skipped = new Set<Step>(rememberedFrom ? [...AUTO_STEPS, "from"] : AUTO_STEPS);
  const flowSteps = STEPS.filter((x) => !skipped.has(x));

  /** 按下一步前，把打了還沒送出的字（或挑了還沒加入的時間）收進清單；不合格就留在這頁 */
  function commitDraft() {
    const value = draft.trim();
    if (step === "dates" && dateDraft) return addDateValue(dateDraft);
    if (!value) return true;
    if (step === "no") return addOption(lines, setNoLines, value, LIMITS.noLines);
    if (step === "foods") return addOption(foodList, setFoods, value, LIMITS.options);
    if (step === "activities") return addOption(activityList, setActivities, value, LIMITS.options);
    return true;
  }

  function goNext() {
    if (!commitDraft()) return;
    // 從確認頁進來改的，改完退回確認頁
    if (fromReview) return goTo(REVIEW, false);
    const next = STEPS.findIndex((x, i) => i > index && !skipped.has(x));
    goTo(next === -1 ? REVIEW : next);
  }

  function goBack() {
    if (fromReview) return goTo(REVIEW, false);
    const prev = STEPS.findLastIndex((x, i) => i < index && !skipped.has(x));
    goTo(Math.max(prev, 0));
  }

  function goNextSoon() {
    setAdvancing(true);
    timer.current = window.setTimeout(goNext, ADVANCE_MS);
  }

  function editStep(target: Step) {
    // 點確認頁的某一列是「點進去」，跟往下一頁同方向
    goTo(STEPS.indexOf(target), true);
    setFromReview(true);
  }

  /** 使用者改了這一頁，就清掉這一頁的伺服器錯誤 */
  function touched() {
    setLocalError(null);
    setErrors((prev) => prev.filter((e) => stepOfField(e.field) !== step));
  }

  function markAnswered(target: Step) {
    setAnswered((prev) => (prev.includes(target) ? prev : [...prev, target]));
  }

  function addOption(list: string[], set: (v: string[]) => void, value: string, max: number) {
    if (list.includes(value)) {
      setLocalError(tc("duplicate"));
      return false;
    }
    if (list.length >= max) return true;
    set([...list, value]);
    setFresh(value);
    setDraft("");
    return true;
  }

  function sendText(event: FormEvent) {
    event.preventDefault();
    if (advancing) return;
    const value = draft.trim();
    if (!value) return;
    touched();
    switch (step) {
      case "to":
        setToName(value);
        goNextSoon();
        break;
      case "from":
        setFromName(value);
        goNextSoon();
        break;
      case "question":
        setQuestion(value);
        markAnswered("question");
        goNextSoon();
        break;
      case "no":
        addOption(lines, setNoLines, value, LIMITS.noLines);
        break;
      case "foods":
        addOption(foodList, setFoods, value, LIMITS.options);
        break;
      case "activities":
        addOption(activityList, setActivities, value, LIMITS.options);
        break;
    }
  }

  function addDateValue(value: string) {
    touched();
    if (isPastLocal(value)) {
      setLocalError(tc("datePast"));
      return false;
    }
    if (dates.includes(value)) {
      setLocalError(tc("duplicate"));
      return false;
    }
    if (dates.length >= LIMITS.dates) return true;
    setDates((prev) => [...prev, value].sort());
    // 點快選時，輸入框裡手挑的時間留著
    if (value === dateDraft) setDateDraft("");
    return true;
  }

  function addDate(event: FormEvent) {
    event.preventDefault();
    if (dateDraft) addDateValue(dateDraft);
  }

  async function addPhotos(files: FileList | null) {
    if (!files?.length) return;
    setPhotoBusy(true);
    setLocalError(null);
    try {
      const room = LIMITS.photos - photos.length;
      const next: Photo[] = [];
      for (const file of [...files].slice(0, room)) {
        const blob = await compressImage(file);
        next.push({ blob, url: URL.createObjectURL(blob) });
      }
      setPhotos((prev) => [...prev, ...next]);
    } catch {
      setLocalError(t("errors.photoType"));
    } finally {
      setPhotoBusy(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  }

  async function submit() {
    if (!toName.trim()) return editStep("to");
    if (!fromName.trim()) return editStep("from");

    setSending(true);
    setLocalError(null);
    const form = new FormData();
    form.set("locale", inviteLocale);
    const fresh = photos.filter((p): p is Required<Photo> => Boolean(p.blob));
    form.set(
      "data",
      JSON.stringify({
        toName,
        fromName,
        // 問句與台詞都明確送出，之後換預設文案也不影響已建立的邀請
        question: question || preset.question,
        noLines: lines.map((l) => l.trim()).filter(Boolean),
        noMode,
        keepPhotos: photos.filter((p) => !p.blob).map((p) => p.url),
        dates: dates.filter(Boolean).map((d) => new Date(d).toISOString()),
        foods: foodList,
        activities: activityList,
        music,
        // 修改邀請時保留原本的時區，換地方改問句不會讓既有時間跟著位移
        timeZone: edit?.content.timeZone || Intl.DateTimeFormat().resolvedOptions().timeZone,
      }),
    );
    fresh.forEach((p, i) => form.set(`photo${i}`, p.blob, `photo${i}.jpg`));

    try {
      const res = edit
        ? await fetch(`/api/invites/${edit.id}`, { method: "PATCH", body: form, headers: { Authorization: `Bearer ${edit.token}` } })
        : await fetch("/api/invites", { method: "POST", body: form });
      const body = await res.json().catch(() => ({}));
      if (res.ok && edit) {
        edit.onSaved(inviteLocale, toName.trim());
        return;
      }
      if (res.ok) {
        const result: Created = { id: body.id, adminToken: body.adminToken, locale: body.locale, to: toName.trim(), from: fromName.trim() };
        setCreated(result);
        const saved: SavedInvite = {
          id: result.id,
          locale: result.locale,
          to: result.to,
          adminUrl: `${window.location.origin}/${result.locale}/a/${result.id}#${result.adminToken}`,
          createdAt: new Date().toISOString(),
        };
        writeSaved([saved, ...readSaved().filter((x) => x.id !== saved.id)]);
        writeFrom(result.from);
        setRememberedFrom(true);
        window.dispatchEvent(new Event("date-invite:saved"));
        return;
      }
      if (res.status === 422 && Array.isArray(body.fields)) {
        const fields = body.fields as ValidationError[];
        setErrors(fields);
        // 跳到第一個有問題的那一頁，改完直接回確認頁
        const first = fields.map((f) => stepOfField(f.field)).find(Boolean);
        if (first) editStep(first);
      } else {
        const known = ["rateLimited", "photoTooLarge", "photoType", "tooManyPhotos"] as const;
        const code = known.find((k) => k === body.error) ?? "server";
        setLocalError(t(`errors.${code}`));
      }
    } catch {
      setLocalError(t("errors.network"));
    } finally {
      setSending(false);
    }
  }

  function reset() {
    photos.forEach((p) => p.blob && URL.revokeObjectURL(p.url));
    setCreated(null);
    setToName("");
    setQuestion("");
    setTone("sweet");
    setPhotos([]);
    setNoLines(null);
    setNoMode("run");
    setDates([]);
    setFoods(null);
    setActivities(null);
    setMusic(true);
    setInviteLocale(pageLocale);
    setErrors([]);
    setAnswered([]);
    // 署名沿用上一封
    setRememberedFrom(Boolean(fromName.trim()));
    setFromReview(false);
    goTo(0, true);
    setDraft("");
  }

  const sep = pageLocale === "en" ? ", " : "、";
  const formatDate = (value: string) =>
    new Intl.DateTimeFormat(pageLocale, { month: "numeric", day: "numeric", weekday: "short", hour: "2-digit", minute: "2-digit", hour12: false }).format(
      new Date(value),
    );


  if (created) return <CreatedBooth created={created} brand={brand} bodyRef={bodyRef} onAnother={reset} />;

  const stepErrors = [...new Set(errors.filter((e) => stepOfField(e.field) === step).map((e) => e.code))];
  const qid = `booth-q-${step}`;
  const nextLabel = (empty: boolean) => (fromReview ? tc("doneEditing") : empty ? tc("skip") : tc("next"));
  const quickDates = step === "dates" ? quickDateOptions() : [];
  const minDate = step === "dates" ? nowLocalInput() : undefined;

  // ---------- 每一頁的畫面 ----------
  let body: ReactNode = null;
  let foot: ReactNode = null;

  const title = (text: string) => (
    <h3 id={qid} className={b.title} tabIndex={-1}>
      <Words text={text} lang={pageLocale} />
    </h3>
  );

  /** 送出後彈出一張貼紙，寫著剛剛填的字，再換頁 */
  const stamped = (value: string) =>
    advancing &&
    value && (
      <p className={`${b.say} ${b.yay}`} style={{ "--r": "-2deg" } as CSSProperties}>
        {value}
      </p>
    );

  const textBar = (placeholder: string, opts: { maxLength: number; full?: boolean; quick?: ReactNode }) => (
    <>
      <form className={b.inputBar} onSubmit={sendText}>
        <input
          ref={inputRef}
          className={b.textInput}
          value={draft}
          maxLength={opts.maxLength}
          placeholder={opts.full ? tc("full") : placeholder}
          aria-label={placeholder}
          aria-describedby={qid}
          disabled={opts.full || advancing}
          enterKeyHint="send"
          autoComplete="off"
          onChange={(e) => setDraft(e.target.value)}
          onKeyDown={(e) => {
            // 注音／拼音選字時按 Enter 不送出
            if (e.key === "Enter" && (e.nativeEvent.isComposing || e.keyCode === 229)) e.preventDefault();
          }}
        />
        <button type="submit" className={b.send} disabled={!draft.trim() || opts.full || advancing}>
          {tc("send")}
        </button>
      </form>
      {opts.quick && (
        <div key={step} className={b.row}>
          {opts.quick}
        </div>
      )}
    </>
  );

  /** 可以刪的膠囊；至少留 min 個（選項、台詞至少一個，時段可以刪光、改回讓對方挑） */
  const removable = (items: string[], set: (v: string[]) => void, min: number, label: (item: string) => string = (item) => item) => (
    <ul className={b.chips}>
      {items.map((item, i) => (
        <li key={item} className={item === fresh ? `${b.chip} ${b.chipNew}` : b.chip} style={{ "--i": i } as CSSProperties}>
          <span>{label(item)}</span>
          {items.length > min && (
            <button
              type="button"
              className={b.chipRemove}
              aria-label={t("removeOption", { name: label(item) })}
              onClick={(e) => {
                touched();
                ghostOut(e.currentTarget.parentElement);
                set(items.filter((_, j) => j !== i));
              }}
            >
              <CloseIcon />
            </button>
          )}
        </li>
      ))}
    </ul>
  );

  /** 一顆「好了，下一步」 */
  const goButton = (label: string, disabled = false) => (
    <button type="button" className={b.go} disabled={disabled} onClick={goNext}>
      {label}
    </button>
  );

  switch (step) {
    case "to":
      body = (
        <>
          {title(tc("toAsk"))}
          <p className={b.hint}>{tc("toHint")}</p>
          {stamped(toName)}
        </>
      );
      foot = textBar(tc("toPlaceholder"), { maxLength: LIMITS.name });
      break;
    case "from":
      body = (
        <>
          {title(tc("fromAsk"))}
          <p className={b.hint}>{tc("fromHint")}</p>
          {stamped(fromName)}
        </>
      );
      foot = textBar(tc("fromPlaceholder"), { maxLength: LIMITS.name });
      break;
    case "question":
      body = (
        <>
          {title(tc("questionAsk", { to: toName }))}
          {/* 修改邀請時不提供現成問句，避免一鍵蓋掉自己寫的台詞 */}
          {!edit && (
            <>
              <p className={b.hint}>{tc("questionHint")}</p>
              <div className={`${b.options} ${b.list}`}>
                {TONES.map((key, i) => (
                  <Tile
                    key={key}
                    i={i}
                    pressed={answered.includes("question") && !question ? tone === key : undefined}
                    disabled={advancing}
                    onPick={() => {
                      touched();
                      setTone(key);
                      setQuestion("");
                      // 自己改過的台詞不蓋掉；還是某個預設的才跟著換
                      if (!noLines || TONES.some((k) => TONE_PRESETS[inviteLocale][k].noLines.join("\n") === noLines.join("\n"))) setNoLines(null);
                      setDraft("");
                      markAnswered("question");
                      goNextSoon();
                    }}
                  >
                    <span>
                      <span className={b.tag}>{tc(TONE_KEY[key])}</span>
                      <br />
                      {TONE_PRESETS[inviteLocale][key].question}
                    </span>
                  </Tile>
                ))}
              </div>
            </>
          )}
          {edit && stamped(question)}
        </>
      );
      foot = textBar(tc("questionPlaceholder"), { maxLength: LIMITS.question });
      break;
    case "photos":
      body = (
        <>
          {title(tc("photosAsk"))}
          <p className={b.hint}>{tc("photosHint")}</p>
          {photos.length > 0 && (
            <ul className={b.photos}>
              {photos.map((p, i) => (
                <li key={p.url} className={b.photo} style={{ "--i": i, "--r": `${[-4, 3, -2][i] ?? 0}deg` } as CSSProperties}>
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={p.url} alt="" />
                  <button
                    type="button"
                    className={b.photoRemove}
                    aria-label={t("removePhoto")}
                    onClick={(e) => {
                      ghostOut(e.currentTarget.parentElement);
                      // 退場殘影還在用這張圖，等它淡出後再釋放
                      if (p.blob) window.setTimeout(() => URL.revokeObjectURL(p.url), 1000);
                      setPhotos((prev) => prev.filter((_, j) => j !== i));
                    }}
                  >
                    <CloseIcon />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </>
      );
      foot = (
        <div key={step} className={b.row}>
          {photos.length < LIMITS.photos && (
            <label className={b.pill}>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={photoBusy}
                onChange={(e) => addPhotos(e.target.files)}
              />
              <Swap active={photoBusy} off={tc("addPhoto")} on={t("photoReading")} />
            </label>
          )}
          {goButton(nextLabel(!photos.length), photoBusy)}
        </div>
      );
      break;
    case "no":
      body = (
        <>
          {title(tc("noAsk", { to: toName }))}
          <p className={b.hint}>{tc("noHint")}</p>
          {removable(lines, setNoLines, 1)}
        </>
      );
      foot = textBar(tc("noPlaceholder"), {
        maxLength: LIMITS.noLine,
        full: lines.length >= LIMITS.noLines,
        quick: goButton(nextLabel(false)),
      });
      break;
    case "nomode":
      body = (
        <>
          {title(tc("noModeAsk"))}
          <div className={`${b.options} ${b.list}`}>
            {NO_MODES.map((mode, i) => (
              <Tile
                key={mode}
                i={i}
                pressed={answered.includes("nomode") ? noMode === mode : undefined}
                disabled={advancing}
                onPick={() => {
                  setNoMode(mode);
                  markAnswered("nomode");
                  goNextSoon();
                }}
              >
                <span>
                  {tc(NO_MODE_KEY[mode])}
                  <span className={b.optionSub} style={{ display: "block" }}>
                    {tc(NO_MODE_DESC[mode])}
                  </span>
                </span>
              </Tile>
            ))}
          </div>
        </>
      );
      break;
    case "dates":
      body = (
        <>
          {title(tc("datesAsk"))}
          <p className={b.hint}>{tc("datesHint")}</p>
          {dates.length > 0 && removable(dates, setDates, 0, formatDate)}
        </>
      );
      foot = (
        <>
          {dates.length < LIMITS.dates && (
            <form className={b.inputBar} onSubmit={addDate} noValidate>
              <input
                className={b.textInput}
                type="datetime-local"
                value={dateDraft}
                step={900}
                min={minDate}
                aria-label={tc("dateLabel")}
                aria-describedby={qid}
                onChange={(e) => setDateDraft(e.target.value)}
              />
              <button type="submit" className={b.send} disabled={!dateDraft}>
                {tc("addDate")}
              </button>
            </form>
          )}
          <div key={step} className={b.row}>
            {dates.length < LIMITS.dates &&
              quickDates
                .filter((d) => !dates.includes(d))
                .slice(0, 3)
                .map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={b.pill}
                    onClick={(e) => {
                      // 點掉的快選留殘影淡出，旁邊的滑過來補位
                      ghostOut(e.currentTarget);
                      addDateValue(d);
                    }}
                  >
                    {formatDate(d)}
                  </button>
                ))}
            {goButton(fromReview ? tc("doneEditing") : dates.length || dateDraft ? tc("next") : tc("letThemPick"))}
          </div>
        </>
      );
      break;
    case "foods":
    case "activities": {
      const isFood = step === "foods";
      const list = isFood ? foodList : activityList;
      const set = isFood ? setFoods : setActivities;
      body = (
        <>
          {title(isFood ? tc("foodsAsk", { to: toName }) : tc("activitiesAsk"))}
          <p className={b.hint}>{tc("optionsHint", { max: LIMITS.options })}</p>
          {removable(list, set, 1)}
        </>
      );
      foot = textBar(tc("optionPlaceholder"), {
        maxLength: LIMITS.option,
        full: list.length >= LIMITS.options,
        quick: goButton(nextLabel(false)),
      });
      break;
    }
    case "music":
      body = (
        <>
          {title(tc("musicAsk"))}
          <p className={b.hint}>{tc("musicHint")}</p>
          <div className={b.options}>
            {[true, false].map((value, i) => (
              <Tile
                key={String(value)}
                i={i}
                pressed={answered.includes("music") ? music === value : undefined}
                disabled={advancing}
                onPick={() => {
                  setMusic(value);
                  markAnswered("music");
                  goNextSoon();
                }}
              >
                <span>{value ? tc("musicYes") : tc("musicNo")}</span>
              </Tile>
            ))}
          </div>
        </>
      );
      break;
    case "lang":
      body = (
        <>
          {title(tc("langAsk"))}
          <p className={b.hint}>{tc("langHint")}</p>
          <div className={`${b.options} ${b.list}`}>
            {locales.map((l, i) => (
              <Tile
                key={l}
                i={i}
                lang={l}
                pressed={answered.includes("lang") ? inviteLocale === l : undefined}
                disabled={advancing}
                onPick={() => {
                  setInviteLocale(l);
                  markAnswered("lang");
                  goNextSoon();
                }}
              >
                <span>{LANG_NAMES[l]}</span>
              </Tile>
            ))}
          </div>
        </>
      );
      break;
    case "review": {
      const rows: [Step, string, string][] = [
        ["to", tc("sumTo"), toName],
        ["from", tc("sumFrom"), fromName],
        ["lang", tc("sumLang"), LANG_NAMES[inviteLocale]],
        ["question", tc("sumQuestion"), question || preset.question],
        ["photos", tc("sumPhotos"), photos.length ? tc("photoCount", { count: photos.length }) : tc("none")],
        ["no", tc("sumNo"), tc("lineCount", { count: lines.length })],
        ["nomode", tc("sumNoMode"), tc(NO_MODE_KEY[noMode])],
        ["dates", tc("sumDates"), dates.length ? dates.map(formatDate).join(sep) : tc("anyTime")],
        ["foods", tc("sumFoods"), foodList.join(sep) || tc("none")],
        ["activities", tc("sumActivities"), activityList.join(sep) || tc("none")],
        ["music", tc("sumMusic"), music ? tc("musicYes") : tc("musicNo")],
      ];
      body = (
        <>
          {title(edit ? tc("editAsk") : tc("reviewAsk"))}
          <div className={b.card}>
            <ul className={b.summary}>
              {rows.map(([target, label, value]) => (
                <li key={target}>
                  <button type="button" disabled={sending} onClick={() => editStep(target)}>
                    <span className={b.sumLabel}>{label}</span>
                    <span className={b.sumValue}>{value}</span>
                    <BackIcon />
                  </button>
                </li>
              ))}
            </ul>
          </div>
          <p className={b.note}>{edit ? tc("editHint") : tc("reviewHint")}</p>
        </>
      );
      foot = (
        <>
          <button type="button" className={b.big} disabled={sending} onClick={submit}>
            <Swap active={sending} off={edit ? tc("saveEdit") : t("submit")} on={edit ? tc("saving") : t("submitting")} />
          </button>
          {!edit && (
            <p className={b.agree}>
              {t.rich("agree", {
                link: (chunks) => (
                  <Link href="/privacy" target="_blank">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
        </>
      );
      break;
    }
  }

  const inFlow = !edit && !fromReview && flowSteps.includes(step);

  return (
    <section ref={boothRef} className={`${b.booth} ${b.embedded}`} data-field={FIELD[step]} aria-labelledby="booth-title">
      <Sparkles />
      <h2 id="booth-title" className="sr-only">
        {t("title")}
      </h2>
      <header className={b.hud}>
        <button
          type="button"
          aria-label={tc("back")}
          onClick={goBack}
          disabled={sending}
          // 第一頁沒有上一頁；修改邀請時的確認頁由外層的「取消修改」負責
          className={(index === 0 && !fromReview) || (edit && step === "review") ? `${b.hudBtn} ${b.hudHidden}` : b.hudBtn}
        >
          <BackIcon />
        </button>
        <div className={b.hudMid}>
          <p className={b.hudLabel} aria-live="off">
            {inFlow ? (
              <span key={step} className={b.hudSwap}>
                {tc("progress", { step: flowSteps.indexOf(step) + 1, total: flowSteps.length })}
              </span>
            ) : (
              brand
            )}
          </p>
          {inFlow && <Shots total={flowSteps.length} current={flowSteps.indexOf(step)} label={tc("progress", { step: flowSteps.indexOf(step) + 1, total: flowSteps.length })} />}
        </div>
        {/* 右邊留一格空位，讓中間的標題置中 */}
        <span aria-hidden="true" />
      </header>
      <div ref={bodyRef} key={step} className={b.stage} data-dir={dir} data-quick={fromReview || dir === -1} tabIndex={-1} aria-labelledby={qid}>
        {body}
        {stepErrors.map((code) => (
          <p key={code} className={b.error} role="alert">
            {t(`errors.${code}`)}
          </p>
        ))}
        {localError && (
          <p className={b.error} role="alert">
            {localError}
          </p>
        )}
      </div>
      <div className={b.foot}>{foot}</div>
    </section>
  );
}

/** 做好了：一顆大按鈕把連結傳出去，下面是秘密後台連結 */
function CreatedBooth({ created, brand, bodyRef, onAnother }: { created: Created; brand: string; bodyRef: RefObject<HTMLDivElement | null>; onAnother: () => void }) {
  const t = useTranslations("created");
  const tc = useTranslations("form.chat");
  const pageLocale = useLocale();
  const [origin, setOrigin] = useState("");
  const [canShare, setCanShare] = useState(false);
  const bigRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    // window 只在瀏覽器端存在
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === "function");
    // 印好了：大按鈕出場時噴一次星星
    const id = window.setTimeout(() => burst(bigRef.current, 12), 360);
    return () => window.clearTimeout(id);
  }, []);

  const shareUrl = `${origin}/${created.locale}/i/${created.id}`;
  const adminUrl = `${origin}/${created.locale}/a/${created.id}#${created.adminToken}`;
  const shareText = t("shareText", { from: created.from });
  const [copied, setCopied] = useState(false);
  const copiedTimer = useRef<number | undefined>(undefined);
  const linkRef = useRef<HTMLParagraphElement>(null);

  useEffect(() => () => window.clearTimeout(copiedTimer.current), []);

  async function copyLink() {
    try {
      await navigator.clipboard.writeText(shareUrl);
    } catch {
      // 不支援剪貼簿的 App 內建瀏覽器：把連結選起來，讓人長按複製
      const node = linkRef.current;
      if (node) window.getSelection()?.selectAllChildren(node);
      return;
    }
    setCopied(true);
    window.clearTimeout(copiedTimer.current);
    copiedTimer.current = window.setTimeout(() => setCopied(false), 2400);
  }

  async function sendLink() {
    if (canShare) {
      try {
        await navigator.share({ text: shareText, url: shareUrl });
        return;
      } catch (error) {
        // 使用者自己關掉分享面板就不再做事；其他失敗改用複製
        if (error instanceof DOMException && error.name === "AbortError") return;
      }
    }
    await copyLink();
  }

  return (
    <section className={`${b.booth} ${b.embedded}`} data-field="pink" aria-labelledby="booth-created">
      <Sparkles />
      <header className={b.hud}>
        <span aria-hidden="true" />
        <div className={b.hudMid}>
          <p className={b.hudLabel}>{brand}</p>
        </div>
        <span aria-hidden="true" />
      </header>
      <div ref={bodyRef} className={b.stage} data-dir={1} tabIndex={-1}>
        <h2 id="booth-created" className={b.title} tabIndex={-1}>
          <Words text={tc("createdAsk", { to: created.to })} lang={pageLocale} />
        </h2>
        <div className={b.card}>
          {/* 最常做的事只放一顆大按鈕：能叫出系統分享就分享，不能就直接複製 */}
          <button ref={bigRef} type="button" className={b.big} onClick={sendLink}>
            <Swap active={copied} off={t("sendTo", { to: created.to })} on={t("copiedFor", { to: created.to })} />
          </button>
          <p ref={linkRef} className={b.linkText}>
            {shareUrl}
          </p>
          <div className={b.buttonRow}>
            <a className={b.pill} href={`https://line.me/R/share?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`} target="_blank" rel="noreferrer">
              {t("shareLine")}
            </a>
            <a className={b.pill} href={`${shareUrl}?preview=1`} target="_blank" rel="noreferrer">
              {t("preview")}
            </a>
          </div>
        </div>
        <p className={b.hint}>{tc("adminAsk", { to: created.to })}</p>
        <div className={b.card}>
          <CopyField id="admin-url" label={t("adminLabel")} value={adminUrl} />
          <p className={b.warn}>{t("adminWarn", { to: created.to })}</p>
          <div className={b.buttonRow}>
            <a className={b.pill} href={adminUrl}>
              {t("openAdmin")}
            </a>
          </div>
        </div>
      </div>
      <div className={b.foot}>
        <div className={b.row}>
          <button type="button" className={b.pill} onClick={onAnother}>
            {t("another")}
          </button>
        </div>
      </div>
    </section>
  );
}

/** 大方塊選項：按下噴星星、蓋 OK 章，然後換頁 */
function Tile({
  i,
  pressed,
  disabled,
  lang,
  onPick,
  children,
}: {
  i: number;
  pressed: boolean | undefined;
  disabled: boolean;
  lang?: string;
  onPick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      className={b.option}
      lang={lang}
      style={{ "--i": i } as CSSProperties}
      aria-pressed={pressed}
      disabled={disabled}
      onClick={(e) => {
        burst(e.currentTarget);
        onPick();
      }}
    >
      {children}
    </button>
  );
}
