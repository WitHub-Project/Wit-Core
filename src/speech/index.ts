import { loadVerified, loadVerifiedText } from '../shared/models.js';
import type { LoadModel } from '../shared/models.js';
import type { Ort } from '../shared/ort.js';
import { TransducerAsr } from './asr.js';
import { buildSpeechEngine } from './engine.js';
import type { AudioSource } from './engine.js';
import { SPEECH_MODEL_VERSION, speechModelFiles as files } from './models.js';
import type { SpeechEngine } from './types.js';
import { SileroVad } from './vad.js';

export { speechModels } from './models.js';
export type { AudioSource } from './engine.js';
export type { SpeechEngine, SpeechInitOptions, SpeechInitResult, SpeechSegment } from './types.js';
export type { LoadModel, ModelFile, ModelSource } from '../shared/models.js';
export type { Ort } from '../shared/ort.js';

// 聞き続ける・話し手で分けるなど、押して話す形に合わないアプリが、自分で組み立てるための部品。
export { TransducerAsr } from './asr.js';
export type { AsrResult, TransducerModels } from './asr.js';
export { DEFAULT_SEGMENTER, Segmenter } from './segmenter.js';
export type { SegmentEvent, SegmenterOptions } from './segmenter.js';
export { SileroVad, VAD_WINDOW } from './vad.js';

export interface SpeechEngineOptions {
  readonly ort: Ort;
  /** `speechModels` のファイルの中身を返す関数。 */
  readonly loadModel: LoadModel;
  readonly audio: AudioSource;
}

/**
 * 押している間の音を文字にする（発話区間の検出は Silero VAD、文字起こしは ReazonSpeech k2 v2）。
 *
 * - 無音で区切れるたびに `onSegment` を呼ぶ。`stop` は残りを締めてから、全体をつないだものを返す
 * - 録音や認識の失敗は、`stop` の reject で伝える
 */
export function createSpeechEngine({ ort, loadModel, audio }: SpeechEngineOptions): SpeechEngine {
  const load = async () => {
    const vad = await SileroVad.create(ort, await loadVerified(loadModel, files.vad));
    const asr = await TransducerAsr.create(ort, {
      encoder: await loadVerified(loadModel, files.encoder),
      decoder: await loadVerified(loadModel, files.decoder),
      joiner: await loadVerified(loadModel, files.joiner),
      tokens: await loadVerifiedText(loadModel, files.tokens),
    });
    await asr.transcribe(new Float32Array(16000)); // 準備運転
    return { vad, asr };
  };
  return buildSpeechEngine(audio, load, { mode: 'reazonspeech', modelVersion: SPEECH_MODEL_VERSION });
}
