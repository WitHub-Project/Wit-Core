import { describe, expect, it } from 'vitest';
import { Segmenter, VAD_WINDOW } from '../../src/speech/index.js';
import type { SegmentEvent } from '../../src/speech/index.js';

const probs = (value: number, n: number) => Array<number>(n).fill(value);
const run = (seg: Segmenter, ps: number[]): SegmentEvent[] =>
  ps.flatMap((p) => seg.push(new Float32Array(VAD_WINDOW), p));
const types = (events: SegmentEvent[]) => events.map((e) => e.type);

describe('Segmenter', () => {
  it('話し声の後に800msの無音で区間を締める', () => {
    const seg = new Segmenter({ endSilenceMs: 800, preRollMs: 96 });
    const events = run(seg, [...probs(0.1, 4), ...probs(0.9, 30), ...probs(0.05, 25)]);
    expect(types(events)).toEqual(['start', 'end']);
    // 前置き3窓＋話し声30窓＋無音25窓
    expect(events[1]).toMatchObject({ durationMs: 58 * 32, atMs: 59 * 32 });
  });

  it('短すぎる音は捨てる', () => {
    const seg = new Segmenter({ minSpeechMs: 250 });
    expect(types(run(seg, [...probs(0.9, 2), ...probs(0, 30)]))).toEqual(['start', 'discard']);
  });

  it('途中の短い無音では切らない', () => {
    const seg = new Segmenter({ endSilenceMs: 800 });
    expect(types(run(seg, [...probs(0.9, 10), ...probs(0.1, 10), ...probs(0.9, 10)]))).toEqual(['start']);
    expect(types(seg.flush())).toEqual(['end']);
  });

  it('最大の長さで区切る', () => {
    const events = run(new Segmenter({ maxSpeechMs: 1000 }), probs(0.9, 40));
    expect(events.filter((e) => e.type === 'end')).toHaveLength(1);
  });

  it('使い終わった窓をゼロで埋める', () => {
    const seg = new Segmenter({ preRollMs: 32 });
    const windows = [0.1, 0.1, 0.9, 0.9].map((p) => {
      const w = new Float32Array(VAD_WINDOW).fill(0.5);
      seg.push(w, p);
      return w;
    });
    const zeroed = () => windows.map((w) => w.every((x) => x === 0));
    expect(zeroed()).toEqual([true, false, false, false]); // 前置きからあふれた窓
    seg.reset();
    expect(zeroed()).toEqual([true, true, true, true]);
  });
});
