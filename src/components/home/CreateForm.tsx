"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode, type RefObject } from "react";
import { useLocale, useTranslations } from "next-intl";
import { Link } from "@/i18n/navigation";
import { locales, type Locale } from "@/i18n/routing";
import { DEFAULTS, TONES, TONE_PRESETS, type Tone } from "@/lib/defaults";
import { LIMITS, NO_MODES, type InviteContent, type NoMode } from "@/lib/types";
import type { ValidationError } from "@/lib/validate";
import { CopyField } from "@/components/CopyField";
import { Swap } from "@/components/Swap";
import { ghostOut, reduceMotion, useFlip } from "@/lib/motion";
import { compressImage } from "./compressImage";
import { readSaved, writeSaved, type SavedInvite } from "./savedInvites";
import { Me, Other as Bot, Stamp } from "@/components/chat/Bubbles";
import c from "@/components/chat/chat.module.css";

const LANG_NAMES: Record<Locale, string> = { "zh-TW": "繁體中文", "zh-CN": "简体中文", en: "English" };

/** 一頁一題：每一步是一個聊天畫面 */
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

/** 發送後停一下，讓綠色泡泡先出現再換頁 */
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
  const chatRef = useRef<HTMLElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  // 沒被改過的清單跟著邀請語言（和語氣）換成對應的預設值
  const lines = noLines ?? preset.noLines;
  const foodList = foods ?? defaults.foods;
  const activityList = activities ?? defaults.activities;
  const avatar = [...fromName.trim()][0] ?? tc("me");
  const itemCount = photos.length + lines.length + dates.length + foodList.length + activityList.length;
  // 清單增刪時，留下來的泡泡和膠囊滑到新位置
  useFlip(bodyRef, `.${c.row}, .${c.chip}`, `${step}|${itemCount}`);
  // 底部輸入區高度隨頁面改變時，上緣滑到新位置，不是一下跳過去
  useFlip(chatRef, `.${c.foot}, .${c.qr}`, `${step}|${itemCount}|${Boolean(created)}`);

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

  // 換頁：回到頂端；文字題叫出鍵盤，其他頁把焦點放在對話區
  useEffect(() => {
    if (!userNav.current) return;
    const body = bodyRef.current;
    body?.scrollTo({ top: 0 });
    if (TEXT_STEPS.has(step)) inputRef.current?.focus();
    else body?.focus({ preventScroll: true });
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

  if (created) return <CreatedChat created={created} brand={brand} avatar={avatar} bodyRef={bodyRef} onAnother={reset} />;

  const stepErrors = [...new Set(errors.filter((e) => stepOfField(e.field) === step).map((e) => e.code))];
  const qid = `chat-q-${step}`;
  const nextLabel = (empty: boolean) => (fromReview ? tc("doneEditing") : empty ? tc("skip") : tc("next"));
  const quickDates = step === "dates" ? quickDateOptions() : [];
  const minDate = step === "dates" ? nowLocalInput() : undefined;

  // ---------- 每一頁的對話內容 ----------
  let body: ReactNode = null;
  let foot: ReactNode = null;

  const textBar = (placeholder: string, opts: { maxLength: number; full?: boolean; quick?: ReactNode }) => (
    <>
      {opts.quick && (
        <div key={step} className={c.quick}>
          {opts.quick}
        </div>
      )}
      <form className={c.inputBar} onSubmit={sendText}>
        <input
          ref={inputRef}
          className={c.textInput}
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
        <button type="submit" className={c.send} disabled={!draft.trim() || opts.full || advancing}>
          {tc("send")}
        </button>
      </form>
    </>
  );

  /** 一個泡泡裝全部選項，一屏看得完；至少留一個 */
  const removable = (items: string[], set: (v: string[]) => void) => (
    <Me avatar={avatar} wide>
      <ul className={c.chips}>
        {items.map((item, i) => (
          <li key={item} className={item === fresh ? `${c.chip} ${c.chipNew}` : c.chip}>
            <span>{item}</span>
            {items.length > 1 && (
              <button
                type="button"
                className={c.chipRemove}
                aria-label={t("removeOption", { name: item })}
                onClick={(e) => {
                  touched();
                  ghostOut(e.currentTarget.parentElement);
                  set(items.filter((_, j) => j !== i));
                }}
              >
                <span aria-hidden="true">×</span>
              </button>
            )}
          </li>
        ))}
      </ul>
    </Me>
  );

  switch (step) {
    case "to":
      body = (
        <>
          <Bot id={qid}>{tc("toAsk")}</Bot>
          <Bot delay={260}>{tc("toHint")}</Bot>
          {toName && <Me avatar={avatar}>{toName}</Me>}
        </>
      );
      foot = textBar(tc("toPlaceholder"), { maxLength: LIMITS.name });
      break;
    case "from":
      body = (
        <>
          <Bot id={qid}>{tc("fromAsk")}</Bot>
          <Bot delay={260}>{tc("fromHint")}</Bot>
          {fromName && <Me avatar={avatar}>{fromName}</Me>}
        </>
      );
      foot = textBar(tc("fromPlaceholder"), { maxLength: LIMITS.name });
      break;
    case "question":
      body = (
        <>
          <Bot id={qid}>{tc("questionAsk", { to: toName })}</Bot>
          {/* 修改邀請時不提供現成問句，避免一鍵蓋掉自己寫的台詞 */}
          {!edit && (
            <>
              <Bot delay={260}>{tc("questionHint")}</Bot>
              <Bot delay={420} wide>
                <div className={c.options}>
                  {TONES.map((key) => (
                    <button
                      key={key}
                      type="button"
                      className={c.option}
                      disabled={advancing}
                      aria-pressed={answered.includes("question") && !question ? tone === key : undefined}
                      onClick={() => {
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
                      <span className={c.toneTag}>{tc(TONE_KEY[key])}</span>
                      {TONE_PRESETS[inviteLocale][key].question}
                    </button>
                  ))}
                </div>
              </Bot>
            </>
          )}
          {answered.includes("question") && <Me avatar={avatar}>{question || preset.question}</Me>}
        </>
      );
      foot = textBar(tc("questionPlaceholder"), { maxLength: LIMITS.question });
      break;
    case "photos":
      body = (
        <>
          <Bot id={qid}>{tc("photosAsk")}</Bot>
          <Bot delay={260}>{tc("photosHint")}</Bot>
          {photos.map((p, i) => (
            <Me
              key={p.url}
              avatar={avatar}
              bare
              removeLabel={t("removePhoto")}
              onRemove={() => {
                // 退場殘影還在用這張圖，等它淡出後再釋放
                if (p.blob) window.setTimeout(() => URL.revokeObjectURL(p.url), 1000);
                setPhotos((prev) => prev.filter((_, j) => j !== i));
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img className={c.photo} src={p.url} alt="" />
            </Me>
          ))}
        </>
      );
      foot = (
        <div key={step} className={c.quick}>
          {photos.length < LIMITS.photos && (
            <label className={`${c.qr} ${c.qrFile}`}>
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                multiple
                className="sr-only"
                disabled={photoBusy}
                onChange={(e) => addPhotos(e.target.files)}
              />
              {photoBusy ? t("photoReading") : tc("addPhoto")}
            </label>
          )}
          <button type="button" className={`${c.qr} ${c.qrGo}`} disabled={photoBusy} onClick={goNext}>
            {nextLabel(!photos.length)}
          </button>
        </div>
      );
      break;
    case "no":
      body = (
        <>
          <Bot id={qid}>{tc("noAsk", { to: toName })}</Bot>
          <Bot delay={260}>{tc("noHint")}</Bot>
          {removable(lines, setNoLines)}
        </>
      );
      foot = textBar(tc("noPlaceholder"), {
        maxLength: LIMITS.noLine,
        full: lines.length >= LIMITS.noLines,
        quick: (
          <button type="button" className={`${c.qr} ${c.qrGo}`} onClick={goNext}>
            {nextLabel(false)}
          </button>
        ),
      });
      break;
    case "nomode":
      body = (
        <>
          <Bot id={qid}>{tc("noModeAsk")}</Bot>
          <Bot delay={260}>
            {NO_MODES.map((mode) => (
              <span key={mode} className={c.toneLine}>
                <b>{tc(NO_MODE_KEY[mode])}</b>
                {tc(NO_MODE_DESC[mode])}
              </span>
            ))}
          </Bot>
          {answered.includes("nomode") && <Me avatar={avatar}>{tc(NO_MODE_KEY[noMode])}</Me>}
        </>
      );
      foot = (
        <div key={step} className={c.quick}>
          {NO_MODES.map((mode) => (
            <button
              key={mode}
              type="button"
              className={c.qr}
              aria-pressed={answered.includes("nomode") ? noMode === mode : undefined}
              disabled={advancing}
              onClick={() => {
                setNoMode(mode);
                markAnswered("nomode");
                goNextSoon();
              }}
            >
              {tc(NO_MODE_KEY[mode])}
            </button>
          ))}
        </div>
      );
      break;
    case "dates":
      body = (
        <>
          <Bot id={qid}>{tc("datesAsk")}</Bot>
          <Bot delay={260}>{tc("datesHint")}</Bot>
          {dates.map((d, i) => (
            <Me key={d} avatar={avatar} removeLabel={t("removeDate")} onRemove={() => {
                touched();
                setDates(dates.filter((_, j) => j !== i));
              }}>
              {formatDate(d)}
            </Me>
          ))}
        </>
      );
      foot = (
        <>
          <div key={step} className={c.quick}>
            {dates.length < LIMITS.dates &&
              quickDates
                .filter((d) => !dates.includes(d))
                .slice(0, 3)
                .map((d) => (
                  <button
                    key={d}
                    type="button"
                    className={c.qr}
                    onClick={(e) => {
                      // 點掉的快選留殘影淡出，旁邊的滑過來補位
                      ghostOut(e.currentTarget);
                      addDateValue(d);
                    }}
                  >
                    {formatDate(d)}
                  </button>
                ))}
            <button type="button" className={`${c.qr} ${c.qrGo}`} onClick={goNext}>
              {fromReview ? tc("doneEditing") : dates.length || dateDraft ? tc("next") : tc("letThemPick")}
            </button>
          </div>
          {dates.length < LIMITS.dates && (
            <form className={c.inputBar} onSubmit={addDate} noValidate>
              <input
                className={c.textInput}
                type="datetime-local"
                value={dateDraft}
                step={900}
                min={minDate}
                aria-label={tc("dateLabel")}
                aria-describedby={qid}
                onChange={(e) => setDateDraft(e.target.value)}
              />
              <button type="submit" className={c.send} disabled={!dateDraft}>
                {tc("addDate")}
              </button>
            </form>
          )}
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
          <Bot id={qid}>{isFood ? tc("foodsAsk", { to: toName }) : tc("activitiesAsk")}</Bot>
          <Bot delay={260}>{tc("optionsHint", { max: LIMITS.options })}</Bot>
          {removable(list, set)}
        </>
      );
      foot = textBar(tc("optionPlaceholder"), {
        maxLength: LIMITS.option,
        full: list.length >= LIMITS.options,
        quick: (
          <button type="button" className={`${c.qr} ${c.qrGo}`} onClick={goNext}>
            {nextLabel(false)}
          </button>
        ),
      });
      break;
    }
    case "music":
      body = (
        <>
          <Bot id={qid}>{tc("musicAsk")}</Bot>
          {answered.includes("music") && <Me avatar={avatar}>{music ? tc("musicYes") : tc("musicNo")}</Me>}
        </>
      );
      foot = (
        <div key={step} className={c.quick}>
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              className={c.qr}
              aria-pressed={answered.includes("music") ? music === value : undefined}
              disabled={advancing}
              onClick={() => {
                setMusic(value);
                markAnswered("music");
                goNextSoon();
              }}
            >
              {value ? tc("musicYes") : tc("musicNo")}
            </button>
          ))}
        </div>
      );
      break;
    case "lang":
      body = (
        <>
          <Bot id={qid}>{tc("langAsk")}</Bot>
          {answered.includes("lang") && <Me avatar={avatar}>{LANG_NAMES[inviteLocale]}</Me>}
        </>
      );
      foot = (
        <div key={step} className={c.quick}>
          {locales.map((l) => (
            <button
              key={l}
              type="button"
              className={c.qr}
              lang={l}
              aria-pressed={answered.includes("lang") ? inviteLocale === l : undefined}
              disabled={advancing}
              onClick={() => {
                setInviteLocale(l);
                markAnswered("lang");
                goNextSoon();
              }}
            >
              {LANG_NAMES[l]}
            </button>
          ))}
        </div>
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
          <Bot id={qid}>{edit ? tc("editAsk") : tc("reviewAsk")}</Bot>
          <Bot delay={200} wide>
            <ul className={c.summary}>
              {rows.map(([target, label, value]) => (
                <li key={target}>
                  <button type="button" disabled={sending} onClick={() => editStep(target)}>
                    <span className={c.sumLabel}>{label}</span>
                    <span className={c.sumValue}>{value}</span>
                    <span aria-hidden="true">›</span>
                  </button>
                </li>
              ))}
            </ul>
          </Bot>
          <Bot delay={400}>{edit ? tc("editHint") : tc("reviewHint")}</Bot>
        </>
      );
      foot = (
        <div className={c.submitBar}>
          <button type="button" className={c.bigBtn} disabled={sending} onClick={submit}>
            <Swap active={sending} off={edit ? tc("saveEdit") : t("submit")} on={edit ? tc("saving") : t("submitting")} />
          </button>
          {!edit && (
            <p className={c.agree}>
              {t.rich("agree", {
                link: (chunks) => (
                  <Link href="/privacy" target="_blank">
                    {chunks}
                  </Link>
                ),
              })}
            </p>
          )}
        </div>
      );
      break;
    }
  }

  return (
    <section ref={chatRef} className={c.chat} aria-labelledby="chat-title">
      <h2 id="chat-title" className="sr-only">
        {t("title")}
      </h2>
      <header className={c.bar}>
        <button
          type="button"
          aria-label={tc("back")}
          onClick={goBack}
          disabled={sending}
          // 第一頁沒有上一頁；修改邀請時的確認頁由外層的「取消修改」負責
          className={(index === 0 && !fromReview) || (edit && step === "review") ? `${c.barBack} ${c.barHidden}` : c.barBack}
        >
          <span aria-hidden="true">‹</span>
        </button>
        <p className={c.barTitle} aria-live="off">
          {brand}
          {!edit && !fromReview && flowSteps.includes(step) && (
            <span key={step} className={`${c.barSub} ${c.barSwap}`}>
              {tc("progress", { step: flowSteps.indexOf(step) + 1, total: flowSteps.length })}
            </span>
          )}
        </p>
        <span aria-hidden="true" />
      </header>
      <div ref={bodyRef} key={step} className={c.body} data-dir={dir} data-quick={fromReview || dir === -1} tabIndex={-1} aria-labelledby={qid} aria-live="polite">
        <Stamp locale={pageLocale} />
        {body}
        {stepErrors.map((code) => (
          <Bot key={code} tone="error">
            {t(`errors.${code}`)}
          </Bot>
        ))}
        {localError && <Bot tone="error">{localError}</Bot>}
      </div>
      <div className={c.foot}>{foot}</div>
    </section>
  );
}


