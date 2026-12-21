import { NotImplementedError } from '../shared/not-implemented.js';
import type { SpeechEngine } from './types.js';

export { NotImplementedError };
export type { SpeechEngine, SpeechInitOptions, SpeechInitResult, SpeechSegment } from './types.js';

/**
 * 音声認識を作る。
 *
 * まだ枠だけ（本物は EXT-04 で入れる）。`dispose` のほかは `NotImplementedError` になる。
 */
export function createSpeechEngine(): SpeechEngine {
  return {
    init: () => Promise.reject(new NotImplementedError('speech.init')),
    start: () => {
      throw new NotImplementedError('speech.start');
    },
    stop: () => Promise.reject(new NotImplementedError('speech.stop')),
    // 使う側の後始末が失敗しないよう、何もしない。
    dispose: () => undefined,
  };
}
