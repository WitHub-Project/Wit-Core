# witcore

端末の中だけで動く、音声認識・読み上げ・会話・文の埋め込み・採点の共通ライブラリ（`@withub-project/witcore`）。Village Log と寄り添いノートで共有する。

- **端末の外へ送らない。** 音声・テキスト・計算の結果を外へ送るコードも、外部の解析ツールも入れない
- **特定のアプリの言葉を持たない。** 分類項目・辞書・採点の要素と重み・定型文は、アプリから引数で渡す
- **使う部品だけを読み込む。** 部品ごとに入り口が分かれていて、互いを読み込まない（全部をまとめた入り口はない）

## 部品の状態

| 入り口 | 内容 | 状態 |
| --- | --- | --- |
| `@withub-project/witcore/scoring` | 重み付きの採点、型ごとの上位の選択、理由の要素、seed 付き乱数 | 初版あり |
| `@withub-project/witcore/embed` | 文の埋め込みと類似度（ruri-v3-30m、256次元） | 初版あり |
| `@withub-project/witcore/embed/node` | 同じものの Node 用の入り口（学習・評価用） | 初版あり |
| `@withub-project/witcore/speech` | 発話区間の検出（Silero VAD）と文字起こし（ReazonSpeech k2 v2） | 初版あり。ブラウザの端末内認識との切り替えは**未実装** |
| `@withub-project/witcore/chibi/asr` | 軽い音声認識（chibi-asr） | 初版あり |
| `@withub-project/witcore/chibi/tts` | 日本語の読み上げ（chibi-tts） | 初版あり |
| `@withub-project/witcore/chibi/llm` | 人物になりきる小さな会話（chibi-llm） | 初版あり |

embed と speech は、寄り添いノートの `packages/ml`（25ee943）から移した。同じ入力に同じ結果を返す。EXT-xx は Village Log の `docs/PLAN.md` のタスク番号。

## 入れ方

GitHub Packages にはまだ公開していない。それまでは、まとめたファイル（tgz）をアプリのリポジトリに入れて使う。トークンは要らない。

1. このリポジトリで `pnpm build && pnpm pack` を行う（`withub-project-witcore-<版>.tgz` ができる）
2. アプリの `vendor/` に置き、`package.json` に `"@withub-project/witcore": "file:vendor/withub-project-witcore-0.3.0.tgz"` と書く
3. アプリで `pnpm install` する。版を上げるときは、ファイルを差し替えて同じことをする（中身を変えたら、必ず版も変える）

公開後は GitHub Packages から取り込む。使う側の `.npmrc` に次の行を置き、読み取り権限（`read:packages`）のあるトークンで認証する。

```ini
@withub-project:registry=https://npm.pkg.github.com
```

このときは `package.json` に版をそのまま書く（`"@withub-project/witcore": "0.3.0"`。`^` `~` を付けない）。出力は ESM だけで、型定義が付く。

embed か speech を使うアプリは、`onnxruntime-web` も入れる（scoring と chibi だけなら要らない）。

## 使い方

### scoring

```ts
import { rank } from '@withub-project/witcore/scoring';

const picked = rank(
  [
    { id: 'a1', group: 'question', features: { fit: 0.9, repeated: 0 } },
    { id: 'a2', group: 'question', features: { fit: 0.8, repeated: 0 } },
    { id: 'b1', group: 'summary', features: { fit: 0.7, repeated: 1 } },
  ],
  { weights: { fit: 1, repeated: -0.5 }, groupBy: 'type', perGroup: 1, total: 3 },
  42, // seed（省ける）
);
// [
//   { id: 'a1', score: 0.9, topFactors: ['fit'] },
//   { id: 'b1', score: 0.2, topFactors: ['fit'] },  // score は小数の誤差を含む
// ]
```

- 点は「重み × 要素の値」の和。候補にない要素は0とみなす
- 点の高い順に見て、型（`group`）ごとに `perGroup` 件まで、合計 `total` 件まで選ぶ
- `topFactors` は、点を押し上げた（寄与が正の）要素を大きい順に3つまで。アプリはこれを理由の文に置き換える
- `groupBy` は、`group` に何を入れたかを示す名前。計算には使わない
- 点が有限の数にならないとき、`perGroup`・`total` が0以上の整数か `Infinity` でないときは `RangeError`

