import { VAD_WINDOW } from './vad.js';

export interface SegmenterOptions {
  /** 話し始めと判定する確率 */
  startThreshold: number;
  /** 話し終わりの判定に使う確率（これを下回る窓が続いたら終わり） */
  endThreshold: number;
  /** 終端の無音（ms）。仕様では700〜1,000ms */
  endSilenceMs: number;
  /** これより短い区間は捨てる（ms） */
  minSpeechMs: number;
  /** 区間の前に付ける音（ms） */
  preRollMs: number;
  /** 区間の最大の長さ（ms）。超えたら区切る */
  maxSpeechMs: number;
}

export const DEFAULT_SEGMENTER: SegmenterOptions = {
  startThreshold: 0.5,
  endThreshold: 0.35,
  endSilenceMs: 800,
  minSpeechMs: 250,
  preRollMs: 300,
  maxSpeechMs: 15000,
};

export type SegmentEvent =
  | { type: 'start'; atMs: number }
  | { type: 'end'; atMs: number; samples: Float32Array; durationMs: number }
  | { type: 'discard'; atMs: number };

const WINDOW_MS = (VAD_WINDOW / 16000) * 1000;

/**
 * 窓ごとの確率から発話区間を切り出す（モデルに依存しない状態機械）。
 * 渡した窓は Segmenter のものになり、使い終わると音を残さないようゼロで埋める。
 */
export class Segmenter {
  readonly opts: SegmenterOptions;
  private inSpeech = false;
  private silenceMs = 0;
  private speechMs = 0;
  private elapsedMs = 0;
  private buffer: Float32Array[] = [];
  private preRoll: Float32Array[] = [];

  constructor(opts: Partial<SegmenterOptions> = {}) {
    this.opts = { ...DEFAULT_SEGMENTER, ...opts };
  }

  get speaking(): boolean {
    return this.inSpeech;
  }

  reset(): void {
    for (const w of [...this.buffer, ...this.preRoll]) w.fill(0);
    this.inSpeech = false;
    this.silenceMs = 0;
    this.speechMs = 0;
    this.elapsedMs = 0;
    this.buffer = [];
    this.preRoll = [];
  }

  /** 1窓ぶんの音と確率を渡す。区間の始まり・終わりがあれば返す */
  push(window: Float32Array, prob: number): SegmentEvent[] {
    const events: SegmentEvent[] = [];
    this.elapsedMs += WINDOW_MS;
    const maxPre = Math.ceil(this.opts.preRollMs / WINDOW_MS);
    if (!this.inSpeech) {
      if (prob >= this.opts.startThreshold) {
        this.inSpeech = true;
        this.silenceMs = 0;
        this.speechMs = WINDOW_MS;
        this.buffer = [...this.preRoll, window];
        this.preRoll = [];
        events.push({ type: 'start', atMs: this.elapsedMs });
      } else {
        this.preRoll.push(window);
        if (this.preRoll.length > maxPre) this.preRoll.shift()?.fill(0);
      }
      return events;
    }
    this.buffer.push(window);
    this.speechMs += WINDOW_MS;
    this.silenceMs = prob < this.opts.endThreshold ? this.silenceMs + WINDOW_MS : 0;
    if (this.silenceMs >= this.opts.endSilenceMs || this.speechMs >= this.opts.maxSpeechMs) {
      events.push(this.finish());
    }
    return events;
  }

  /** 聞き取りの終了などで、途中の区間を締める */
  flush(): SegmentEvent[] {
    return this.inSpeech ? [this.finish()] : [];
  }

  private finish(): SegmentEvent {
    const voicedMs = this.speechMs - this.silenceMs;
    const total = this.buffer.reduce((n, b) => n + b.length, 0);
    const samples = new Float32Array(total);
    let o = 0;
    for (const b of this.buffer) {
      samples.set(b, o);
      o += b.length;
      b.fill(0);
    }
    this.inSpeech = false;
    this.buffer = [];
    this.silenceMs = 0;
    this.speechMs = 0;
    if (voicedMs < this.opts.minSpeechMs) {
      samples.fill(0);
      return { type: 'discard', atMs: this.elapsedMs };
    }
    return { type: 'end', atMs: this.elapsedMs, samples, durationMs: (total / 16000) * 1000 };
  }
}
