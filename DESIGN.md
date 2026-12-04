---
name: 小信封
description: 一台拍貼機形狀的約會邀請：一題一個機台畫面，最後印出一條約會貼紙。
colors:
  field-pink: "#ff3ea5"
  pink-deep: "#e6007e"
  pink-lip: "#a3005a"
  pink-soft: "#ffe1f1"
  field-blue: "#2e6bff"
  blue-lip: "#1236a0"
  field-lemon: "#f4ff3a"
  lemon-lip: "#b3bd00"
  ink: "#1a1033"
  ink-soft: "#4d3d6b"
  paper: "#fff0f8"
  card: "#ffffff"
  card-lip: "#e3d3ee"
  line-soft: "#eadcf2"
  danger: "#d7002f"
  dark-paper: "#150b26"
  dark-card: "#241838"
  dark-ink: "#fff2fb"
  dark-field-pink: "#4d0f3d"
  dark-field-blue: "#102470"
typography:
  display:
    fontFamily: "Chiron GoRound TC, PingFang TC, PingFang SC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "clamp(2.3rem, 10vw, 4rem)"
    fontWeight: 900
    lineHeight: 1.18
    letterSpacing: "-0.01em"
  headline:
    fontFamily: "Chiron GoRound TC, PingFang TC, PingFang SC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "clamp(30px, 8.4vw, 42px)"
    fontWeight: 900
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  title:
    fontFamily: "Chiron GoRound TC, PingFang TC, PingFang SC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "20px"
    fontWeight: 800
    lineHeight: 1.3
  body:
    fontFamily: "Chiron GoRound TC, PingFang TC, PingFang SC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "18px"
    fontWeight: 500
    lineHeight: 1.6
  label:
    fontFamily: "Chiron GoRound TC, PingFang TC, PingFang SC, Microsoft JhengHei, system-ui, sans-serif"
    fontSize: "15px"
    fontWeight: 800
    lineHeight: 1.3
rounded:
  photo: "12px"
  field: "16px"
  tile: "22px"
  card: "28px"
  booth: "36px"
  pill: "999px"
spacing:
  xs: "4px"
  sm: "8px"
  row: "10px"
  md: "12px"
  lg: "16px"
  stage: "18px"
  xl: "24px"
  2xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.pink-deep}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "56px"
  button-secondary:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 22px"
    height: "56px"
  button-selected:
    backgroundColor: "{colors.field-lemon}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
  button-disabled:
    backgroundColor: "{colors.card-lip}"
    textColor: "{colors.ink-soft}"
    rounded: "{rounded.pill}"
  button-big:
    backgroundColor: "{colors.pink-deep}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    padding: "0 24px"
    height: "70px"
    width: "100%"
  button-yes:
    backgroundColor: "{colors.pink-deep}"
    textColor: "{colors.card}"
    rounded: "{rounded.pill}"
    height: "80px"
  button-no:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "64px"
  hud-button:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    size: "48px"
  option-tile:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    typography: "{typography.title}"
    rounded: "{rounded.tile}"
    padding: "14px 12px"
    height: "124px"
  option-tile-selected:
    backgroundColor: "{colors.field-lemon}"
    textColor: "{colors.ink}"
    rounded: "{rounded.tile}"
  input-booth:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    padding: "0 20px"
    height: "60px"
  input-form:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.field}"
    padding: "0.55em 0.9em"
    height: "52px"
  sticker-card:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.card}"
    padding: "16px"
  chip:
    backgroundColor: "{colors.card}"
    textColor: "{colors.ink}"
    rounded: "{rounded.pill}"
    height: "52px"
  tag:
    backgroundColor: "{colors.pink-soft}"
    textColor: "{colors.pink-deep}"
    rounded: "{rounded.pill}"
    padding: "0 10px"
  error-sticker:
    backgroundColor: "{colors.danger}"
    textColor: "{colors.card}"
    rounded: "{rounded.field}"
    padding: "12px 16px"
