import { pendingEmbedder } from './pending.js';
import type { Embedder } from './types.js';

export { NotImplementedError } from '../shared/not-implemented.js';
export type { Embedder, EmbedderInitResult, EmbedTier } from './types.js';

/**
 * Node で動く文の埋め込みを作る（分類の学習や評価に使う）。`witcore/embed` と同じモデル・同じ結果にする。
 * まだ枠だけ（本物は EXT-03 で入れる）。
 */
export function createEmbedder(): Embedder {
  return pendingEmbedder('embed/node');
}
