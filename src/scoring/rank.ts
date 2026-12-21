import { tieKey } from './tie-key.js';
import type { Candidate, Ranked, ScoringConfig } from './types.js';

/** topFactors に入れる要素の数の上限。 */
const MAX_TOP_FACTORS = 3;

/** 文字コードの順（localeCompare は環境で並びが変わるので使わない）。 */
const byCodeUnit = (a: string, b: string): number => (a < b ? -1 : a > b ? 1 : 0);

/**
 * 候補に重み付きの和で点を付け、高い順に、型（`group`）ごとに `perGroup` 件まで、合計 `total` 件まで選ぶ。
 *
 * - 同点は、seed があれば seed と id から決めた順、なければ id の順。候補を渡す順には左右されない
 * - `topFactors` は、点を押し上げた（寄与が正の）要素を大きい順に3つまで
 * - 同じ入力と seed なら、ブラウザ・Node・Worker のどこでも同じ結果になる
 *
 * @throws {RangeError} 点が有限の数にならないとき、`perGroup`・`total` が0以上の整数か Infinity でないとき
 */
export function rank<F extends string>(
  cands: readonly Candidate<F>[],
  cfg: ScoringConfig<F>,
  seed?: number,
): Ranked[] {
  assertLimit('perGroup', cfg.perGroup);
  assertLimit('total', cfg.total);

  const factors = Object.keys(cfg.weights) as F[];
  const scored = cands.map((c) => ({
    id: c.id,
    group: c.group,
    tie: seed === undefined ? 0 : tieKey(seed, c.id),
    ...score(c, cfg.weights, factors),
  }));
  scored.sort((x, y) => y.score - x.score || x.tie - y.tie || byCodeUnit(x.id, y.id));

  const used = new Map<string, number>();
  const picked: Ranked[] = [];
  for (const { id, group, score, topFactors } of scored) {
    if (picked.length >= cfg.total) break;
    const n = used.get(group) ?? 0;
    if (n >= cfg.perGroup) continue;
    used.set(group, n + 1);
    picked.push({ id, score, topFactors });
  }
  return picked;
}

function score<F extends string>(
  c: Candidate<F>,
  weights: Readonly<Record<F, number>>,
  factors: readonly F[],
): Pick<Ranked, 'score' | 'topFactors'> {
  // 型の上では必ずあるが、設定ファイルから来る値なので、ない要素は0とみなす。
  const parts = factors.map((f) => ({ f, value: (weights[f] ?? 0) * (c.features[f] ?? 0) }));
  // 小数の和は足す順で最後の桁が変わりうる。いつも weights に書かれた順に足す。
  const total = parts.reduce((sum, p) => sum + p.value, 0);
  // NaN や Infinity があると並びが定まらない。
  if (!Number.isFinite(total)) throw new RangeError(`witcore: 候補 ${c.id} の点が有限の数にならない`);
  const topFactors = parts
    .filter((p) => p.value > 0)
    .sort((x, y) => y.value - x.value || byCodeUnit(x.f, y.f))
    .slice(0, MAX_TOP_FACTORS)
    .map((p) => p.f);
  return { score: total, topFactors };
}

function assertLimit(name: string, value: number): void {
  if (value === Infinity || (Number.isInteger(value) && value >= 0)) return;
  throw new RangeError(`witcore: ${name} は0以上の整数か Infinity（${value}）`);
}
