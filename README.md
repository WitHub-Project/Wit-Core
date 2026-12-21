# witcore

端末の中だけで動く、音声認識・文の埋め込み・採点の共通ライブラリ（`@withub-project/witcore`）。Village Log と寄り添いノートで共有する。

- **端末の外へ送らない。** 音声・テキスト・計算の結果を外へ送るコードも、外部の解析ツールも入れない
- **特定のアプリの言葉を持たない。** 分類項目・辞書・採点の要素と重み・定型文は、アプリから引数で渡す
- **使う部品だけを読み込む。** 部品ごとに入り口が分かれていて、互いを読み込まない（全部をまとめた入り口はない）

## 部品の状態

| 入り口 | 内容 | 状態 |
| --- | --- | --- |
| `@withub-project/witcore/scoring` | 重み付きの採点、型ごとの上位の選択、理由の要素、seed 付き乱数 | 初版あり |
| `@withub-project/witcore/embed` | 文の埋め込みと類似度（ブラウザ・Worker） | **未実装**（型と枠だけ。EXT-03） |
| `@withub-project/witcore/embed/node` | 同じ埋め込みを Node で動かす（学習・評価用） | **未実装**（型と枠だけ。EXT-03） |
| `@withub-project/witcore/speech` | 発話区間の検出と、端末内認識／小型 Whisper の切り替え | **未実装**（型と枠だけ。EXT-04） |

未実装の部品は、呼ぶと `NotImplementedError` になる（Promise を返すものは reject、ほかは throw）。EXT-xx は Village Log の `docs/PLAN.md` のタスク番号。

## 入れ方

まだ公開していない。公開後は GitHub Packages から取り込む。使う側の `.npmrc` に次の行を置き、読み取り権限（`read:packages`）のあるトークンで認証する。

```ini
@withub-project:registry=https://npm.pkg.github.com
```

`package.json` には版をそのまま書く（`"@withub-project/witcore": "0.1.0"`。`^` `~` を付けない）。出力は ESM だけで、型定義が付く。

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

### embed（未実装）

```ts
import { createEmbedder } from '@withub-project/witcore/embed'; // Node では '…/embed/node'

const embedder = createEmbedder();
await embedder.init({ tier: 'standard' }); // 今は NotImplementedError。メモリの少ない端末では 'light'
const [a, b] = await embedder.embed(['おはよう', 'おはようございます']);
embedder.similarity(a, b); // コサイン類似度
```

### speech（未実装）

```ts
import { createSpeechEngine } from '@withub-project/witcore/speech';

const engine = createSpeechEngine();
await engine.init({ lang: 'ja-JP', hints: ['認識を助ける語'] }); // 今は NotImplementedError
engine.start((segment) => console.log(segment.text)); // ボタンを押したとき
const final = await engine.stop(); // 離したとき。聞き取れなければ null
engine.dispose();
```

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
| `pnpm build` | `dist/` に ESM と型定義を出し、入り口を確かめる |

- 依存の版は固定する（`.npmrc` の `save-exact=true` を崩さない）
- `src/` では通信の API（`fetch` など）を lint で禁じている。モデルの取得（EXT-03・EXT-04）で必要になったら、取得だけを行うファイルに限って外す
- `src/scoring/` では、環境や実行ごとに結果が変わるもの（`Math.random`・`Date.now`・`localeCompare`）も禁じている
- `tests/contract/scoring.contract.ts` は Village Log の契約テストの写し。embed・speech の契約テストは、本物を入れるときに加える

### 公開

自動にはしていない。CI が回すのは install・lint・型の検査・テスト・ビルドまで。