### モデルの渡し方（embed・speech・chibi）

witcore は通信しない。モデルの中身を返す関数（`loadModel`）をアプリが渡す。embed と speech には、実行環境（`ort`）も渡す。

```ts
import * as ort from 'onnxruntime-web/wasm'; // Node では 'onnxruntime-web'
import type { LoadModel } from '@withub-project/witcore/embed';

ort.env.wasm.numThreads = 1; // スレッド数などはアプリが決める

// 例: 自分の配信元の /models/ に置いたものを使う。端末への保存もここで行う
const loadModel: LoadModel = async (file) => {
  const res = await fetch(`/models/${file.path}`);
  if (!res.ok) throw new Error(`${file.id} を取得できない`);
  return res.arrayBuffer();
};
```

- 使うファイルの一覧は `embedModels`・`speechModels`・`chibiAsrModels`・`chibiTtsModels`・`chibiLlmModels`（置き場所・出どころの URL・大きさ・SHA-256・ライセンス）。配信の準備や、取得の進み具合の表示に使う
- `init`（chibi は `loadChibi…`）は、渡された中身の SHA-256 を確かめる。一覧と違えば reject する

| モデル | 使う部品 | 大きさ | ライセンス |
| --- | --- | --- | --- |
| ruri-v3-30m（量子化 ONNX）とトークナイザー | embed | 44MB | Apache-2.0 |
| ReazonSpeech k2 v2（int8） | speech | 160MB | Apache-2.0 |
| Silero VAD v6.3 | speech | 1MB | MIT |
| chibi-asr（int8） | chibi/asr | 30MB | Apache-2.0 |
| chibi-tts（int4）と chibi-yomi（int4）、英単語の辞書 | chibi/tts | 10MB | Apache-2.0 |
| chibi-llm（int8） | chibi/llm | 71MB | Apache-2.0 |

### embed

```ts
import { createEmbedder } from '@withub-project/witcore/embed'; // Node では '…/embed/node'

const embedder = createEmbedder({ ort, loadModel });
const { modelVersion, dim } = await embedder.init({ tier: 'standard' }); // dim は 256
const [a, b] = await embedder.embed(['おはよう', 'おはようございます']);
embedder.similarity(a, b); // コサイン類似度
```

- ベクトルは長さ1にそろえてある。作り置きするときは `modelVersion` も一緒に保存し、変わったら作り直す
- 128トークンより長い文は、後ろを切って計算する
- モデルは1つだけなので、`tier` が `light` でも `standard` と同じものを使う

### speech

```ts
import { createSpeechEngine } from '@withub-project/witcore/speech';

const engine = createSpeechEngine({
  ort,
  loadModel,
  audio: {
    start: (onFrame) => startCapture(onFrame), // アプリが作る。16kHz・モノラル・[-1,1] の Float32Array を渡す
    stop: () => stopCapture(),
  },
});
await engine.init({ lang: 'ja-JP' }); // { mode: 'reazonspeech', modelVersion }
engine.start((segment) => console.log(segment.text)); // ボタンを押したとき。無音で区切れるたびに呼ばれる
const final = await engine.stop(); // 離したとき。全体をつないだもの。聞き取れなければ null
engine.dispose();
```

- マイクの取り込み（許可・AudioWorklet・16kHz への変換）は入っていない。`audio` として渡す
- 録音や認識の失敗は、`stop` の reject で伝わる
- 音声のバッファは `stop` の中でゼロで埋める。onnxruntime-web の中のメモリと、`audio` が渡した元の配列には手を付けない
- `hints` と `lowMemory` は受け取るだけで、今は効かない。`lowMemory` でも約160MBのモデルを読むので、メモリの少ない端末で使うかはアプリが決める

聞き続ける・話し手で分けるなど、押して話す形に合わないアプリは、部品（`SileroVad`・`Segmenter`・`TransducerAsr`）を直接組み合わせる。組み合わせ方の例は、寄り添いノートの `apps/web/src/workers/ai.worker.ts`。`Segmenter` は、渡された窓を使い終わるとゼロで埋める（窓を後でも使うなら写しを渡す）。

