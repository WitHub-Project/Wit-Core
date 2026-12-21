/** まだ実装のない部品を呼んだときのエラー。`name` か `instanceof` で見分ける。 */
export class NotImplementedError extends Error {
  override readonly name = 'NotImplementedError';

  constructor(
    /** 呼ばれた機能（例: `embed.init`）。 */
    readonly feature: string,
  ) {
    super(`witcore: ${feature} は未実装`);
  }
}
