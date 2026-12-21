/**
 * Embedder の契約テスト。使う側の Village Log の `tests/contract/witcore.contract.ts`（148e1f0）から
 * `describeEmbedderContract` を写したもの。違いは型の読み込み元だけ。向こうが変わったら写し直す。
 */
import { describe, expect, it } from 'vitest';
import type { Embedder } from '../../src/embed/index.js';

export function describeEmbedderContract(name: string, create: () => Embedder): void {
  describe(`Embedder の契約: ${name}`, () => {
    it('init が次元を返し、embed がその次元のベクトルを返す', async () => {
      const e = create();
      const { dim, modelVersion } = await e.init({ tier: 'standard' });
      expect(dim).toBeGreaterThan(0);
      expect(modelVersion).not.toBe('');
      const [v] = await e.embed(['占い師COします']);
      expect(v).toBeInstanceOf(Float32Array);
      expect(v!.length).toBe(dim);
    });
    it('同じ文は同じベクトル（決定的）', async () => {
      const e = create();
      await e.init({ tier: 'standard' });
      const [a, b] = await e.embed(['Aさんが怪しい', 'Aさんが怪しい']);
      expect([...a!]).toEqual([...b!]);
    });
    it('類似度は対称で、自分自身とは1', async () => {
      const e = create();
      await e.init({ tier: 'light' });
      const [a, b] = await e.embed(['Bさんに投票します', '今日は誰を吊りますか']);
      expect(e.similarity(a!, a!)).toBeCloseTo(1, 5);
      expect(e.similarity(a!, b!)).toBeCloseTo(e.similarity(b!, a!), 6);
      expect(Math.abs(e.similarity(a!, b!))).toBeLessThanOrEqual(1);
    });
    it('意味の近い文の方が、関係のない文より近い', async () => {
      const e = create();
      await e.init({ tier: 'standard' });
      const [q, near, far] = await e.embed(['私が占い師です', '占い師は私です', '昨日の夕飯はカレーだった']);
      expect(e.similarity(q!, near!)).toBeGreaterThan(e.similarity(q!, far!));
    });
    it('空の配列には空の配列を返す', async () => {
      const e = create();
      await e.init({ tier: 'standard' });
      expect(await e.embed([])).toEqual([]);
    });
  });
}
