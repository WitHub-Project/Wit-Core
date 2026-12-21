import type { AudioSource, SpeechModels } from '../../src/speech/engine.js';
import { VAD_WINDOW } from '../../src/speech/vad.js';

/** 音の代わりに、窓の値をそのまま「話し声である確率」とみなす。 */
export const VOICE = 0.9;

/** 1回に押すたびに frames を渡す取り込み口。渡した配列は控えておく。 */
export class ScriptedAudio implements AudioSource {
  onFrame: ((samples: Float32Array) => void) | undefined;
  stopped = 0;
  constructor(private readonly presses: Float32Array[][] = []) {}
  start(onFrame: (samples: Float32Array) => void): void {
    this.onFrame = onFrame;
    for (const f of this.presses.shift() ?? []) onFrame(f);
  }
  stop(): void {
    this.stopped++;
  }
}

/** 決まった文字を順に返すモデル。渡された音の配列を控え、後で消えているかを見られるようにする。 */
export class FakeModels implements SpeechModels {
  readonly windows: Float32Array[] = [];
  readonly samples: Float32Array[] = [];
  /** 渡されたときに音が入っていたか。 */
  readonly heard: boolean[] = [];
  released = 0;
  constructor(private readonly texts: string[] = []) {}
  readonly vad = {
    reset: () => undefined,
    process: (w: Float32Array) => {
      this.windows.push(w);
      return Promise.resolve(w[0]!);
    },
    release: () => this.release(),
  };
  readonly asr = {
    transcribe: (s: Float32Array) => {
      this.samples.push(s);
      this.heard.push(s.some((x) => x !== 0));
      return Promise.resolve({ text: this.texts.shift() ?? '', confidence: 0.9 });
    },
    release: () => this.release(),
  };
  private release(): Promise<void> {
    this.released++;
    return Promise.resolve();
  }
}

/** 値の続く窓 n 個分の音。 */
export const frames = (value: number, n: number) => new Float32Array(VAD_WINDOW * n).fill(value);
