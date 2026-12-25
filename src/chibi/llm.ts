import { load } from 'chibi-runtime/llm';
import { loadVerified } from '../shared/models.js';
import type { LoadModel } from '../shared/models.js';
import { CHIBI_LLM_VERSION, chibiModelFiles } from './models.js';

export { chibiLlmModels } from './models.js';
export type { LoadModel, ModelFile, ModelSource } from '../shared/models.js';

export interface ChibiMessage {
  readonly role: 'user' | 'assistant';
  readonly content: string;
}

export interface ChibiReplyOptions {
  /** いつも一番ありそうな語を選ぶ（同じ入力に同じ返事をする）。 */
  readonly greedy?: boolean;
  readonly temperature?: number;
  readonly topK?: number;
  readonly topP?: number;
  /** 同じ語の繰り返しを抑える強さ。1で抑えない。 */
  readonly penalty?: number;
  /** 返事の長さの上限（トークン）。 */
  readonly max?: number;
}

/** 計算の間は呼んだスレッドが止まるので、Worker で使う。 */
export interface ChibiLlm {
  readonly modelVersion: string;
  /**
   * 人物になりきって返事をする。
   *
   * @param card 人物の説明（名前・年齢・一人称・口調・好きなものなどを1文で）
   * @param messages これまでのやり取り。user で始まり、交互に並び、user で終わる。使うのは最後の4往復まで
   */
  reply(card: string, messages: readonly ChibiMessage[], options?: ChibiReplyOptions): string;
  release(): void;
}

export interface ChibiLlmOptions {
  /** `chibiLlmModels` のファイルの中身を返す関数。 */
  readonly loadModel: LoadModel;
  /** 返事の選び方の乱数の種（0以上の整数）。省くと毎回変わる。 */
  readonly seed?: number;
}

/** chibi-llm を読み込む。 */
export async function loadChibiLlm({ loadModel, seed }: ChibiLlmOptions): Promise<ChibiLlm> {
  const chat = await load(
    await loadVerified(loadModel, chibiModelFiles.llm),
    seed === undefined ? {} : { seed },
  );
  let released = false;

  return {
    modelVersion: CHIBI_LLM_VERSION,
    reply(card, messages, replyOptions = {}) {
      if (released) throw new Error('witcore: release の後は使えない');
      return chat.reply(card, [...messages], replyOptions);
    },
    release() {
      if (released) return;
      released = true;
      chat.llm.free();
    },
  };
}
