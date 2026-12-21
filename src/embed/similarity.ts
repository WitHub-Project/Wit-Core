/**
 * コサイン類似度（-1〜1）。長さをそろえていないベクトルでもよい。どちらかが零ベクトルなら0。
 *
 * @throws {RangeError} 次元が違うとき
 */
export function cosine(a: Float32Array, b: Float32Array): number {
  if (a.length !== b.length) throw new RangeError(`witcore: 次元が違う（${a.length} と ${b.length}）`);
  let dot = 0;
  let na = 0;
  let nb = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i]! * b[i]!;
    na += a[i]! * a[i]!;
    nb += b[i]! * b[i]!;
  }
  if (na === 0 || nb === 0) return 0;
  return Math.max(-1, Math.min(1, dot / Math.sqrt(na * nb)));
}

/** 長さを1にそろえる（渡した配列を書き換える）。零ベクトルはそのまま。 */
export function normalize(v: Float32Array): Float32Array {
  let s = 0;
  for (const x of v) s += x * x;
  const n = Math.sqrt(s) || 1;
  for (let i = 0; i < v.length; i++) v[i] = v[i]! / n;
  return v;
}
