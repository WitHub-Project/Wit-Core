import { Tokenizer as HfTokenizer } from '@huggingface/tokenizers';
import { loadVerified, loadVerifiedText } from '../shared/models.js';
import type { LoadModel } from '../shared/models.js';
import type { InferenceSession, Ort } from '../shared/ort.js';
import { EMBED_MODEL_VERSION, embedModelFiles } from './models.js';
import { cosine, normalize } from './similarity.js';
import type { Embedder, EmbedderInitResult } from './types.js';

const MAX_TOKENS = 128;

interface Tokenizer {
  encode(text: string): { readonly ids: number[] };
}
// パッケージの型定義は拡張子のない相対パスで書かれていて、NodeNext では解決できない。使う分だけ型を付ける。
const Tokenizer = HfTokenizer as unknown as new (json: object, config: object) => Tokenizer;

export interface EmbedderOptions {
  readonly ort: Ort;
  /** `embedModels` のファイルの中身を返す関数。 */
  readonly loadModel: LoadModel;
}

/**
 * 文の埋め込みを作る（ruri-v3-30m の量子化 ONNX、256次元）。ブラウザ・Worker・Node で同じ実装。
 *
 * - ベクトルは長さ1にそろえてある
 * - 意味の近さ（対称の比較）に使うので、ruri-v3 の接頭辞は付けない
 * - 128トークンより長い文は、後ろを切って計算する
 */
export function createEmbedder({ ort, loadModel }: EmbedderOptions): Embedder {
  let loading: Promise<{ model: RuriModel; result: EmbedderInitResult }> | undefined;

  const load = async () => {
    const model = await RuriModel.load(ort, loadModel);
    // 準備運転を兼ねて、次元を調べる。
    const { length: dim } = await model.embed('こんにちは');
    return { model, result: { modelVersion: EMBED_MODEL_VERSION, dim } };
  };

  return {
    // モデルは今は1つだけなので、tier が light でも同じものを使う。
    async init() {
      loading ??= load();
      try {
        return (await loading).result;
      } catch (e) {
        loading = undefined; // 取得の失敗などのあと、もう一度 init できるように
        throw e;
      }
    },
    async embed(texts) {
      if (!loading) throw new Error('witcore: embed の前に init を呼ぶ');
      const { model } = await loading;
      const vectors: Float32Array[] = [];
      for (const text of texts) vectors.push(await model.embed(text));
      return vectors;
    },
    similarity: cosine,
  };
}

class RuriModel {
  private constructor(
    private readonly ort: Ort,
    private readonly session: InferenceSession,
    private readonly tokenizer: Tokenizer,
  ) {}

  static async load(ort: Ort, loadModel: LoadModel): Promise<RuriModel> {
    const json = JSON.parse(await loadVerifiedText(loadModel, embedModelFiles.tokenizer)) as object;
    const config = JSON.parse(await loadVerifiedText(loadModel, embedModelFiles.tokenizerConfig)) as object;
    const session = await ort.InferenceSession.create(await loadVerified(loadModel, embedModelFiles.model), {
      executionProviders: ['wasm'],
      graphOptimizationLevel: 'all',
    });
    return new RuriModel(ort, session, new Tokenizer(json, config));
  }

  async embed(text: string): Promise<Float32Array> {
    const ids = this.tokenize(text);
    const dims = [1, ids.length];
    const out = await this.session.run({
      input_ids: new this.ort.Tensor('int64', BigInt64Array.from(ids, BigInt), dims),
      attention_mask: new this.ort.Tensor('int64', new BigInt64Array(ids.length).fill(1n), dims),
    });
    return normalize(new Float32Array(out.sentence_embedding!.data as Float32Array));
  }

  private tokenize(text: string): number[] {
    const { ids } = this.tokenizer.encode(text);
    if (ids.length <= MAX_TOKENS) return ids;
    // 末尾の </s> を残して切る。
    return [...ids.slice(0, MAX_TOKENS - 1), ids.at(-1)!];
  }
}
