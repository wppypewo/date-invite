import type { Locale } from "@/i18n/routing";

/** 發起人沒填時使用的預設內容；「不要」台詞 5 句，對方按幾下就能玩到按鈕躲開 */
export const DEFAULTS: Record<
  Locale,
  { question: string; noLines: string[]; foods: string[]; activities: string[] }
> = {
  "zh-TW": {
    question: "這週末，要不要跟我去約會？",
    noLines: ["真的嗎？", "再想一下嘛", "我會難過喔", "拜託拜託", "最後一次機會"],
    foods: ["🍜 拉麵", "🍲 火鍋", "🍝 義大利麵", "🥩 燒肉", "🥞 早午餐", "🍰 甜點店"],
    activities: ["🎬 看電影", "🚶 散步聊天", "🖼️ 看展覽", "🌃 看夜景", "🎲 桌遊", "🛍️ 逛市集"],
  },
  "zh-CN": {
    question: "这周末，要不要跟我去约会？",
    noLines: ["真的吗？", "再想一下嘛", "我会难过哦", "拜托拜托", "最后一次机会"],
    foods: ["🍜 拉面", "🍲 火锅", "🍝 意大利面", "🥩 烤肉", "🥞 早午餐", "🍰 甜品店"],
    activities: ["🎬 看电影", "🚶 散步聊天", "🖼️ 看展览", "🌃 看夜景", "🎲 桌游", "🛍️ 逛市集"],
  },
  en: {
    question: "Would you go on a date with me this weekend?",
    noLines: ["Are you sure?", "Think again?", "That hurts a little", "Pretty please", "Last chance"],
    foods: ["🍜 Ramen", "🍲 Hot pot", "🍝 Pasta", "🥩 Korean BBQ", "🥞 Brunch", "🍰 Dessert café"],
    activities: ["🎬 Movie", "🚶 Long walk", "🖼️ Exhibition", "🌃 City lights", "🎲 Board games", "🛍️ Night market"],
  },
};

/** 語氣預設：換掉問句和「不要」的台詞；sweet 與 DEFAULTS 相同 */
export const TONES = ["sweet", "funny", "direct"] as const;
export type Tone = (typeof TONES)[number];

export const TONE_PRESETS: Record<Locale, Record<Tone, { question: string; noLines: string[] }>> = {
  "zh-TW": {
    sweet: { question: DEFAULTS["zh-TW"].question, noLines: DEFAULTS["zh-TW"].noLines },
    funny: {
      question: "我發現一個 bug：我們還沒約過會。要幫我修嗎？",
      noLines: ["系統偵測到手滑", "這顆按鈕壞了", "客服表示不接受", "再按我就哭給你看", "按鈕已下班"],
    },
    direct: {
      question: "我喜歡你。這週末一起吃飯好嗎？",
      noLines: ["好，那下週呢？", "我是認真的", "一頓飯就好", "我請客", "最後問一次"],
    },
  },
  "zh-CN": {
    sweet: { question: DEFAULTS["zh-CN"].question, noLines: DEFAULTS["zh-CN"].noLines },
    funny: {
      question: "我发现一个 bug：我们还没约过会。要帮我修吗？",
      noLines: ["系统检测到手滑", "这个按钮坏了", "客服表示不接受", "再按我就哭给你看", "按钮已下班"],
    },
    direct: {
      question: "我喜欢你。这周末一起吃饭好吗？",
      noLines: ["好，那下周呢？", "我是认真的", "一顿饭就好", "我请客", "最后问一次"],
    },
  },
  en: {
    sweet: { question: DEFAULTS.en.question, noLines: DEFAULTS.en.noLines },
    funny: {
      question: "Bug report: we haven't had a date yet. Help me fix it?",
      noLines: ["Pretty sure that was a typo", "This button is broken", "Customer service says no", "I'm going to cry", "Button has left the chat"],
    },
    direct: {
      question: "I like you. Dinner with me this weekend?",
      noLines: ["Okay, next week then?", "I mean it", "Just one dinner", "My treat", "Asking one last time"],
    },
  },
};
