// 本物のモデルを使うテスト。pnpm models:fetch と node scripts/make-test-audio.mjs の後だけ動く。
import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { createSpeechEngine, speechModels } from '../../src/speech/index.js';
import type { SpeechSegment } from '../../src/speech/index.js';
import { fetched, loadModel, ort, testAudio } from '../support/models.js';
import { decodeWav } from '../support/wav.js';

describe.skipIf(!fetched(speechModels) || !existsSync(testAudio))('本物のモデル', () => {
  it('間で区切って文字にし、離すと全体を返す。無音なら null', async () => {
    const samples = decodeWav(readFileSync(testAudio));
    const presses = [samples, new Float32Array(32000)];
    const engine = createSpeechEngine({
      ort,
      loadModel,
      audio: {
        start: (onFrame) => {
          const press = presses.shift()!;
          for (let i = 0; i < press.length; i += 1000) onFrame(press.slice(i, i + 1000));
        },
        stop: () => undefined,
      },
    });
    expect((await engine.init({ lang: 'ja-JP' })).mode).toBe('reazonspeech');
    const got: SpeechSegment[] = [];
    engine.start((s) => got.push(s));
    const final = await engine.stop();
    expect(got).toHaveLength(2);
    expect(got[0]!.text).toContain('天気');
    expect(got[1]!.text).toContain('帰りたい');
    expect(final!.text).toBe(got.map((s) => s.text).join(''));
    expect(got[1]!.startMs).toBeGreaterThanOrEqual(got[0]!.endMs);
    engine.start(() => undefined);
    expect(await engine.stop()).toBeNull();
    engine.dispose();
  }, 60_000);
});
