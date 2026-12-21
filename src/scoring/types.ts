export interface ScoringConfig<F extends string> {
  /** 要素ごとの重み（アプリが渡す）。 */
  readonly weights: Readonly<Record<F, number>>;
  /** 型ごとに上位を選ぶときのキー（例: 'type'）。型の値そのものは `Candidate.group` で渡す。 */
  readonly groupBy: string;
  /** 1つの型から選ぶ数と、全体の数（例: 各1件、合計3件）。 */
  readonly perGroup: number;
  readonly total: number;
}

export interface Candidate<F extends string> {
  readonly id: string;
  readonly group: string;
  readonly features: Readonly<Record<F, number>>;
}

export interface Ranked {
  readonly id: string;
  readonly score: number;
  /** 点数への寄与が大きかった要素（理由タグの元）。 */
  readonly topFactors: string[];
}

export type RankFn = <F extends string>(
  cands: readonly Candidate<F>[],
  cfg: ScoringConfig<F>,
  seed?: number,
) => Ranked[];
