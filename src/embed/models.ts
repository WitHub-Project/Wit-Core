import type { ModelFile } from '../shared/models.js';

const REVISION = 'cdf9391f1ff2198daa8f63f7ccf97d7b3e7415a0';
const BASE = `https://huggingface.co/sirasagi62/ruri-v3-30m-ONNX/resolve/${REVISION}`;

/** 変えるとベクトルが変わる。変えるときはマイナー版を上げる。 */
export const EMBED_MODEL_VERSION = `ruri-v3-30m-quantized@${REVISION.slice(0, 7)}`;

export const embedModelFiles = {
  model: {
    id: 'embed-model',
    path: 'embed/model_quantized.onnx',
    url: `${BASE}/onnx/model_quantized.onnx`,
    size: 37142404,
    sha256: '3d374a6245afef3c1710f942b25aad6b341504ba13fc82a85a844eb37b33120d',
    license: 'Apache-2.0',
  },
  tokenizer: {
    id: 'embed-tokenizer',
    path: 'embed/tokenizer.json',
    url: `${BASE}/tokenizer.json`,
    size: 6724873,
    sha256: '0a94ac9a0a02c067bdef25b72ae9f4ee33f48f552e55988d444f6d25eeb1d062',
    license: 'Apache-2.0',
  },
  tokenizerConfig: {
    id: 'embed-tokenizer-config',
    path: 'embed/tokenizer_config.json',
    url: `${BASE}/tokenizer_config.json`,
    size: 3779,
    sha256: '34004511993472f15c7202074284c57788c161fb6567de164b8e0c0266f155e4',
    license: 'Apache-2.0',
  },
} as const satisfies Record<string, ModelFile>;

/** embed が使うモデルのファイル。アプリが配信・取得・保存するときの一覧。 */
export const embedModels: readonly ModelFile[] = Object.values(embedModelFiles);
