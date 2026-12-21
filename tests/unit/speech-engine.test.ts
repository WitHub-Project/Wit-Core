import { describe, expect, it } from 'vitest';
import { buildSpeechEngine } from '../../src/speech/engine.js';
import type { AudioSource } from '../../src/speech/engine.js';
import type { SpeechSegment } from '../../src/speech/index.js';
import { FakeModels, frames, ScriptedAudio, VOICE } from '../support/speech.js';

const result = { mode: 'reazonspeech', modelVersion: 'test' } as const;
const noop = () => undefined;

async function ready(audio: AudioSource, models: FakeModels) {
  const engine = buildSpeechEngine(audio, () => Promise.resolve(models), result);
  await engine.init({ lang: 'ja-JP' });
  return engine;
}

describe('押してから離すまで', () => {
  it('無音で区切れない残りも、離したときに文字にする', async () => {
    const engine = await ready(new ScriptedAudio([[frames(VOICE, 20)]]), new FakeModels(['はい']));
    const got: SpeechSegment[] = [];
    engine.start((s) => got.push(s));
    expect(await engine.stop()).toEqual({ text: 'はい', confidence: 0.9, startMs: 0, endMs: 640 });
    expect(got).toHaveLength(1);
  });

  it('届く音の長さが窓とずれていても同じ結果になる', async () => {
    const whole = Float32Array.from([...frames(VOICE, 20), ...frames(0, 30), ...frames(VOICE, 20)]);
    const pieces: Float32Array[] = [];
    for (let i = 0; i < whole.length; i += 700) pieces.push(whole.slice(i, i + 700));
    const run = async (chunks: Float32Array[]) => {
      const engine = await ready(new ScriptedAudio([chunks]), new FakeModels(['あ', 'い']));
      engine.start(noop);
      return engine.stop();
    };
    const expected = await run([whole]);
    expect(expected?.text).toBe('あい');
    expect(await run(pieces)).toEqual(expected);
  });

  it('時刻は押すたびに0から数える', async () => {
    const press = () => [frames(0, 10), frames(VOICE, 20)];
    const engine = await ready(new ScriptedAudio([press(), press()]), new FakeModels(['一', '二']));
    engine.start(noop);
    const first = await engine.stop();
    engine.start(noop);
    const second = await engine.stop();
    expect(second).toEqual({ ...first, text: '二' });
  });

  it('離した直後に押しても、前の録音が止まってから次を始め、混ざらない', async () => {
    const calls: string[] = [];
    let recording: ((samples: Float32Array) => void) | undefined;
    const tick = () => new Promise((done) => setTimeout(done, 1));
    // 止めるのに時間がかかり、止めると音が届かなくなる取り込み口。
    const audio: AudioSource = {
      start: (onFrame) => {
        calls.push('start');
        recording = onFrame;
      },
      stop: async () => {
        await tick();
        recording?.(frames(VOICE, 20));
        recording = undefined;
        calls.push('stop');
      },
    };
    const engine = await ready(audio, new FakeModels(['一', '二']));
    engine.start(noop);
    const first = engine.stop();
    engine.start(noop);
    const second = engine.stop();
    expect([(await first)?.text, (await second)?.text]).toEqual(['一', '二']);
    expect(calls).toEqual(['start', 'stop', 'start', 'stop']);
  });
});

describe('音声のバッファ', () => {
  it('stop の中でゼロで埋める', async () => {
    const audio = new ScriptedAudio([[frames(VOICE, 20), frames(0.1, 30), frames(VOICE, 5), frames(0.1, 8)]]);
    const models = new FakeModels(['はい']);
    const engine = await ready(audio, models);
    engine.start(noop);
    await engine.stop();
    expect(models.heard).toEqual([true]);
    for (const buffer of [...models.windows, ...models.samples])
      expect(buffer.every((x) => x === 0)).toBe(true);
    expect(audio.stopped).toBe(1);
  });

  it('認識に失敗してもゼロで埋め、stop が reject する。続けて押せる', async () => {
    const models = new FakeModels(['二回目']);
    const transcribe = models.asr.transcribe;
    models.asr.transcribe = (s) => {
      models.samples.push(s);
      models.asr.transcribe = transcribe;
      return Promise.reject(new Error('認識の失敗'));
    };
    const press = () => [frames(VOICE, 20), frames(0, 30), frames(VOICE, 20)];
    const engine = await ready(new ScriptedAudio([press(), [frames(VOICE, 20)]]), models);
    engine.start(noop);
    await expect(engine.stop()).rejects.toThrow('認識の失敗');
    for (const buffer of [...models.windows, ...models.samples])
      expect(buffer.every((x) => x === 0)).toBe(true);
    engine.start(noop);
    expect((await engine.stop())?.text).toBe('二回目');
  });

  it('離した後に届いた音は使わない', async () => {
    const audio = new ScriptedAudio();
    const models = new FakeModels(['はい']);
    const engine = await ready(audio, models);
    engine.start(noop);
    await engine.stop();
    audio.onFrame!(frames(VOICE, 20));
    engine.start(noop);
    expect(await engine.stop()).toBeNull();
    expect(models.windows).toHaveLength(0);
  });
});

describe('状態と失敗', () => {
  it('init の前・押している間・dispose の後は start できない', async () => {
    const engine = buildSpeechEngine(new ScriptedAudio(), () => Promise.resolve(new FakeModels()), result);
    expect(() => engine.start(noop)).toThrow('init');
    await engine.init({ lang: 'ja-JP' });
    engine.start(noop);
    expect(() => engine.start(noop)).toThrow('stop');
    engine.dispose();
    expect(() => engine.start(noop)).toThrow('dispose');
    await expect(engine.init({ lang: 'ja-JP' })).rejects.toThrow('dispose');
  });

  it('モデルの読み込みに失敗しても、もう一度 init できる', async () => {
    let n = 0;
    const load = () => (n++ ? Promise.resolve(new FakeModels()) : Promise.reject(new Error('取得の失敗')));
    const engine = buildSpeechEngine(new ScriptedAudio(), load, result);
    await expect(engine.init({ lang: 'ja-JP' })).rejects.toThrow('取得の失敗');
    expect(await engine.init({ lang: 'ja-JP' })).toEqual(result);
  });

  it('マイクを開けなかったことは stop で伝わる', async () => {
    const audio: AudioSource = { start: () => Promise.reject(new Error('許可がない')), stop: noop };
    const engine = await ready(audio, new FakeModels());
    engine.start(noop);
    await expect(engine.stop()).rejects.toThrow('許可がない');
  });

  it('押している間に dispose すると、録音を止め、文字にせず、モデルを解放する', async () => {
    const audio = new ScriptedAudio([[frames(VOICE, 20)]]);
    const models = new FakeModels(['はい']);
    const engine = await ready(audio, models);
    engine.start(() => expect.unreachable());
    engine.dispose();
    await expect.poll(() => models.released).toBe(2);
    expect(audio.stopped).toBe(1);
    expect(models.samples).toHaveLength(0);
    expect(await engine.stop()).toBeNull();
  });

  it('読み込みの途中で dispose しても、モデルを解放する', async () => {
    const models = new FakeModels();
    const engine = buildSpeechEngine(new ScriptedAudio(), () => Promise.resolve(models), result);
    const init = engine.init({ lang: 'ja-JP' });
    engine.dispose();
    await init;
    await expect.poll(() => models.released).toBe(2);
    expect(() => engine.start(noop)).toThrow('dispose');
  });
});
