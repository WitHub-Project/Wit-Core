/**
 * rank の契約テスト。使う側の Village Log の `tests/contract/witcore.contract.ts`（148e1f0）から
 * `describeRankContract` を写したもの。違いは型の読み込み元だけ。向こうが変わったら写し直す。
 */
import { describe, expect, it } from 'vitest';
import type { Candidate, RankFn, ScoringConfig } from '../../src/scoring/index.js';

type F = 'situation' | 'similarity' | 'fresh';
const cfg: ScoringConfig<F> = {
  weights: { situation: 0.4, similarity: 0.3, fresh: -0.5 },
  groupBy: 'type',
  perGroup: 1,
  total: 3,
};
const cand = (id: string, group: string, situation: number, similarity: number, fresh = 0): Candidate<F> => ({
  id,
  group,
  features: { situation, similarity, fresh },
});

export function describeRankContract(name: string, rank: RankFn): void {
  describe(`rank の契約: ${name}`, () => {
    const cands = [
      cand('a1', 'organize', 1, 0.2),
      cand('a2', 'organize', 0.5, 0.9),
      cand('b1', 'ask', 0.2, 0.1),
      cand('c1', 'assert', 1, 1, 1),
      cand('c2', 'assert', 0.6, 0.6),
    ];
    it('点数は重み付きの和で、高い順に並ぶ', () => {
      const r = rank(cands, cfg);
      expect(r.map((x) => x.id)).toEqual(['a2', 'c2', 'b1']);
      expect(r[0]!.score).toBeCloseTo(0.47, 9);
      for (let i = 1; i < r.length; i++) expect(r[i - 1]!.score).toBeGreaterThanOrEqual(r[i]!.score);
    });
    it('型ごとの件数と合計の件数を守る', () => {
      expect(rank(cands, { ...cfg, total: 2 })).toHaveLength(2);
      const two = rank(cands, { ...cfg, perGroup: 2, total: 10 });
      expect(two.filter((x) => x.id.startsWith('a'))).toHaveLength(2);
      expect(two).toHaveLength(5);
    });
    it('理由の要素は寄与が正のものを大きい順に', () => {
      const [top] = rank([cand('x', 'g', 1, 0.5, 1)], cfg);
      expect(top!.topFactors).toEqual(['situation', 'similarity']);
    });
    it('同じ入力と seed なら同じ結果。同点は seed で決まる', () => {
      const ties = ['t1', 't2', 't3', 't4', 't5', 't6'].map((id) => cand(id, id, 1, 1));
      const once = rank(ties, { ...cfg, total: 6 }, 42).map((x) => x.id);
      expect(rank(ties, { ...cfg, total: 6 }, 42).map((x) => x.id)).toEqual(once);
      const orders = new Set(
        [1, 2, 3, 4, 5, 6, 7, 8].map((s) =>
          rank(ties, { ...cfg, total: 6 }, s)
            .map((x) => x.id)
            .join(),
        ),
      );
      expect(orders.size).toBeGreaterThan(1);
    });
    it('候補が空なら空', () => {
      expect(rank([], cfg)).toEqual([]);
    });
  });
}
