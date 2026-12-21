// 本物のモデルを使うテスト。pnpm models:fetch で取得してあるときだけ動く。
import { describe, expect, it } from 'vitest';
import { createEmbedder, embedModels } from '../../src/embed/index.js';
import { describeEmbedderContract } from '../contract/embed.contract.js';
import { fetched, loadModel, ort } from '../support/models.js';

describe.skipIf(!fetched(embedModels))('本物のモデル', () => {
  describeEmbedderContract('witcore/embed', () => createEmbedder({ ort, loadModel }));

  it('256次元で、長さは1', async () => {
    const e = createEmbedder({ ort, loadModel });
    expect((await e.init({ tier: 'standard' })).dim).toBe(256);
    const vectors = await e.embed(['', 'うちに帰りたい', 'とても長い文。'.repeat(100)]);
    for (const v of vectors) expect(Math.hypot(...v)).toBeCloseTo(1, 5);
  });

  it('寄り添いノートの文でも、意味の近い文の方が近い', async () => {
    const e = createEmbedder({ ort, loadModel });
    await e.init({ tier: 'standard' });
    const [q, near, far] = await e.embed(['うちに帰りたい', '家に帰らなきゃ', '財布を盗られた']);
    expect(e.similarity(q!, near!)).toBeGreaterThan(e.similarity(q!, far!));
  });
});
