"use client";

/**
 * 音效與背景音樂：全部用 Web Audio 即時合成，不載入任何音檔，也沒有版權問題。
 * 瀏覽器規定要使用者點擊後才能發聲，所以第一次呼叫 unlock() 要放在點擊事件裡。
 */

export type SoundName = "pop" | "paper" | "boing" | "chime" | "tada";

// C 大調五聲音階的音樂盒旋律（MIDI 音高，0 = 休止）
const MELODY = [72, 0, 76, 79, 81, 0, 79, 76, 74, 0, 76, 72, 74, 0, 0, 0, 72, 0, 76, 79, 84, 0, 81, 79, 76, 0, 74, 76, 72, 0, 0, 0];
const BASS = [48, 0, 0, 0, 55, 0, 0, 0, 57, 0, 0, 0, 53, 0, 0, 0, 48, 0, 0, 0, 55, 0, 0, 0, 53, 0, 0, 0, 48, 0, 0, 0];
const STEP_SECONDS = 0.3;

function midiToHz(note: number) {
  return 440 * 2 ** ((note - 69) / 12);
}

class AudioEngine {
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicGain: GainNode | null = null;
  private timer: number | null = null;
  private nextTime = 0;
  private step = 0;
  muted = false;

  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctor = window.AudioContext ?? (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
      if (!Ctor) return;
      this.ctx = new Ctor();
      this.master = this.ctx.createGain();
      this.master.gain.value = this.muted ? 0 : 0.8;
      this.master.connect(this.ctx.destination);
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
  }

  setMuted(muted: boolean) {
    this.muted = muted;
    if (this.master && this.ctx) this.master.gain.setTargetAtTime(muted ? 0 : 0.8, this.ctx.currentTime, 0.05);
  }

  private tone(freq: number, start: number, duration: number, type: OscillatorType, volume: number, target: AudioNode, glideTo?: number) {
    const ctx = this.ctx!;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, start);
    if (glideTo) osc.frequency.exponentialRampToValueAtTime(glideTo, start + duration);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(volume, start + 0.01);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + duration);
    osc.connect(gain).connect(target);
    osc.start(start);
    osc.stop(start + duration + 0.05);
  }

  play(name: SoundName) {
    this.unlock();
    if (!this.ctx || !this.master) return;
    const t = this.ctx.currentTime;
    const out = this.master;
    switch (name) {
      case "pop":
        this.tone(620, t, 0.12, "sine", 0.25, out, 980);
        break;
      case "boing":
        this.tone(300, t, 0.35, "triangle", 0.3, out, 120);
        break;
      case "chime":
        [76, 79, 84].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.09, 0.6, "sine", 0.22, out));
        break;
      case "tada":
        [72, 76, 79, 84, 88].forEach((n, i) => this.tone(midiToHz(n), t + i * 0.08, 0.9, "triangle", 0.18, out));
        break;
      case "paper": {
        // 白噪音經過帶通濾波，像撕開信封
        const ctx = this.ctx;
        const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.35), ctx.sampleRate);
        const data = buffer.getChannelData(0);
        for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
        const src = ctx.createBufferSource();
        const filter = ctx.createBiquadFilter();
        const gain = ctx.createGain();
        filter.type = "bandpass";
        filter.frequency.value = 2400;
        filter.Q.value = 0.8;
        gain.gain.value = 0.35;
        src.buffer = buffer;
        src.connect(filter).connect(gain).connect(out);
        src.start(t);
        break;
      }
    }
  }

  startMusic() {
    this.unlock();
    if (!this.ctx || !this.master || this.timer !== null) return;
    this.musicGain = this.ctx.createGain();
    this.musicGain.gain.value = 0.13;
    this.musicGain.connect(this.master);
    this.nextTime = this.ctx.currentTime + 0.1;
    this.step = 0;
    // 提前 0.5 秒排程，避免分頁切換造成斷拍
    this.timer = window.setInterval(() => {
      const ctx = this.ctx!;
      while (this.nextTime < ctx.currentTime + 0.5) {
        const i = this.step % MELODY.length;
        if (MELODY[i]) this.tone(midiToHz(MELODY[i]), this.nextTime, 0.9, "sine", 0.5, this.musicGain!);
        if (MELODY[i]) this.tone(midiToHz(MELODY[i] + 12), this.nextTime, 0.4, "triangle", 0.08, this.musicGain!);
        if (BASS[i]) this.tone(midiToHz(BASS[i]), this.nextTime, 1.1, "triangle", 0.3, this.musicGain!);
        this.nextTime += STEP_SECONDS;
        this.step += 1;
      }
    }, 120);
  }

  stopMusic() {
    if (this.timer !== null) window.clearInterval(this.timer);
    this.timer = null;
    if (this.musicGain && this.ctx) {
      this.musicGain.gain.setTargetAtTime(0, this.ctx.currentTime, 0.2);
      const gain = this.musicGain;
      window.setTimeout(() => gain.disconnect(), 1200);
    }
    this.musicGain = null;
  }
}

let engine: AudioEngine | null = null;

export function getAudio() {
  engine ??= new AudioEngine();
  return engine;
}
