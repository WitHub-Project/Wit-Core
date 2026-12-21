import { describe, expect, it } from 'vitest';
import { createEmbedder } from '../../src/embed/index.js';
import type { Ort } from '../../src/embed/index.js';
import * as node from '../../src/embed/node.js';

const vec = (...xs: number[]) => Float32Array.from(xs);
const create = (loadModel = () => Promise.resolve(new Uint8Array(3))) =>
  createEmbedder({ ort: {} as Ort, loadModel });

describe('similarity', () => {
  const embedder = create();
  const similarity = (a: Float32Array, b: Float32Array) => embedder.similarity(a, b);

  it('長さに左右されないコサイン類似度', () => {
    expect(similarity(vec(1, 0), vec(5, 0))).toBe(1);
    expect(similarity(vec(1, 0), vec(0, 2))).toBe(0);
    expect(similarity(vec(1, 1), vec(-3, -3))).toBeCloseTo(-1, 9);
  });

  it('零ベクトルとは0。次元が違えば RangeError', () => {
    expect(similarity(vec(0, 0), vec(1, 0))).toBe(0);
    expect(() => similarity(vec(1), vec(1, 0))).toThrow(RangeError);
  });
});

it('Node の入り口は同じ実装', () => {
  expect(node.createEmbedder).toBe(createEmbedder);
});

describe('init', () => {
  it('中身が違うモデルは使わない', async () => {
    await expect(create().init({ tier: 'standard' })).rejects.toThrow('ハッシュが一致しない');
  });

  it('モデルを読めなければ、その失敗を伝える。前に embed は呼べない', async () => {
    const e = create(() => Promise.reject(new Error('オフライン')));
    await expect(e.embed(['文'])).rejects.toThrow('init');
    await expect(e.init({ tier: 'light' })).rejects.toThrow('オフライン');
    await expect(e.embed(['文'])).rejects.toThrow('init');
  });
});