---

# Design System: 小信封

## Overview

**Creative North Star: "街角的拍貼機"**

整個邀請是一台拍貼機。每一題是一個機台畫面：螢光色場地鋪滿整個手機、上面撒白色網點，題目用加了粗白邊的圓體大字壓在場地上，選項是白色貼紙卡，主要動作是底下有一圈厚度的街機按鈕。收信人一路只按大按鈕；說好之後倒數 3‧2‧1、喀嚓閃白，最後一條約會貼紙從出紙口印出來。

以下方向契約（`src/app/globals.css` 檔頭）原文照錄，是這個系統的出發點：

> THESIS：約會本來就會去拍大頭貼。整個邀請是一台拍貼機：一題一個機台畫面，最後印出一條約會貼紙；不做聊天框、不做粉紅告白頁。
> OWN-WORLD：螢光粉／電光藍／檸檬黃滿版場地＋白色網點；白色貼紙卡；粗圓體大字加白邊；街機按鈕（底下有一圈厚度，按下整顆陷下去）；OK 印章、星星閃粉、3‧2‧1 喀嚓。
> STORY：收信人一路只要點大按鈕；按「不要」會被台詞貼紙攔住、按鈕逃跑；說好就倒數拍照，最後貼紙條從出紙口印出來。
> FIRST VIEWPORT：手機滿版機台。上方：返回、還剩幾題的底片格、喇叭；中間：大字問題壓在彩色場地上；下方：兩三顆巨型按鈕，主要動作在拇指範圍。
> FORM：自選方向卡（IMPECCABLE'S PICK），code-led。

密度低：一個畫面一個問題，字大、按鈕大，主要動作放在下方拇指範圍。建置結果和契約一致，只有兩處落差：深色模式的檸檬場地目前是紫色（見 Colors），以及確認貼紙條上沒有手寫字（見 Typography）。契約明確拒絕的兩種樣子是聊天框和粉紅告白頁。

**Key Characteristics:**
- 三種螢光場地色（粉、藍、檸檬）依步驟輪替，鋪滿整個機台
- 場地上一律有網點（22px 格、2.4px 圓點；粉場地白點、藍場地深藍點、檸檬場地粉點）
- 題目字：粗圓體 900 字重，外包 0.22em 白邊
- 白色貼紙卡放內容，街機按鈕放動作；只有按鈕有厚度
- 正面回饋用會過衝的彈簧曲線，加上四角星噴發
- 觸控目標至少 48px，焦點框一律深墨色

## Colors

場地用三種高彩度螢光色輪替，內容放在白色貼紙上，文字用帶紫的深墨色；整個系統靠「彩色場地＋白貼紙」的對比撐起來。

### Primary
- **螢光粉場地** (field-pink)：預設場地色，也是頁面網點的底色來源（`--pink`）。第一題、拆信、完成頁都在粉色場地上。
- **深桃紅** (pink-deep)：主要動作的按鈕底色（產生連結、好、送出）、OK 印章、倒數數字、首頁標題裡那張重點貼紙。是全站唯一的「去按這裡」顏色。
- **桃紅厚度** (pink-lip)：深桃紅按鈕底下那一圈厚度。只出現在按鈕的厚度上。
- **淡粉** (pink-soft)：語氣標籤底色、膠囊上的刪除鈕、確認清單的按壓底色。

### Secondary
- **電光藍場地** (field-blue)：第二種場地色。藍場地上的字改白色（`--on-field: #ffffff`），網點改深藍 `rgba(8, 24, 110, 0.32)`：白點會把底色提亮，白字對比會掉到 3.2。
- **藍厚度** (blue-lip)：藍色系元件的厚度色。

