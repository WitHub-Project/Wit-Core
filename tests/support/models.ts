import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import * as ort from 'onnxruntime-web';
import type { LoadModel, ModelFile } from '../../src/embed/index.js';

const cache = resolve(import.meta.dirname, '../../.cache');
ort.env.wasm.numThreads = 1;
ort.env.logLevel = 'error';

export { ort };
export const loadModel: LoadModel = (file) => readFile(resolve(cache, 'models', file.path));
/** `pnpm models:fetch` で取得してあるか。 */
export const fetched = (files: readonly ModelFile[]) =>
  files.every((f) => existsSync(resolve(cache, 'models', f.path)));
/** `node scripts/make-test-audio.mjs` で作った、2つの文を間を空けて読む音。 */
export const testAudio = resolve(cache, 'audio/two-sentences.wav');
