// 本物のモデルを使うテスト。pnpm models:fetch の後だけ動く。
import { existsSync, readFileSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { chibiAsrModels, loadChibiAsr } from '../../src/chibi/asr.js';
import { chibiLlmModels, loadChibiLlm } from '../../src/chibi/llm.js';
import { chibiTtsModels, loadChibiTts } from '../../src/chibi/tts.js';
import { fetched, loadModel, testAudio } from '../support/models.js';
import { decodeWav } from '../support/wav.js';

// chibi-runtime には自分で取りに行く機能もある。それを使っていないことを、通信を塞いで確かめる。
const network = vi.fn(() => Promise.reject(new Error('通信した')));
beforeAll(() => vi.stubGlobal('fetch', network));
afterAll(() => {
  vi.unstubAllGlobals();
  expect(network).not.toHaveBeenCalled();
});

const resample = (x: Float32Array, from: number, to: number) =>
  Float32Array.from({ length: Math.floor((x.length * to) / from) }, (_, i) => {
    const at = (i * from) / to;
    const k = Math.floor(at);
    return x[k]! + ((x[k + 1] ?? 0) - x[k]!) * (at - k);
  });

describe.skipIf(!fetched([...chibiAsrModels, ...chibiTtsModels]))('chibi/asr と chibi/tts', () => {
  it('声にしたものを文字に戻せる。指定した読みで読む', async () => {
    const tts = await loadChibiTts({ loadModel });
    const asr = await loadChibiAsr({ loadModel });
    expect(tts.voices).toEqual(expect.arrayContaining(['mio', 'yamato']));
    const hear = async (...args: Parameters<typeof tts.speak>) => {
      const { audio, sampleRate } = tts.speak(...args);
      return asr.transcribe(resample(audio, sampleRate, 16000));
    };
    const plain = await hear('今日はいい天気ですね。', { voice: 'mio' });
    expect(plain.text).toContain('天気');
    expect(plain.confidence).toBeGreaterThan(0.5);
    const fast = tts.speak('今日はいい天気ですね。', { speed: 1.5 }).audio.length;
    expect(fast).toBeLessThan(tts.speak('今日はいい天気ですね。').audio.length);
    expect((await hear('東雲さんが来ました。')).kana).not.toContain('ヒガシグモ');
    const named = await hear('東雲さんが来ました。', { words: [['東雲', 'ヒガシグモ']] });
    expect(named.kana).toContain('ヒガシグモ');
    tts.release();
    expect(() => tts.speak('はい。')).toThrow('release');
    await asr.release();
  }, 30_000);

  it('無音や空の音は空の文字になる', async () => {
    const asr = await loadChibiAsr({ loadModel });
    for (const n of [0, 100, 16000]) expect((await asr.transcribe(new Float32Array(n))).text).toBe('');
    await asr.release();
  }, 30_000);

  it.skipIf(!existsSync(testAudio))(
    '続く音を間で区切って文字にする',
    async () => {
      const asr = await loadChibiAsr({ loadModel });
      const samples = decodeWav(readFileSync(testAudio));
      const listener = asr.listen();
      const got = [];
      for (let i = 0; i < samples.length; i += 1000)
        got.push(...listener.push(samples.subarray(i, i + 1000)).utterances);
      got.push(...listener.finish());
      expect(got).toHaveLength(2);
      expect(got[0]!.text).toContain('天気');
      expect(got[1]!.text).toContain('帰りたい');
      expect(got[1]!.startMs).toBeGreaterThanOrEqual(got[0]!.endMs);
      await asr.release();
    },
    30_000,
  );
});

describe.skipIf(!fetched(chibiLlmModels))('chibi/llm', () => {
  it('人物の説明に沿って日本語で返事をする。greedy なら毎回同じ', async () => {
    const llm = await loadChibiLlm({ loadModel });
    const card = '名前はミオ、年齢は十九歳、一人称はわたし、口調はやわらかいくだけた口調、好きなものは紅茶。';
    const messages = [{ role: 'user', content: 'おはよう。' }] as const;
    const first = llm.reply(card, messages, { greedy: true });
    expect(first).toMatch(/[ぁ-ん]/);
    expect(llm.reply(card, messages, { greedy: true })).toBe(first);
    llm.release();
    expect(() => llm.reply(card, messages)).toThrow('release');
  }, 30_000);

  it('種が同じなら、同じ返事を選ぶ', async () => {
    const replies = [];
    for (let i = 0; i < 2; i++) {
      const llm = await loadChibiLlm({ loadModel, seed: 7 });
      replies.push(llm.reply('名前はケイ。', [{ role: 'user', content: '趣味は何？' }]));
      llm.release();
    }
    expect(replies[0]).toBe(replies[1]);
  }, 30_000);
});