### Tertiary
- **檸檬黃場地** (field-lemon)：第三種場地色，同時是「選中」的顏色：選中的選項卡、選中的膠囊按鈕、目前這一格底片、文字反白。檸檬場地上的網點是粉色 `rgba(255, 62, 165, 0.24)`。
- **檸檬厚度** (lemon-lip)：選中狀態按鈕的厚度色。

### Neutral
- **葡萄墨** (ink)：全站文字色、焦點框、計數字的粗描邊、出紙口。在黃色和白色上固定用這個值，不隨深色模式翻轉（`#1a1033` 直接寫死在選中狀態上）。
- **淡墨** (ink-soft)：次要文字、說明、標籤。放在粉色場地上時對比不夠，首頁場地區把 `--ink-soft` 改成 `--on-field`。
- **粉白紙** (paper)：機台以外的頁面底色，上面撒 24px 格的淡粉網點。
- **貼紙白** (card)：貼紙卡、選項卡、次要按鈕、機台外框。
- **貼紙厚度** (card-lip)：白色按鈕的厚度色，也是停用按鈕的底色。
- **虛線** (line-soft)：清單項目之間的 2px 虛線、表單輸入框邊框。
- **警示紅** (danger)：錯誤貼紙底色，搭配白邊和白字。

### 深色模式
晚上的機台：頁面底換成 dark-paper，貼紙換成 dark-card，文字翻成 dark-ink；粉場地換成 dark-field-pink、藍場地換成 dark-field-blue，網點改成同色系的淡光點。主要按鈕維持深桃紅。題目字在深色下反過來：淺字（`#fff2fb`）配深紫邊（`#1a0b2b`）。

### Named Rules
**The 三色輪替 Rule.** 每個步驟固定指定一種場地色（`data-field="pink" | "blue" | "lemon"`），相鄰步驟不同色；換色用 `--dur-3` 的 `--ease-out` 過渡。新步驟要在既有輪替表（`FIELD`）裡排一個顏色，不新增第四種場地色。

**The 一個桃紅 Rule.** 深桃紅只給「主要動作」和「正面確認」（OK 章、好、倒數數字）。一個畫面上最多一顆深桃紅大按鈕。

**The 選中是檸檬 Rule.** 任何「已選」狀態都是檸檬黃底、深墨粗框、檸檬厚度；不用桃紅或藍色表示選中。

## Typography

**Display Font:** Chiron GoRound TC（由 `next/font/google` 載入為 `--font-round`），後備 PingFang TC、PingFang SC、Microsoft JhengHei、system-ui
**Body Font:** 同一個字族
**Label/Mono Font:** 無另外的字族；數字用 `font-variant-numeric: tabular-nums`

**Character:** 全站只有一個粗圓體，靠字重（500 到 900）和白色描邊分出層級。圓角筆畫配上白邊，看起來像拍貼機印出來的貼紙字。

### Hierarchy
- **Display** (900, clamp(2.3rem, 10vw, 4rem), 1.18)：首頁 hero 大標。其中重點字做成一張深桃紅貼紙（白色 4px 邊、轉 -2°），進頁時「啪」地貼上。
- **Headline** (900, clamp(30px, 8.4vw, 42px), 1.2)：機台裡每一題的題目。一律加白邊（`-webkit-text-stroke: 0.22em` 加 `paint-order: stroke fill`）。小機台裡固定 28px。
- **Title** (800, 20px, 1.3)：選項卡文字；同級還有膠囊按鈕 19px／800、卡片標題 19px／900、台詞貼紙 22px／900。
- **Body** (500, 18px, 1.6)：頁面內文。機台裡的提示貼紙是 17px／700。
- **Label** (800, 15px, 1.3)：機台上方的機台名稱、確認清單的欄名；語氣標籤 14px／900。

按鈕字比內文重：一般 1.05rem／700，膠囊 19px／800，大按鈕 24px／900，「好」32px／900。倒數數字 150px／900，白字配 12px 深墨描邊。