function CreatedChat({
  created,
  brand,
  avatar,
  bodyRef,
  onAnother,
}: {
  created: Created;
  brand: string;
  avatar: string;
  bodyRef: RefObject<HTMLDivElement | null>;
  onAnother: () => void;
}) {
  const t = useTranslations("created");
  const tc = useTranslations("form.chat");
  const tf = useTranslations("form");
  const [origin, setOrigin] = useState("");
  const [canShare, setCanShare] = useState(false);

  useEffect(() => {
    // window 只在瀏覽器端存在
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setOrigin(window.location.origin);
    setCanShare(typeof navigator.share === "function");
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
    <section className={c.chat} aria-labelledby="chat-title">
      <h2 id="chat-title" className="sr-only">
        {t("title")}
      </h2>
      <header className={c.bar}>
        <span className={c.barBack} aria-hidden="true" />
        <p className={c.barTitle}>{brand}</p>
        <span aria-hidden="true" />
      </header>
      <div ref={bodyRef} className={c.body} tabIndex={-1} aria-live="polite">
        <Me avatar={avatar}>{tf("submit")}</Me>
        <Bot delay={200}>{tc("createdAsk", { to: created.to })}</Bot>
        <Bot delay={400} wide>
          <div className={c.cardBody}>
            {/* 最常做的事只放一顆大按鈕：能叫出系統分享就分享，不能就直接複製 */}
            <button type="button" className={c.bigBtn} onClick={sendLink}>
              <Swap active={copied} off={t("sendTo", { to: created.to })} on={t("copiedFor", { to: created.to })} />
            </button>
            <p ref={linkRef} className={c.linkText}>{shareUrl}</p>
            <div className={c.buttonRow}>
              <a className="btn" href={`https://line.me/R/share?text=${encodeURIComponent(`${shareText}\n${shareUrl}`)}`} target="_blank" rel="noreferrer">
                {t("shareLine")}
              </a>
              <a className="btn" href={`${shareUrl}?preview=1`} target="_blank" rel="noreferrer">
                {t("preview")}
              </a>
            </div>
          </div>
        </Bot>
        <Bot delay={600}>{tc("adminAsk", { to: created.to })}</Bot>
        <Bot delay={800} wide>
          <div className={c.cardBody}>
            <CopyField id="admin-url" label={t("adminLabel")} value={adminUrl} />
            <p className={c.warn}>{t("adminWarn", { to: created.to })}</p>
            <div className={c.buttonRow}>
              <a className="btn" href={adminUrl}>
                {t("openAdmin")}
              </a>
            </div>
          </div>
        </Bot>
      </div>
      <div className={c.foot}>
        <div className={c.quick}>
          <button type="button" className={c.qr} onClick={onAnother}>
            {t("another")}
          </button>
        </div>
      </div>
    </section>
  );
}
