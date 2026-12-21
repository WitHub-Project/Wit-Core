/** onnxruntime-web に渡せるモデルの中身。 */
export type ModelSource = Uint8Array | ArrayBuffer;

/** モデルのファイル1つ。どの版を使うかは witcore の版で決まる。 */
export interface ModelFile {
  readonly id: string;
  /** 配信元に置くときの相対パス。 */
  readonly path: string;
  /** 出どころ（版を固定した URL）。アプリはここから取らず、自分の配信元に置いたものを使う。 */
  readonly url: string;
  readonly size: number;
  readonly sha256: string;
  readonly license: string;
}

/** モデルの中身を返す関数。取得と端末への保存はアプリが行う（witcore は通信しない）。 */
export type LoadModel = (file: ModelFile) => Promise<ModelSource>;

export function toBytes(src: ModelSource): Uint8Array {
  return src instanceof Uint8Array ? src : new Uint8Array(src);
}

/** モデルを読み、版の決まったファイルと同じ中身かを SHA-256 で確かめる。 */
export async function loadVerified(load: LoadModel, file: ModelFile): Promise<Uint8Array> {
  const bytes = toBytes(await load(file));
  const digest = await crypto.subtle.digest('SHA-256', bytes as Uint8Array<ArrayBuffer>);
  const hex = Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, '0')).join('');
  if (hex !== file.sha256) throw new Error(`witcore: モデル ${file.id} のハッシュが一致しない`);
  return bytes;
}

export async function loadVerifiedText(load: LoadModel, file: ModelFile): Promise<string> {
  return new TextDecoder().decode(await loadVerified(load, file));
}
