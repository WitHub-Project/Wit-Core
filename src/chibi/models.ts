import type { ModelFile } from '../shared/models.js';

// 版・大きさ・ハッシュは、chibi-runtime の一覧（catalog）と同じ。食い違いはテストで見張る。
const ASR_REVISION = 'bee9f64dd4298ae1edae0ddcab22ff058512387f';
const TTS_REVISION = 'f1d97065f3bd87586e2af41aef24e9acc8569c95';
const YOMI_REVISION = 'd76d99c3c193db5bdd3086cb1723e80fb70749fd';
const LLM_REVISION = '24b42ce1025c08974bf3689560afd748e1009015';
const base = (name: string, revision: string) =>
  `https://huggingface.co/simulacra-inc/${name}/resolve/${revision}`;

/** 変えると結果が変わる。変えるときはマイナー版を上げる。 */
export const CHIBI_ASR_VERSION = `chibi-asr-int8@${ASR_REVISION.slice(0, 7)}`;
export const CHIBI_TTS_VERSION = `chibi-tts-int4@${TTS_REVISION.slice(0, 7)}+chibi-yomi-int4@${YOMI_REVISION.slice(0, 7)}`;
export const CHIBI_LLM_VERSION = `chibi-llm-int8@${LLM_REVISION.slice(0, 7)}`;

export const chibiModelFiles = {
  asr: {
    id: 'chibi-asr',
    path: 'chibi/chibi-asr-int8.gguf',
    url: `${base('chibi-asr', ASR_REVISION)}/chibi-runtime/chibi-asr-int8.gguf`,
    size: 30045184,
    sha256: 'bdf20f38572f970f72bda717acc3f0024db5cf0cf1217483dd848fe472cd50f1',
    license: 'Apache-2.0',
  },
  tts: {
    id: 'chibi-tts',
    path: 'chibi/chibi-tts-int4.gguf',
    url: `${base('chibi-tts', TTS_REVISION)}/chibi-runtime/chibi-tts-int4.gguf`,
    size: 3100096,
    sha256: '1679d028b8a70e3fe5838b1b96be94ec3f97dd375dfd7122b038b9cdd1004fe2',
    license: 'Apache-2.0',
  },
  yomi: {
    id: 'chibi-yomi',
    path: 'chibi/chibi-yomi-int4.gguf',
    url: `${base('chibi-yomi', YOMI_REVISION)}/chibi-runtime/chibi-yomi-int4.gguf`,
    size: 6764960,
    sha256: 'a3257c28c7c8666c9918bcd59e9865098d94382af58bb515198816bade85a873',
    license: 'Apache-2.0',
  },
  words: {
    id: 'chibi-yomi-words',
    path: 'chibi/chibi-yomi-words.tsv',
    url: `${base('chibi-yomi', YOMI_REVISION)}/words.tsv`,
    size: 193974,
    sha256: '81fe65501b38d1428b8b23b721163d4cd80a2add9789f30fa1b66f799c0e5c3e',
    license: 'Apache-2.0',
  },
  llm: {
    id: 'chibi-llm',
    path: 'chibi/chibi-llm-int8.gguf',
    url: `${base('chibi-llm', LLM_REVISION)}/chibi-runtime/chibi-llm-int8.gguf`,
    size: 71323680,
    sha256: '4629f42ca4353183c39101253eaa1a05ef811c18c42999d584748f9438bfba4e',
    license: 'Apache-2.0',
  },
} as const satisfies Record<string, ModelFile>;

/** chibi/asr が使うモデルのファイル。アプリが配信・取得・保存するときの一覧。 */
export const chibiAsrModels: readonly ModelFile[] = [chibiModelFiles.asr];
/** chibi/tts が使うモデルのファイル（声・読み・英単語の辞書）。 */
export const chibiTtsModels: readonly ModelFile[] = [
  chibiModelFiles.tts,
  chibiModelFiles.yomi,
  chibiModelFiles.words,
];
/** chibi/llm が使うモデルのファイル。 */
export const chibiLlmModels: readonly ModelFile[] = [chibiModelFiles.llm];
