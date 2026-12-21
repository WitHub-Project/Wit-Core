import { NotImplementedError } from '../shared/not-implemented.js';
import type { Embedder } from './types.js';

/** 本物のモデルが入るまでの枠。どれを呼んでも `NotImplementedError` になる。 */
export function pendingEmbedder(entry: 'embed' | 'embed/node'): Embedder {
  return {
    init: () => Promise.reject(new NotImplementedError(`${entry}.init`)),
    embed: () => Promise.reject(new NotImplementedError(`${entry}.embed`)),
    similarity: () => {
      throw new NotImplementedError(`${entry}.similarity`);
    },
  };
}