### Named Rules
**The 白邊大字 Rule.** 壓在場地色上的大字（題目、倒數、喀嚓、貼紙條標題）一定有描邊，描邊畫在字的下面（`paint-order: stroke fill`）。放在白色貼紙上的字不加描邊。

**The 中文不斷詞 Rule.** 題目用 `Words` 元件以 `Intl.Segmenter` 切詞，每個詞（8 字以內）包不換行的 span，換行只落在詞與詞之間。

## Layout

機台是三列格線：上方 hud（返回、底片格、喇叭；欄寬 52px／1fr／52px）、中間可捲動的 stage、下方 foot 放大按鈕。stage 內容靠上，頂部留 `clamp(8px, 6dvh, 56px)` 的空間，左右 18px；選項用 `margin-top: auto` 推到下方拇指範圍。foot 左右 16px，底部加 `env(safe-area-inset-bottom)`。

機台有三種尺寸：
- **收信（full）**：手機滿版 `100dvh`；640px 以上變成一台 440px 寬的直立機台，外加 8px 白框、44px 圓角。
- **建立（embedded）**：最寬 520px、高 `min(88dvh, 780px)`、6px 白框；639px 以下跟收信一樣滿版、去掉外框。
- **示範（mini）**：首頁右側 400×500 的小機台。

首頁容器最寬 1120px、左右 16px；900px 以上 hero 改左右兩欄（1.05fr／1fr）。359px 以下的窄螢幕會把日期、時間、送出重新排列，避免按鈕被擠出畫面。

間距常用 8、10、12、16px：按鈕列與膠囊之間 10px，選項卡之間 12px，stage 區塊之間 16px。

### Named Rules
**The 拇指區 Rule.** 主要動作放在畫面下半部：選項推到 stage 底部，大按鈕放 foot。題目留在上方不動，新加的貼紙往下長，標題不跳位。

## Elevation & Depth

兩種深度並用，各管一件事。按鈕用「實心厚度」：一圈不模糊的底部位移陰影（`0 Npx 0 var(--lip)`），表示這東西可以按；按下時整顆往下陷、厚度歸零。貼紙卡、提示、台詞、照片用柔和的懸浮陰影 `--lift`，表示它是貼在場地上的紙。場地本身是平的，靠網點和顏色區分。

### Shadow Vocabulary
- **貼紙懸浮** (`--lift: 0 18px 36px -16px rgba(122, 0, 70, 0.45)`；深色 `0 18px 36px -14px rgba(0, 0, 0, 0.7)`)：貼紙卡、台詞貼紙、照片、機台外框。
- **小貼紙** (`0 8px 16px -10px rgba(26, 16, 51, 0.45)`)：提示貼紙、膠囊、倒數格。
- **按鈕厚度** (`0 5px 0 var(--lip), 0 12px 18px -10px rgba(26, 16, 51, 0.4)`)：一般按鈕 5px、小按鈕與 hud 4px、選項卡與「好」6～7px、大按鈕 7px。懸停時上浮 2px、厚度加 2px；按下 40ms 陷到底。

### Named Rules
**The 只有按鈕有厚度 Rule.** 實心底部厚度只給真的能按的東西（按鈕、選項卡、hud 圓鈕、品牌標記、信封）。貼紙卡、提示、標籤、錯誤訊息不加厚度，只用柔和陰影或不加陰影。看到厚度就代表能按。

## Shapes

全部是圓角，沒有直角：貼紙卡 28px、選項卡 22px、台詞貼紙 22px、錯誤貼紙 18px、輸入框 16px、照片相框 12px；所有按鈕、膠囊、標籤、文字輸入列都是完整膠囊（999px）；hud 按鈕、OK 章、刪除鈕是正圓。

貼紙會歪一點：提示貼紙 -1.2°、台詞貼紙 -2°（可用 `--r` 換）、照片 -3°、OK 章 -14°、首頁重點字 -2°。白色粗邊（3～4px）包住按鈕、選項卡、OK 章、照片、錯誤貼紙，讓它們在任何場地色上都像撕下來的貼紙。裝飾圖形只有一種：四角星（同一條 path 用在閃粉、底片格、噴發特效、貼紙條）。

