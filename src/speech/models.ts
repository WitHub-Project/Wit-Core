import type { ModelFile } from '../shared/models.js';

const REVISION = '291488c8151be24d7da4bf7af26e533fad96e407';
const BASE = `https://huggingface.co/reazon-research/reazonspeech-k2-v2/resolve/${REVISION}`;

/** 変えると文字起こしが変わる。変えるときはマイナー版を上げる。 */
export const SPEECH_MODEL_VERSION = `reazonspeech-k2-v2-int8@${REVISION.slice(0, 7)}+silero-vad-v6.3`;

export const speechModelFiles = {
  vad: {
    id: 'vad',
    path: 'vad/silero_vad_16k.onnx',
    url: 'https://raw.githubusercontent.com/snakers4/silero-vad/v6.3/src/silero_vad/data/silero_vad_16k_op15.onnx',
    size: 1250932,
    sha256: '59892301a48e373121ff29ef512598b4e5ff7ebba1a461e05d490fb3c21b354b',
    license: 'MIT',
  },
  encoder: {
    id: 'asr-encoder',
    path: 'asr/encoder.int8.onnx',
    url: `${BASE}/encoder-epoch-99-avg-1.int8.onnx`,
    size: 154670139,
    sha256: '2c7bd08a8a99f9ddd0d9e458456577b1f6279214e51426f114f9eced44c54e1d',
    license: 'Apache-2.0',
  },
  decoder: {
    id: 'asr-decoder',
    path: 'asr/decoder.int8.onnx',
    url: `${BASE}/decoder-epoch-99-avg-1.int8.onnx`,
    size: 2959337,
    sha256: '8f0bff94d38797b03b762634ed03211a8e303d06cc4603cdd0cf4199d6eb1485',
    license: 'Apache-2.0',
  },
  joiner: {
    id: 'asr-joiner',
    path: 'asr/joiner.int8.onnx',
    url: `${BASE}/joiner-epoch-99-avg-1.int8.onnx`,
    size: 2696970,
    sha256: '49cc7ea1d3d35a40a27442db5e89996da64bf0e683a903dce76e99e57a12e4de',
    license: 'Apache-2.0',
  },
  tokens: {
    id: 'asr-tokens',
    path: 'asr/tokens.txt',
    url: `${BASE}/tokens.txt`,
    size: 45754,
    sha256: '2c3ac659818a48a0c04010e0593bbc4d7c8a24a054340b01131499c05fd52def',
    license: 'Apache-2.0',
  },
} as const satisfies Record<string, ModelFile>;

/** speech が使うモデルのファイル。アプリが配信・取得・保存するときの一覧。 */
export const speechModels: readonly ModelFile[] = Object.values(speechModelFiles);
