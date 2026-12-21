/**
 * SpeechEngine の契約テスト。使う側の Village Log の `tests/contract/witcore.contract.ts`（148e1f0）から
 * `describeSpeechContract` を写したもの。違いは型の読み込み元と、方式に `reazonspeech` を足したことだけ。向こうが変わったら写し直す。
 */
import { describe, expect, it } from 'vitest';
import type { SpeechEngine, SpeechSegment } from '../../src/speech/index.js';

export interface SpeechScript {
  readonly segments: readonly SpeechSegment[];
  readonly final: SpeechSegment | null;
}

/**
 * SpeechEngine の契約。create には「1回目は segments を流して final を返し、2回目は何も聞き取れない」台本を渡す。
 * 本物のエンジンでは、固定の音声を流す仕組みで同じ台本を再現する。
 */
export function describeSpeechContract(
  name: string,
  create: (script: readonly SpeechScript[]) => SpeechEngine,
): void {
  const seg = (text: string, startMs: number): SpeechSegment => ({
    text,
    confidence: 0.9,
    startMs,
    endMs: startMs + 800,
  });
  const script: SpeechScript[] = [
    { segments: [seg('私は', 0), seg('占い師です', 900)], final: seg('私は占い師です', 0) },
    { segments: [], final: null },
  ];
  describe(`SpeechEngine の契約: ${name}`, () => {
    it('init が方式とモデルの版を返す', async () => {
      const e = create(script);
      const r = await e.init({ lang: 'ja-JP', hints: ['アリス', '占い師'] });
      expect(['native-local', 'whisper', 'reazonspeech']).toContain(r.mode);
      expect(r.modelVersion).not.toBe('');
      e.dispose();
    });
    it('押している間に切れ目が順に届き、離すと確定する', async () => {
      const e = create(script);
      await e.init({ lang: 'ja-JP' });
      const got: SpeechSegment[] = [];
      e.start((s) => got.push(s));
      const final = await e.stop();
      expect(got.map((s) => s.text)).toEqual(['私は', '占い師です']);
      expect(final?.text).toBe('私は占い師です');
      for (const s of [...got, final!]) {
        expect(s.confidence).toBeGreaterThanOrEqual(0);
        expect(s.confidence).toBeLessThanOrEqual(1);
        expect(s.endMs).toBeGreaterThanOrEqual(s.startMs);
      }
      e.dispose();
    });
    it('聞き取れなければ null。続けて押せる', async () => {
      const e = create(script);
      await e.init({ lang: 'ja-JP', lowMemory: true });
      e.start(() => undefined);
      await e.stop();
      e.start(() => undefined);
      expect(await e.stop()).toBeNull();
      e.dispose();
    });
    it('押さずに離しても null', async () => {
      const e = create(script);
      await e.init({ lang: 'ja-JP' });
      expect(await e.stop()).toBeNull();
      e.dispose();
    });
  });
}
