/** 発話区間の検出：Silero VAD v6（16kHz、1窓512サンプル＝32ms、直前の64サンプルの文脈付き）。 */
import { toBytes } from '../shared/models.js';
import type { ModelSource } from '../shared/models.js';
import type { InferenceSession, Ort } from '../shared/ort.js';

export const VAD_WINDOW = 512;
const CONTEXT = 64;

export class SileroVad {
  private state = new Float32Array(2 * 128);
  private context = new Float32Array(CONTEXT);
  private constructor(
    private readonly ort: Ort,
    private readonly session: InferenceSession,
  ) {}

  static async create(ort: Ort, model: ModelSource): Promise<SileroVad> {
    const session = await ort.InferenceSession.create(toBytes(model), { executionProviders: ['wasm'] });
    return new SileroVad(ort, session);
  }

  reset(): void {
    this.state.fill(0);
    this.context.fill(0);
  }

  /** 512サンプルの窓1つについて、話し声である確率（0〜1）を返す。 */
  async process(window: Float32Array): Promise<number> {
    if (window.length !== VAD_WINDOW) throw new RangeError(`witcore: VAD の窓は ${VAD_WINDOW} サンプル`);
    const x = new Float32Array(CONTEXT + VAD_WINDOW);
    x.set(this.context);
    x.set(window, CONTEXT);
    this.context.set(window.subarray(VAD_WINDOW - CONTEXT));
    const out = await this.session.run({
      input: new this.ort.Tensor('float32', x, [1, CONTEXT + VAD_WINDOW]),
      state: new this.ort.Tensor('float32', this.state, [2, 1, 128]),
      sr: new this.ort.Tensor('int64', BigInt64Array.from([16000n]), []),
    });
    x.fill(0);
    this.state = new Float32Array(out.stateN!.data as Float32Array);
    return (out.output!.data as Float32Array)[0] ?? 0;
  }

  async release(): Promise<void> {
    await this.session.release();
  }
}
