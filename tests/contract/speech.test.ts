import { buildSpeechEngine } from '../../src/speech/engine.js';
import { FakeModels, frames, ScriptedAudio, VOICE } from '../support/speech.js';
import { describeSpeechContract } from './speech.contract.js';

// 音声認識のモデルだけを作り物にし、発話区間の切り出しと組み立ては本物を通す。
describeSpeechContract('witcore/speech', (script) => {
  const audio = script.map(({ segments }) => segments.flatMap(() => [frames(VOICE, 20), frames(0, 30)]));
  const models = new FakeModels(script.flatMap(({ segments }) => segments.map((s) => s.text)));
  return buildSpeechEngine(new ScriptedAudio(audio), () => Promise.resolve(models), {
    mode: 'reazonspeech',
    modelVersion: 'test',
  });
});
