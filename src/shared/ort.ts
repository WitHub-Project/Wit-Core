import type * as OrtNs from 'onnxruntime-web';

/**
 * onnxruntime-web のモジュール。アプリが読み込んで渡す（ブラウザでは `onnxruntime-web/wasm`、Node では
 * `onnxruntime-web`）。スレッド数などの設定（`ort.env`）もアプリが決める。
 */
export type Ort = typeof OrtNs;
export type InferenceSession = OrtNs.InferenceSession;
