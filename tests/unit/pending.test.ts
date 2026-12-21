import { describe, expect, it } from 'vitest';
import * as browser from '../../src/embed/index.js';
import * as node from '../../src/embed/node.js';
import { createSpeechEngine, NotImplementedError } from '../../src/speech/index.js';

describe('未実装の部品', () => {
  it.each([
    ['embed', browser.createEmbedder],
    ['embed/node', node.createEmbedder],
  ])('%s はどれを呼んでも NotImplementedError', async (entry, create) => {
    const e = create();
    await expect(e.init({ tier: 'standard' })).rejects.toThrow(new NotImplementedError(`${entry}.init`));
    await expect(e.embed(['文'])).rejects.toBeInstanceOf(NotImplementedError);
    expect(() => e.similarity(new Float32Array(1), new Float32Array(1))).toThrow(NotImplementedError);
  });

  it('speech は dispose のほかは NotImplementedError', async () => {
    const e = createSpeechEngine();
    await expect(e.init({ lang: 'ja-JP' })).rejects.toBeInstanceOf(NotImplementedError);
    expect(() => e.start(() => undefined)).toThrow(NotImplementedError);
    await expect(e.stop()).rejects.toBeInstanceOf(NotImplementedError);
    expect(() => e.dispose()).not.toThrow();
  });

  it('エラーから、どの機能かが分かる', () => {
    const err = new NotImplementedError('speech.init');
    expect(err).toMatchObject({ name: 'NotImplementedError', feature: 'speech.init' });
    expect(err.message).toBe('witcore: speech.init は未実装');
  });
});
