import { pendingEmbedder } from './pending.js';
import type { Embedder } from './types.js';

export { NotImplementedError } from '../shared/not-implemented.js';
export type { Embedder, EmbedderInitResult, EmbedTier } from './types.js';

/** ブラウザ（Worker を含む）で動く文の埋め込みを作る。まだ枠だけ（本物は EXT-03 で入れる）。 */
export function createEmbedder(): Embedder {
  return pendingEmbedder('embed');
}
