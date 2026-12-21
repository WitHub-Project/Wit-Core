export interface SpeechInitOptions {
  readonly lang: 'ja-JP';
  /** 認識の補正に使う語（人の名前や読み、専門用語など。アプリが渡す）。`reazonspeech` では使わない。 */
  readonly hints?: readonly string[];
  /** メモリの少ない端末（端末内認識に限る）。端末内認識がまだないので、今は指定しても変わらない。 */
  readonly lowMemory?: boolean;
}

export interface SpeechInitResult {
  /** 今あるのは `reazonspeech` だけ。 */
  readonly mode: 'native-local' | 'whisper' | 'reazonspeech';
  readonly modelVersion: string;
}

export interface SpeechSegment {
  readonly text: string;
  /** 認識の信頼度（0〜1）。 */
  readonly confidence: number;
  readonly startMs: number;
  readonly endMs: number;
}

export interface SpeechEngine {
  /** 端末の対応を調べ、使う方式を決める。 */
  init(opts: SpeechInitOptions): Promise<SpeechInitResult>;
  /** ボタンを押したときに呼ぶ。切れ目ごとに onSegment が呼ばれる。 */
  start(onSegment: (s: SpeechSegment) => void): void;
  /** ボタンを離したときに呼ぶ。音声のバッファはこの中で破棄される。 */
  stop(): Promise<SpeechSegment | null>;
  dispose(): void;
}
