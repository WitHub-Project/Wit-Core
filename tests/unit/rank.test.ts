import { describe, expect, it } from 'vitest';
import { rank } from '../../src/scoring/index.js';
import type { Candidate, ScoringConfig } from '../../src/scoring/index.js';
import { tieKey } from '../../src/scoring/tie-key.js';

type F = 'fit' | 'near' | 'fresh' | 'variety';
const cfg: ScoringConfig<F> = {
  weights: { fit: 0.4, near: 0.3, fresh: -0.5, variety: 0.1 },
  groupBy: 'type',
  perGroup: 10,
  total: 10,
};
const cand = (id: string, features: Partial<Record<F, number>> = {}, group = id): Candidate<F> => ({
  id,
  group,
  features: { fit: 0, near: 0, fresh: 0, variety: 0, ...features },
});
const ids = (cands: readonly Candidate<F>[], c = cfg, seed?: number) => rank(cands, c, seed).map((r) => r.id);

// README「乱数の方式」の手順を、別の実装（BigInt）で計算した値。
const GOLDEN_KEYS = [1693486945, 606334360, 670689519, 245513921];
const GOLDEN_ORDERS = ['あ b a2 c a10', 'a10 b a2 c あ', 'a2 b c あ a10', 'a2 a10 b あ c'];

describe('同点の決着', () => {
  const ties = ['c', 'a10', 'b', 'a2', 'あ'].map((id) => cand(id, { fit: 1 }));

  it('seed がなければ id の文字コードの順', () => {
    expect(ids(ties)).toEqual(['a10', 'a2', 'b', 'c', 'あ']);
  });

  it('seed の 0 は「なし」とは別', () => {
    expect(ids(ties, cfg, 0)).not.toEqual(ids(ties));
  });

  // 版と実行環境をまたいで同じ結果になることの見張り。変わったら乱数の方式が変わったということなので、
  // 期待値を直すだけにせず、README の方式の番号とマイナー版を上げる。
  it('決まった seed には決まった値と順（方式 1）', () => {
    expect([tieKey(0, ''), tieKey(42, 'a1'), tieKey(42, 'a2'), tieKey(-1.5, '候補😀')]).toEqual(GOLDEN_KEYS);
    expect([0, 1, 42, 4294967296].map((s) => ids(ties, cfg, s).join(' '))).toEqual(GOLDEN_ORDERS);
  });

  it('候補を渡す順に左右されない', () => {
    const rotated = ties.map((_, i) => [...ties.slice(i), ...ties.slice(0, i)]);
    for (const seed of [undefined, 7])
      for (const r of rotated) expect(ids(r, cfg, seed)).toEqual(ids(ties, cfg, seed));
  });

  it('番号だけが違う id でも、先頭に来る候補が偏らない', () => {
    const numbered = ['t1', 't2', 't3', 't4'].map((id) => cand(id));
    const first = new Map<string, number>();
    for (let seed = 0; seed < 4000; seed++) {
      const id = ids(numbered, { ...cfg, total: 1 }, seed)[0]!;
      first.set(id, (first.get(id) ?? 0) + 1);
    }
    for (const { id } of numbered) {
      expect(first.get(id)).toBeGreaterThan(850);
      expect(first.get(id)).toBeLessThan(1150);
    }
  });

  it('点が違えば seed では入れ替わらない', () => {
    const cands = [cand('low', { fit: 0.1 }), cand('high', { fit: 0.2 })];
    for (let seed = 0; seed < 20; seed++) expect(ids(cands, cfg, seed)).toEqual(['high', 'low']);
  });
});

describe('選ぶ件数', () => {
  const cands = [
    cand('a1', { fit: 1 }, 'a'),
    cand('a2', { fit: 0.9 }, 'a'),
    cand('a3', { fit: 0.8 }, 'a'),
    cand('b1', { fit: 0.1 }, 'b'),
  ];

  it('型の上限に達した候補を飛ばし、次の型から埋める', () => {
    expect(ids(cands, { ...cfg, perGroup: 2, total: 3 })).toEqual(['a1', 'a2', 'b1']);
  });

  it('0 なら空、Infinity なら上限なし', () => {
    expect(ids(cands, { ...cfg, total: 0 })).toEqual([]);
    expect(ids(cands, { ...cfg, perGroup: 0 })).toEqual([]);
    expect(ids(cands, { ...cfg, perGroup: Infinity, total: Infinity })).toHaveLength(4);
  });

  it.each([-1, 1.5, NaN])('%s は RangeError', (n) => {
    expect(() => rank(cands, { ...cfg, total: n })).toThrow(RangeError);
    expect(() => rank(cands, { ...cfg, perGroup: n })).toThrow(RangeError);
  });
});

describe('点と理由の要素', () => {
  it('寄与が正の要素だけを、大きい順に3つまで', () => {
    const five: ScoringConfig<string> = { ...cfg, weights: { a: 1, b: 2, c: 3, d: 4, e: -9 } };
    const [r] = rank([{ id: 'x', group: 'x', features: { a: 1, b: 1, c: 1, d: 1, e: 1 } }], five);
    expect(r).toEqual({ id: 'x', score: 1, topFactors: ['d', 'c', 'b'] });
  });

  it('重みも値も負なら、押し上げた要素に入る', () => {
    expect(rank([cand('x', { fresh: -1 })], cfg)[0]).toMatchObject({ score: 0.5, topFactors: ['fresh'] });
  });

  it('寄与が同じ要素は名前の順。押し上げた要素がなければ空', () => {
    const same = { ...cfg, weights: { ...cfg.weights, near: 0.4 } };
    expect(rank([cand('x', { near: 1, fit: 1 })], same)[0]!.topFactors).toEqual(['fit', 'near']);
    expect(rank([cand('x', { fresh: 1 })], cfg)[0]!.topFactors).toEqual([]);
  });

  it('候補にない要素は0、重みにない要素は無視', () => {
    const loose = { id: 'x', group: 'x', features: { fit: 1, unknown: 100 } } as unknown as Candidate<F>;
    expect(rank([loose], cfg)[0]).toMatchObject({ score: 0.4, topFactors: ['fit'] });
  });

  it.each([NaN, Infinity])('値が %s なら RangeError', (v) => {
    expect(() => rank([cand('x', { fit: v })], cfg)).toThrow(RangeError);
  });

  it('渡した候補を書き換えない', () => {
    const cands = Object.freeze([cand('b', { fit: 0.1 }), cand('a', { fit: 0.2 })]);
    expect(ids(cands)).toEqual(['a', 'b']);
    expect(cands.map((c) => c.id)).toEqual(['b', 'a']);
  });
});
