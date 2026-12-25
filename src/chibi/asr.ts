import { load } from 'chibi-runtime/asr';
import { loadVerified } from '../shared/models.js';
import type { LoadModel } from '../shared/models.js';
import { CHIBI_ASR_VERSION, chibiModelFiles } from './models.js';

export { chibiAsrModels } from './models.js';
export type { LoadModel, ModelFile, ModelSource } from '../shared/models.js';

const SAMPLE_RATE = 16000;
/** chibi-asr が1回に読める長さ（秒）。 */
const MAX_SEC = 20;

export interface ChibiAsrResult {
  /** 聞き取れなければ空。 */
  readonly text: string;
  /** 読み（カタカナ）。 */
  readonly kana: string;
  /**
   * 0〜1。選んだ候補の点を、文字あたりの確率に直したもの（求められないときは 0）。
   * speech（ReazonSpeech）の信頼度とは目盛りが違うので、しきい値は使い回せない。
   */
  readonly confidence: number;
  /** 処理時間（ms） */
  readonly elapsedMs: number;
  /** 音声の長さ（秒） */
  readonly durationSec: number;
}

export interface ChibiUtterance {
  readonly text: string;
  readonly kana: string;
  /** `ChibiAsrResult` の confidence と同じ。 */
  readonly confidence: number;
  /** 聞き始めからの時刻。 */
  readonly startMs: number;
  readonly endMs: number;
}

export interface ChibiHeard {
  /** 今回の音で話し終わった分。 */
  readonly utterances: readonly ChibiUtterance[];
  /** 話している途中の文字。話していなければ空。 */
  readonly partial: string;
}

/** 1回の録音。音を届いた順に渡すと、間で区切って文字にする。 */
export interface ChibiListener {
  /** 長さは自由。 */
  push(samples: Float32Array): ChibiHeard;
  /** 録音の終わりに呼ぶ。残りを文字にして返す。この後は使えない。 */
  finish(): readonly ChibiUtterance[];
}

/** 音はどれも 16kHz・モノラル・[-1,1]。計算の間は呼んだスレッドが止まるので、Worker で使う。 */
export interface ChibiAsr {
  readonly modelVersion: string;
  /**
   * 1つの発話を文字にする。
   *
   * @throws {RangeError} 20秒より長いとき（`listen` を使う）
   */
  transcribe(samples: Float32Array): Promise<ChibiAsrResult>;
  /** マイクなど、続く音を文字にする。`pauseSec` は区切りとみなす無音の長さ（省くと0.6秒）。 */
  listen(options?: { readonly pauseSec?: number }): ChibiListener;
  release(): Promise<void>;
}

/** 候補1つ。[文字, 復号器の対数確率の和, CTC の対数確率の和, 記号の数, 出どころ] */
type Candidate = readonly [text: string, decoder: number, ctc: number, length: number, source: string];

interface Recognized {
  readonly sel: string;
  readonly ctc: string;
  readonly kana: string;
  readonly cands: readonly Candidate[];
}

interface Heard {
  readonly utterances: readonly (Recognized & { readonly start: number; readonly end: number })[];
  readonly partial: string;
}

/** chibi-asr を読み込む。`loadModel` は `chibiAsrModels` のファイルの中身を返す関数。 */
export async function loadChibiAsr({ loadModel }: { readonly loadModel: LoadModel }): Promise<ChibiAsr> {
  const recognizer = await load(await loadVerified(loadModel, chibiModelFiles.asr));
  const listeners = new Set<{ free(): void }>();
  let released = false;
  const check = () => {
    if (released) throw new Error('witcore: release の後は使えない');
  };

  return {
    modelVersion: CHIBI_ASR_VERSION,

    // eslint-disable-next-line @typescript-eslint/require-await -- speech の TransducerAsr と同じ形にそろえる
    async transcribe(samples) {
      check();
      const durationSec = samples.length / SAMPLE_RATE;
      if (durationSec > MAX_SEC) {
        throw new RangeError(`witcore: 1回に文字にできるのは${MAX_SEC}秒まで（${durationSec.toFixed(1)}秒）`);
      }
      const t0 = performance.now();
      const result = withPcm(samples, (pcm) => JSON.parse(recognizer.recognize(pcm)) as Recognized);
      return { ...textOf(result), elapsedMs: performance.now() - t0, durationSec };
    },

    listen({ pauseSec } = {}) {
      check();
      const listener = recognizer.listen(pauseSec);
      listeners.add(listener);
      const open = () => {
        check();
        if (!listeners.has(listener)) throw new Error('witcore: finish の後は使えない');
      };
      return {
        push(samples) {
          open();
          const heard = withPcm(samples, (pcm) => JSON.parse(listener.push(pcm)) as Heard);
          return { utterances: utterancesOf(heard), partial: heard.partial };
        },
        finish() {
          open();
          try {
            return utterancesOf(JSON.parse(listener.finish()) as Heard);
          } finally {
            listeners.delete(listener);
            listener.free();
          }
        },
      };
    },

    // eslint-disable-next-line @typescript-eslint/require-await -- 同上
    async release() {
      if (released) return;
      released = true;
      for (const listener of listeners) listener.free();
      listeners.clear();
      recognizer.free();
    },
  };
}

/** 16bit の音に直して渡し、使い終わったらゼロで埋める（元の配列には手を付けない）。 */
function withPcm<T>(samples: Float32Array, use: (pcm: Int16Array) => T): T {
  const pcm = Int16Array.from(samples, (v) => Math.round(Math.max(-1, Math.min(1, v)) * 32767));
  try {
    return use(pcm);
  } finally {
    pcm.fill(0);
  }
}

function utterancesOf(heard: Heard): ChibiUtterance[] {
  return heard.utterances
    .map((u) => ({ ...textOf(u), startMs: u.start * 1000, endMs: u.end * 1000 }))
    .filter((u) => u.text !== '');
}

function textOf(r: Recognized): Pick<ChibiAsrResult, 'text' | 'kana' | 'confidence'> {
  // 選び直しで何も選ばれなかったら、CTC の文字を使う（chibi-runtime の Listener と同じ）。
  const text = r.sel || r.ctc;
  const best = text ? r.cands.find((c) => c[0] === text) : undefined;
  // 終わりの記号の分も数える。
  const confidence = best ? Math.min(1, Math.exp(best[1] / (best[3] + 1))) : 0;
  return { text, kana: r.kana, confidence };
}