## Components

### Buttons
街機按鈕：膠囊形、白色 3px 邊、上半部一層白色漸層高光、底下一圈厚度。
- **Shape:** 完整膠囊（999px）。
- **Primary:** 深桃紅底、白字、桃紅厚度；高 56px（機台內）或 52px（頁面上）。
- **Big:** 機台的最後一步（產生連結、就這樣約定了）：滿寬、高 70px、4px 白邊、24px／900。
- **好／不要:** 「好」80px 高、32px 字，對方每按一次「不要」就放大（`--yes-scale`，最多 1.6 倍）；「不要」64px 高、白底，會縮小、換位置或逃跑，縮小時用 `::before` 把可按範圍撐回 48px。
- **Hover / Focus:** 懸停上浮 2px（只在 `hover: hover` 裝置）；按下 40ms 陷下去、厚度歸零；焦點框 4px 深墨、外推 3px。
- **Selected:** 檸檬黃底、深墨 3px 框、檸檬厚度。
- **Disabled:** 厚度拿掉、底色換成 card-lip、字換成 ink-soft。
- **Text button:** 無底色的底線連結樣式，淡墨色，最小高度 48px。

### Option Tiles
- **Style:** 白底、白邊（深色模式邊色同卡片）、22px 圓角、最小高 124px；兩欄格線，長選項（時段、語氣句）改一欄、字靠左、最小高 84px。
- **State:** 選中時變檸檬黃、深墨框，右上角蓋一個深桃紅 OK 章（48px 圓、白邊、-14°），章用 `--ease-spring` 從 2.2 倍蓋下來。
- **進場:** 依序彈出，每張延遲 45ms（`calc(var(--i) * 45ms + 120ms)`）。

### Chips
- **Style:** 白底膠囊、52px 高、18px／800，右側一顆 48px 淡粉圓形刪除鈕。
- **State:** 新加入的膠囊從 0.4 倍、轉 -8° 彈進來；移除時原地留一個複製品淡出縮小（`ghostOut`），其餘膠囊用 FLIP 滑到新位置。
- **Tag:** 句子前的小標籤，淡粉底、深桃紅字、14px／900。

### Cards / Containers
- **Corner Style:** 28px。
- **Background:** card。
- **Shadow Strategy:** `--lift`（見 Elevation & Depth），不加厚度。
- **Border:** 無；清單項目之間用 2px line-soft 虛線分隔。
- **Internal Padding:** 16px（機台內）、20px（首頁清單卡）。

### Inputs / Fields
- **Style:** 機台內是白底膠囊輸入列（60px 高、3px 白邊、19px／700、內側 3px 淡陰影）；頁面表單是 52px 高、16px 圓角、3px line-soft 邊框。字級至少 16px，避免 iOS 聚焦時放大。
- **Focus:** 邊框換色（機台內換藍、表單換粉），游標色深桃紅。
- **Error:** 錯誤訊息是一張警示紅貼紙（白邊、白字、18px 圓角），出現時左右抖一下（360ms）。

### Navigation
- **機台 hud:** 左返回、右喇叭，都是 48px 白色圓鈕帶 4px 厚度；沒有上一頁時淡出縮小，不瞬間消失。中間是機台名稱（15px／800）和底片格。
- **底片格:** 一題一格（16×20px、5px 圓角）：答完的白底蓋粉色四角星，目前這格檸檬黃配深墨框並彈一下，還沒到的半透明空框。
- **頁首:** 品牌標記是 40px 深桃紅圓形愛心貼紙（白邊、-8°、桃紅厚度），懸停時轉正放大；語言切換是 44px 膠囊，目前語言白底。