### chibi（音声認識・読み上げ・会話）

[chibi-runtime](https://github.com/simulacra-inc/chibi-runtime) の小さなモデルを使う。入り口は3つに分かれていて、使うものだけ読み込む。chibi-runtime は witcore と一緒に入る。`ort` は要らない。

計算の間は呼んだスレッドが止まるので、Worker で動かす。次の2つのファイルで、3つとも使える（例は [Comlink](https://github.com/GoogleChromeLabs/comlink) を使う）。

```ts
// chibi.worker.ts
import * as Comlink from 'comlink';
import { loadChibiAsr, type LoadModel } from '@withub-project/witcore/chibi/asr';
import { loadChibiLlm, type ChibiMessage } from '@withub-project/witcore/chibi/llm';
import { loadChibiTts, type ChibiSpeakOptions } from '@withub-project/witcore/chibi/tts';

const loadModel: LoadModel = async (file) => {
  const res = await fetch(`/models/${file.path}`); // 試すだけなら file.url でもよい
  if (!res.ok) throw new Error(`${file.id} を取得できない`);
  return res.arrayBuffer();
};

// 初めて使うときに読み込む
let asr: ReturnType<typeof loadChibiAsr> | undefined;
let tts: ReturnType<typeof loadChibiTts> | undefined;
let llm: ReturnType<typeof loadChibiLlm> | undefined;

const api = {
  async transcribe(samples: Float32Array) {
    return (await (asr ??= loadChibiAsr({ loadModel }))).transcribe(samples);
  },
  async speak(text: string, options?: ChibiSpeakOptions) {
    return (await (tts ??= loadChibiTts({ loadModel }))).speak(text, options);
  },
  async reply(card: string, messages: readonly ChibiMessage[]) {
    return (await (llm ??= loadChibiLlm({ loadModel }))).reply(card, messages);
  },
};
export type ChibiApi = typeof api;
Comlink.expose(api);
```

```ts
// 画面の側
import * as Comlink from 'comlink';
import type { ChibiApi } from './chibi.worker';

const worker = new Worker(new URL('./chibi.worker.ts', import.meta.url), { type: 'module' });
const chibi = Comlink.wrap<ChibiApi>(worker);

const { text, kana, confidence } = await chibi.transcribe(samples); // 16kHz・モノラル・[-1,1]
const { audio, sampleRate } = await chibi.speak('深津さん、こんにちは。', {
  voice: 'mio', // 'mio' か 'yamato'
  words: [['深津', "フカ'ツ"]], // 名前などの読み
});
const reply = await chibi.reply('名前はミオ、年齢は十九歳、一人称はわたし、口調はやわらかいくだけた口調。', [
  { role: 'user', content: 'おはよう。' },
]);

// 声を鳴らす（ボタンを押すなど、利用者の操作の後で）
const ctx = new AudioContext();
const buffer = ctx.createBuffer(1, audio.length, sampleRate);
buffer.copyToChannel(audio, 0);
const source = ctx.createBufferSource();
source.buffer = buffer;
source.connect(ctx.destination);
source.start();
```

- Vite では `worker: { format: 'es' }` が要る。CSP を付けるなら、`script-src` に `'wasm-unsafe-eval'`、`connect-src` に `'self'` を入れる（wasm を自分のサイトから読む）
- 読み込みに失敗したら、控えた Promise（上の例の `asr` など）を捨ててから呼び直す
- Node 24 でも動く。`loadModel` で `readFile` した中身を返す
- どれも `modelVersion` を持つ。使い終わったら `release()` を呼ぶ。端末にメモリを返すには、Worker ごと終わらせる

**chibi/asr**

- `transcribe` は1つの発話（20秒まで）。マイクなど続く音は `listen()` を使う。`push(samples)` が話し終わった分と途中の文字を、`finish()` が残りを返す（発話区間の検出も chibi-asr が行うので、Silero VAD は要らない）
- speech（ReazonSpeech）より小さく、読み込みが速いが、寄り添いノートの文では間違いが多かった（合成音声での文字誤り率 8.4% と 6.1%）。大事な発話の聞き取りには speech を使う
- `confidence` は speech と目盛りが違う。しきい値は決め直す

**chibi/llm**

- 人物になりきって短く雑談するための、とても小さなモデル（約6,700万パラメータ）。事実や計算は間違える
- 体や心の不調、緊急の相談には使わない。「胸が痛くて息が苦しい」に「疲れてるときにつらいね。今は座って休もう。」と返した

## 乱数の方式

`rank` に seed を渡すと、点が同じ候補の順を乱数で決める。同じ候補・設定・seed なら、ブラウザ・Node・Worker のどこでも同じ結果になる。

**方式 1**（0.1.0 から）

1. `String(seed)` を UTF-16 の1単位ずつ、32bit の FNV-1a（初期値 `0x811c9dc5`、乗数 `0x01000193`）に通す
2. その値を初期値にして、候補の `id` を同じように通す
3. MurmurHash3 の 32bit の仕上げ（fmix32）に通す
4. 符号なし32bit 整数として、小さい順に並べる。値も同じなら `id` の文字コードの順

- 乱数の列を引くのではなく、候補ごとに値を作るので、候補を渡す順には左右されない
- seed がなければ、同点は `id` の文字コードの順。`0` は seed として扱う
- 仕上げの3は、`a1`・`a2`・`a3` のように末尾だけが違う `id` で、特定の候補が先頭に来やすくなるのを防ぐ
- 使うのは整数の演算と、IEEE 754 で結果の決まる小数の足し算・掛け算だけ。小数の和は足す順で最後の桁が変わりうるので、いつも `weights` に書かれた順に足す（重みの順を変えると、同点の判定が変わることがある）
- 暗号には使えない

方式を変えると結果が変わる。変えるときは、ここの方式の番号とマイナー版を上げる。`tests/unit/rank.test.ts` の決まった値のテストが見張っている。

## 版番号の付け方

| 変更 | 上げる番号 |
| --- | --- |
| 不具合の修正で、同じ入力に同じ結果を返すもの | パッチ（1.2.3 → 1.2.4） |
| 機能の追加、モデルの更新、乱数の方式の変更など、結果が変わりうるもの | マイナー（1.2 → 1.3） |
| 呼び出し方の変更 | メジャー（1 → 2） |

- 3つの部品がそろうまでは 0.x。1.0.0 は EXT-06 で出す
- モデルはパッケージに含めない。どのモデルの版を使うかは witcore の版ごとに固定する
- 新しい版は Village Log が先に取り込み、問題がないと確かめてから寄り添いノートに入れる

## 開発

Node 24 と pnpm を使う（版は `.nvmrc` と `package.json` の `packageManager`）。

| コマンド | 内容 |
| --- | --- |
| `pnpm install` | 依存を入れる |
| `pnpm lint` / `pnpm lint:fix` | ESLint と Prettier |
| `pnpm typecheck` | 型の検査 |
| `pnpm test` | 単体テストと契約テスト |
| `pnpm models:fetch` | 本物のモデル（約316MB）を `.cache/models` に取得する |
| `pnpm build` | `dist/` に ESM と型定義を出し、入り口を確かめる |

- 依存の版は固定する（`.npmrc` の `save-exact=true` を崩さない）
- chibi-runtime を上げるときは、`src/chibi/models.ts` のモデルの版も合わせる（単体テストが食い違いを見張る）
- `src/` では通信の API（`fetch` など）を lint で禁じている
- `src/scoring/` では、環境や実行ごとに結果が変わるもの（`Math.random`・`Date.now`・`localeCompare`）も禁じている
- `tests/contract/*.contract.ts` は Village Log の契約テストの写し
- `tests/models/` は本物のモデルを使うテスト。モデルを取得していなければ飛ばす（**CI では飛ばされる**ので、embed・speech・chibi を変えたら手元で動かす）。音声の分は、先に `node scripts/make-test-audio.mjs`（Windows の日本語の音声合成が要る）で音を作る

### 公開

自動にはしていない。CI が回すのは install・lint・型の検査・テスト・ビルドまで。
