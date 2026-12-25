import { catalog, urlOf } from 'chibi-runtime';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { chibiAsrModels, loadChibiAsr } from '../../src/chibi/asr.js';
import { chibiLlmModels, loadChibiLlm } from '../../src/chibi/llm.js';
import { chibiTtsModels, loadChibiTts } from '../../src/chibi/tts.js';
import type * as Models from '../../src/shared/models.js';

const fake = vi.hoisted(() => ({
  loaded: 0,
  freed: [] as string[],
  heard: [] as Int16Array[],
  copies: [] as number[][],
  result: {},
  pushed: {},
}));

vi.mock('chibi-runtime/asr', () => {
  const hear = (pcm: Int16Array, json: object) => {
    fake.heard.push(pcm);
    fake.copies.push([...pcm]);
    return JSON.stringify(json);
  };
  return {
    load: () => {
      fake.loaded++;
      return Promise.resolve({
        recognize: (pcm: Int16Array) => hear(pcm, fake.result),
        listen: () => ({
          push: (pcm: Int16Array) => hear(pcm, fake.pushed),
          finish: () => JSON.stringify(fake.pushed),
          free: () => fake.freed.push('listener'),
        }),
        free: () => fake.freed.push('recognizer'),
      });
    },
  };
});
// 中身の検査だけを外す。検査そのものは「渡された中身が違えば」のテストで見る。
const real = vi.hoisted(() => ({ verify: false }));
vi.mock('../../src/shared/models.js', async (original) => {
  const actual = await original<typeof Models>();
  return {
    ...actual,
    loadVerified: (...args: Parameters<typeof actual.loadVerified>) =>
      real.verify ? actual.loadVerified(...args) : Promise.resolve(new Uint8Array()),
  };
});

const loadModel = () => Promise.resolve(new Uint8Array([1, 2, 3]));
const recognized = (over: object) => ({ sel: '', ctc: '', kana: '', cands: [], ...over });

afterEach(() => {
  real.verify = false;
  Object.assign(fake, { loaded: 0, freed: [], heard: [], copies: [], result: {}, pushed: {} });
});

describe('モデルの一覧', () => {
  it('chibi-runtime が決めている版・大きさ・ハッシュと同じ', () => {
    const files = catalog.models.flatMap((m) =>
      m.files.map((f) => ({ url: urlOf(`${m.name}:${f.type}`), size: f.size, sha256: f.sha256 })),
    );
    for (const { url, size, sha256 } of [...chibiAsrModels, ...chibiTtsModels, ...chibiLlmModels])
      expect(files).toContainEqual({ url, size, sha256 });
  });

  it('渡された中身が違えば、読み込まずに失敗する', async () => {
    real.verify = true;
    await expect(loadChibiAsr({ loadModel })).rejects.toThrow('chibi-asr のハッシュ');
    await expect(loadChibiTts({ loadModel })).rejects.toThrow('ハッシュ');
    await expect(loadChibiLlm({ loadModel })).rejects.toThrow('chibi-llm のハッシュ');
    expect(fake.loaded).toBe(0);
  });
});

describe('chibi/asr', () => {
  it('選んだ候補の文字・読み・信頼度を返す', async () => {
    fake.result = recognized({
      sel: '晴れ',
      ctc: 'はれ',
      kana: 'ハレ',
      cands: [
        ['はれ', -9, -9, 2, 'ctc'],
        ['晴れ', Math.log(0.5) * 3, -1, 2, 'beam'],
      ],
    });
    const asr = await loadChibiAsr({ loadModel });
    const got = await asr.transcribe(new Float32Array(16000));
    expect(got).toMatchObject({ text: '晴れ', kana: 'ハレ', durationSec: 1 });
    expect(got.confidence).toBeCloseTo(0.5);
  });

  it('何も選ばれなければ CTC の文字を使い、候補にないものの信頼度は0', async () => {
    fake.result = recognized({ ctc: 'はい', kana: 'ハイ' });
    const asr = await loadChibiAsr({ loadModel });
    expect(await asr.transcribe(new Float32Array(10))).toMatchObject({ text: 'はい', confidence: 0 });
  });

  it('範囲を超えた音は切りそろえ、写しは消し、元の音には触らない', async () => {
    fake.result = recognized({});
    const asr = await loadChibiAsr({ loadModel });
    const samples = Float32Array.of(0, 0.5, 2, -2);
    await asr.transcribe(samples);
    expect(fake.copies).toEqual([[0, 16384, 32767, -32767]]);
    expect([...fake.heard[0]!]).toEqual([0, 0, 0, 0]);
    expect([...samples]).toEqual([0, 0.5, 2, -2]);
  });

  it('20秒を超える音は断る', async () => {
    fake.result = recognized({});
    const asr = await loadChibiAsr({ loadModel });
    await asr.transcribe(new Float32Array(16000 * 20));
    await expect(asr.transcribe(new Float32Array(16000 * 20 + 1))).rejects.toThrow(RangeError);
  });

  it('続く音は、話し終わった分と途中の文字を返す。聞き取れなかった分は除く', async () => {
    const asr = await loadChibiAsr({ loadModel });
    const listener = asr.listen();
    fake.pushed = {
      utterances: [
        { ...recognized({ sel: 'はい', kana: 'ハイ' }), start: 0.5, end: 1.25 },
        { ...recognized({}), start: 2, end: 3 },
      ],
      partial: 'そ',
    };
    const utterance = { text: 'はい', kana: 'ハイ', confidence: 0, startMs: 500, endMs: 1250 };
    expect(listener.push(new Float32Array(10))).toEqual({ utterances: [utterance], partial: 'そ' });
    expect(listener.finish()).toEqual([utterance]);
    expect(fake.freed).toEqual(['listener']);
    expect(() => listener.push(new Float32Array(10))).toThrow('finish');
  });

  it('release は聞いている途中のものも片付け、2度呼んでもよい。後は使えない', async () => {
    const asr = await loadChibiAsr({ loadModel });
    const listener = asr.listen();
    await asr.release();
    await asr.release();
    expect(fake.freed).toEqual(['listener', 'recognizer']);
    expect(() => listener.finish()).toThrow('release');
    expect(() => asr.listen()).toThrow('release');
    await expect(asr.transcribe(new Float32Array(10))).rejects.toThrow('release');
  });
});
