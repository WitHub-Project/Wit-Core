/**
 * 同点の決着に使う乱数（方式 1。README「乱数の方式」）。
 *
 * 乱数の列を順に引くのではなく、seed と id から候補ごとに 32bit の値を作る。候補の並びや数が変わっても、
 * 同じ候補には同じ値が付く。整数の演算だけなので、どの実行環境でも同じ値になる。
 *
 * 変えると結果が変わるので、変えるときは方式の番号を上げ、マイナー版を上げる。
 */
export function tieKey(seed: number, id: string): number {
  return fmix32(fnv1a(id, fnv1a(String(seed), 0x811c9dc5)));
}

/** 32bit の FNV-1a。UTF-16 の1単位ずつ混ぜる。 */
function fnv1a(text: string, basis: number): number {
  let h = basis;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193);
  return h >>> 0;
}

/**
 * MurmurHash3 の 32bit の仕上げ。FNV-1a だけだと、末尾だけが違う id（`a1`・`a2`・`a3`）の値が近くなり、
 * 特定の候補ばかりが先頭に来る。
 */
function fmix32(value: number): number {
  let h = value;
  h = Math.imul(h ^ (h >>> 16), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}