### 拍貼機時刻（招牌元件）
- **3‧2‧1 喀嚓:** 數字每 240ms 換一個，150px 白字深墨邊；720ms 時全畫面閃白 420ms，同時「喀嚓」以 64px 深桃紅字、白邊、-8° 彈出。
- **出紙口與貼紙條:** 深墨色膠囊出紙口（22px 高、4px 白邊），貼紙條從裡面往下印出（1400ms，`cubic-bezier(0.3, 0.7, 0.35, 1)`）。貼紙條是 1080×1620 的 canvas 圖（`summaryCard.ts`），用同一組場地色、網點、白貼紙和四角星。
- **台詞貼紙:** 對方按「不要」時跳出的白色貼紙（22px／900、-2°、底下一個指向按鈕的小尾巴），每換一句就重新彈一次；說好之後換成檸檬黃。
- **星星噴發:** 選中選項、說好、產生連結時，從按鈕中心噴出 8～12 顆四角星（粉、藍、檸檬、白輪流，深墨細邊），時長 `--dur-4` + 160ms。
- **閃粉:** 場地角落 5 顆四角星，各自延遲後閃一來一回就停（5 秒內結束）。

### 動效
四條曲線、四檔時長定義在 `:root`，JS（`src/lib/motion.ts`）讀同一組變數：
- `--ease-out` 進場、位移、換頁；`--ease-in` 退場；`--ease-spring` 正面回饋；`--ease-inout` 原地來回。
- `--dur-1`（120ms）按壓、懸停、顏色；`--dur-2`（200ms）小元件出現消失、換字、章；`--dur-3`（320ms）卡片、換頁、移動；`--dur-4`（560ms）拆信、喀嚓、印貼紙。
- 按下的瞬間固定 40ms。

**The 彈簧給好消息 Rule.** `--ease-spring` 只用在正面回饋：OK 章、加入膠囊、「好」變大、貼紙彈出、選中的底片格。退場、錯誤、換頁不用彈簧。

**The 動效可關 Rule.** CSS 動畫在「減少動態效果」下全部縮成 0.01ms；JS 動畫（FLIP、殘影、星星噴發）先呼叫 `reduceMotion()`，開著就不做。自動播放的動畫 5 秒內結束。

## Do's and Don'ts

### Do:
- **Do** 每個機台步驟指定一種場地色（粉、藍、檸檬），並在場地上鋪 22px 格的網點。
- **Do** 壓在場地上的大字加白邊（0.22em，`paint-order: stroke fill`），用 900 字重。
- **Do** 能按的東西做成街機按鈕：白邊、膠囊、底部實心厚度，按下 40ms 陷到底。
- **Do** 觸控目標至少 48px；會縮小的按鈕用偽元素把可按範圍撐回 48px。
- **Do** 焦點框一律 `4px solid var(--ink)`、外推 3px：粉、藍、黃三種場地上都在 3:1 以上。
- **Do** 選中狀態用檸檬黃底加深墨框；正面確認蓋深桃紅 OK 章。
- **Do** 時長與曲線只用 `--dur-*`、`--ease-*`，JS 用 `dur()`、`ease()` 讀，不另外寫數字。
- **Do** 東西移除時留殘影淡出（`ghostOut`），移位時用 FLIP 滑過去。

### Don't:
- **Don't** 做成聊天框或粉紅告白頁（方向契約明確拒絕）。
- **Don't** 給貼紙卡、提示、標籤、錯誤訊息加實心厚度；厚度只屬於按鈕。
- **Don't** 用藍色當焦點框：藍框在藍色場地上看不見。
- **Don't** 在藍色場地上用白色網點配白字（對比掉到 3.2）；藍場地網點用深藍。
- **Don't** 在退場、錯誤或換頁上用 `--ease-spring`。
- **Don't** 新增第四種場地色或第二種主要動作色。
- **Don't** 讓裝飾性閃粉一直閃：每顆閃一來一回就停，全部在 5 秒內結束。
