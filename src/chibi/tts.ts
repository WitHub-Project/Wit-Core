import { load } from 'chibi-runtime/tts';
import { load as loadReader } from 'chibi-runtime/yomi';
import { loadVerified, loadVerifiedText } from '../shared/models.js';
import type { LoadModel } from '../shared/models.js';
import { CHIBI_TTS_VERSION, chibiModelFiles } from './models.js';

export { chibiTtsModels } from './models.js';
export type { LoadModel, ModelFile, ModelSource } from '../shared/models.js';

export interface ChibiSpeakOptions {
  /** `voices` のどれか。省くと先頭の声。 */
  readonly voice?: string;
  /** 話す速さ。1が普通で、大きいほど速い。 */
  readonly speed?: number;
  /**
   * 人の名前など、読みを決めておく語。読みはカタカナで、長音は「ー」。`'` を付けると、その前の拍で音が下がる
   * （例: `[['深津', "フカ'ツ"]]`）。付けなければ、下がる所はモデルが決める。
   */
  readonly words?: readonly (readonly [word: string, reading: string])[];
}

export interface ChibiSpeech {
  /** モノラル・[-1,1]。`AudioBuffer.copyToChannel` にそのまま渡せる。 */
  readonly audio: Float32Array<ArrayBuffer>;
  readonly sampleRate: number;
}

/** 計算の間は呼んだスレッドが止まるので、Worker で使う。 */
export interface ChibiTts {
  readonly modelVersion: string;
  readonly voices: readonly string[];
  /** 日本語の文を声にする。読むところがなければ失敗する。 */
  speak(text: string, options?: ChibiSpeakOptions): ChibiSpeech;
  release(): void;
}

/** chibi-tts を読み込む。`loadModel` は `chibiTtsModels` のファイルの中身を返す関数。 */
export async function loadChibiTts({ loadModel }: { readonly loadModel: LoadModel }): Promise<ChibiTts> {
  const [voice, yomi, words] = await Promise.all([
    loadVerified(loadModel, chibiModelFiles.tts),
    loadVerified(loadModel, chibiModelFiles.yomi),
    loadVerifiedText(loadModel, chibiModelFiles.words),
  ]);
  // reader と words を渡さないと、chibi-runtime が Hugging Face へ取りに行く。
  const reader = await loadReader(yomi, { words });
  const speaker = await load(voice, { reader });
  let released = false;

  return {
    modelVersion: CHIBI_TTS_VERSION,
    voices: [...speaker.voices],
    speak(text, options = {}) {
      if (released) throw new Error('witcore: release の後は使えない');
      const { audio, sampleRate } = speaker.speak(text, options);
      return { audio: audio as Float32Array<ArrayBuffer>, sampleRate };
    },
    release() {
      if (released) return;
      released = true;
      speaker.synthesizer.free();
      reader.free();
    },
  };
}
