// 出力先を消す（消したファイルの古い出力をパッケージに残さない）。
import { rmSync } from 'node:fs';

rmSync(new URL('../dist', import.meta.url), { recursive: true, force: true });
