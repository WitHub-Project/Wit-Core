export type EmbedTier = 'standard' | 'light';

export interface EmbedderInitResult {
  readonly modelVersion: string;
  readonly dim: number;
}

export interface Embedder {
  init(opts: { readonly tier: EmbedTier }): Promise<EmbedderInitResult>;
  embed(texts: readonly string[]): Promise<Float32Array[]>;
  /** コサイン類似度。 */
  similarity(a: Float32Array, b: Float32Array): number;
}
