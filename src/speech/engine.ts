import type { AsrResult } from './asr.js';
import { Segmenter } from './segmenter.js';
import type { SegmentEvent } from './segmenter.js';
import type { SpeechEngine, SpeechInitResult, SpeechSegment } from './types.js';
import { VAD_WINDOW } from './vad.js';

/** 音の取り込み口。マイクの扱い（許可や AudioWorklet）は環境ごとに違うので、アプリが渡す。 */
export interface AudioSource {
  /** 取り込みを始める。16kHz・モノラル・[-1,1] の音を、届いた順に onFrame へ渡す（長さは自由）。 */
  start(onFrame: (samples: Float32Array) => void): void | Promise<void>;
  /** 取り込みを止める。この後に onFrame を呼んでも無視される。 */
  stop(): void | Promise<void>;
}

/** 読み込んだモデル。テストでは作り物に差し替える。 */
export interface SpeechModels {
  readonly vad: {
    reset(): void;
    process(window: Float32Array): Promise<number>;
    release(): Promise<void>;
  };
  readonly asr: {
    transcribe(samples: Float32Array): Promise<Pick<AsrResult, 'text' | 'confidence'>>;
    release(): Promise<void>;
  };
}

/** ボタンを押してから離すまでの1回分。 */
interface Press {
  readonly segmenter: Segmenter;
  readonly onSegment: (s: SpeechSegment) => void;
  readonly segments: SpeechSegment[];
  /** 1窓に足りない端数。 */
  readonly rest: Float32Array;
  restLength: number;
  starting: Promise<void>;
  accepting: boolean;
  cancelled: boolean;
  failure: { readonly error: unknown } | undefined;
}

export function buildSpeechEngine(
  audio: AudioSource,
  load: () => Promise<SpeechModels>,
  result: SpeechInitResult,
): SpeechEngine {
  let loading: Promise<SpeechModels> | undefined;
  let models: SpeechModels | undefined;
  let press: Press | undefined;
  /** 前の回の録音を止めている間だけある。次の録音は、これが終わってから始める。 */
  let stopping: Promise<void> | undefined;
  let disposed = false;
  // VAD と音声認識は状態を持つので、窓の処理と片付けを1列に並べる。どの処理も失敗を外へ出さない。
  let queue: Promise<void> = Promise.resolve();
  const enqueue = (work: () => void | Promise<void>): Promise<void> => (queue = queue.then(work));

  /** この回の処理を並べる。失敗したら、残りを飛ばして stop で伝える。 */
  const enqueueFor = (p: Press, work: (m: SpeechModels) => void | Promise<void>): Promise<void> =>
    enqueue(async () => {
      if (p.cancelled || p.failure || !models) return;
      try {
        await work(models);
      } catch (error) {
        p.failure = { error };
      }
    });

  const accept = (p: Press, samples: Float32Array): void => {
    if (!p.accepting) return;
    for (let i = 0; i < samples.length;) {
      const part = samples.subarray(i, i + VAD_WINDOW - p.restLength);
      p.rest.set(part, p.restLength);
      p.restLength += part.length;
      i += part.length;
      if (p.restLength < VAD_WINDOW) return;
      const window = p.rest.slice();
      p.restLength = 0;
      void enqueueFor(p, async ({ vad, asr }) => {
        const prob = await vad.process(window);
        await handle(p, asr, p.segmenter.push(window, prob));
      }).then(() => {
        // 飛ばした窓は Segmenter に渡らないので、ここで消す。
        if (p.cancelled || p.failure) window.fill(0);
      });
    }
  };

  const handle = async (p: Press, asr: SpeechModels['asr'], events: SegmentEvent[]): Promise<void> => {
    for (const ev of events) {
      if (ev.type !== 'end') continue;
      try {
        const { text, confidence } = await asr.transcribe(ev.samples);
        if (!text || p.cancelled) continue;
        const s = { text, confidence, startMs: Math.max(0, ev.atMs - ev.durationMs), endMs: ev.atMs };
        p.segments.push(s);
        p.onSegment(s);
      } finally {
        ev.samples.fill(0);
      }
    }
  };

  /** 音を残さないよう、この回のバッファをゼロで埋める。 */
  const clear = (p: Press): Promise<void> =>
    enqueue(() => {
      p.segmenter.reset();
      p.rest.fill(0);
      models?.vad.reset();
    });

  return {
    async init() {
      if (disposed) throw new Error('witcore: dispose の後は使えない');
      loading ??= load();
      try {
        const loaded = await loading;
        // 読み込みの間に dispose されていたら、そちらが解放する。
        if (!disposed) models = loaded;
        return result;
      } catch (e) {
        loading = undefined; // 取得の失敗などのあと、もう一度 init できるように
        throw e;
      }
    },

    start(onSegment) {
      if (disposed) throw new Error('witcore: dispose の後は使えない');
      if (!models) throw new Error('witcore: start の前に init を呼ぶ');
      if (press) throw new Error('witcore: 前の録音が終わっていない（stop を呼ぶ）');
      const p: Press = {
        segmenter: new Segmenter(),
        onSegment,
        segments: [],
        rest: new Float32Array(VAD_WINDOW),
        restLength: 0,
        starting: Promise.resolve(),
        accepting: true,
        cancelled: false,
        failure: undefined,
      };
      // 失敗は stop で伝える。
      const begin = () => audio.start((samples) => accept(p, samples));
      p.starting = Promise.resolve(stopping ? stopping.then(begin) : begin()).catch((error: unknown) => {
        p.failure ??= { error };
      });
      press = p;
    },

    async stop() {
      const p = press;
      if (!p) return null;
      press = undefined;
      const halted = p.starting
        .then(() => audio.stop())
        .catch((error: unknown) => {
          p.failure ??= { error };
        });
      stopping = halted;
      await halted;
      if (stopping === halted) stopping = undefined;
      p.accepting = false;
      void enqueueFor(p, ({ asr }) => handle(p, asr, p.segmenter.flush()));
      await clear(p);
      if (p.failure) throw p.failure.error;
      return p.cancelled ? null : join(p.segments);
    },

    dispose() {
      if (disposed) return;
      disposed = true;
      const p = press;
      press = undefined;
      if (p) {
        p.accepting = false;
        p.cancelled = true;
        // 後始末なので、止められなくても知らせない。
        void p.starting.then(() => audio.stop()).catch(() => undefined);
        void clear(p);
      }
      void enqueue(async () => {
        try {
          const loaded = await loading;
          models = undefined;
          await Promise.all([loaded?.vad.release(), loaded?.asr.release()]);
        } catch {
          // 読み込みに失敗していれば、解放するものはない。
        }
      });
    },
  };
}

/** 切れ目をつないで、押している間の全体にする。信頼度は長さで重みを付けた平均。 */
function join(segments: readonly SpeechSegment[]): SpeechSegment | null {
  const first = segments[0];
  const last = segments.at(-1);
  if (!first || !last) return null;
  let sum = 0;
  let length = 0;
  for (const s of segments) {
    sum += s.confidence * (s.endMs - s.startMs);
    length += s.endMs - s.startMs;
  }
  return {
    text: segments.map((s) => s.text).join(''),
    confidence: Math.min(1, sum / length),
    startMs: first.startMs,
    endMs: last.endMs,
  };
}
