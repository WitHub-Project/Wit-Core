// モデルを .cache/models に取得する（本物のモデルを使うテスト用。パッケージには含めない）。
// すでにあって SHA-256 が合うものは取り直さない。
import { createHash } from 'node:crypto';
import { existsSync } from 'node:fs';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { chibiAsrModels, chibiLlmModels, chibiTtsModels } from '../src/chibi/models.ts';
import { embedModels } from '../src/embed/models.ts';
import { speechModels } from '../src/speech/models.ts';

const dir = resolve(import.meta.dirname, '../.cache/models');
const sha256 = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function get(file) {
  const dest = resolve(dir, file.path);
  if (existsSync(dest) && sha256(await readFile(dest)) === file.sha256) return `${file.id}: 取得済み`;
  const res = await fetch(file.url);
  if (!res.ok) throw new Error(`${file.id} を取得できない（${res.status}）`);
  const bytes = Buffer.from(await res.arrayBuffer());
  if (sha256(bytes) !== file.sha256) throw new Error(`${file.id} のハッシュが一致しない`);
  if (bytes.length !== file.size) throw new Error(`${file.id} の大きさが一覧と違う（${bytes.length}）`);
  await mkdir(dirname(dest), { recursive: true });
  await writeFile(dest, bytes);
  return `${file.id}: ${(bytes.length / 1e6).toFixed(1)}MB`;
}

const files = [...embedModels, ...speechModels, ...chibiAsrModels, ...chibiTtsModels, ...chibiLlmModels];
for (const line of await Promise.all(files.map(get))) console.log(line);
