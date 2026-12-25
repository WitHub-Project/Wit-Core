// ビルドの出力を、使う側と同じくパッケージ名で読み込んで確かめる。
// - exports のどの入り口も、読み込めて、型定義がある
// - 入り口は、ほかの部品を読み込まない（shared だけは共通）
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const pkg = JSON.parse(readFileSync(resolve(root, 'package.json'), 'utf8'));

const expected = {
  './speech': [
    'createSpeechEngine',
    'speechModels',
    'DEFAULT_SEGMENTER',
    'Segmenter',
    'SileroVad',
    'TransducerAsr',
    'VAD_WINDOW',
  ],
  './embed': ['createEmbedder', 'embedModels'],
  './embed/node': ['createEmbedder', 'embedModels'],
  './chibi/asr': ['chibiAsrModels', 'loadChibiAsr'],
  './chibi/tts': ['chibiTtsModels', 'loadChibiTts'],
  './chibi/llm': ['chibiLlmModels', 'loadChibiLlm'],
  './scoring': ['rank'],
};
assert.deepEqual(Object.keys(pkg.exports).sort(), Object.keys(expected).sort());

/** 入り口ごとの、読み込んでよい外部のパッケージ。onnxruntime-web はアプリから受け取るので、どこでも読み込まない。 */
const externals = {
  './embed': ['@huggingface/tokenizers'],
  './embed/node': ['@huggingface/tokenizers'],
  './chibi/asr': ['chibi-runtime/asr'],
  './chibi/tts': ['chibi-runtime/tts', 'chibi-runtime/yomi'],
  './chibi/llm': ['chibi-runtime/llm'],
};

/** file から読み込まれるファイルをたどり、許していない外部のパッケージがないことも確かめる。 */
function reachable(file, allowed, seen = new Set()) {
  if (seen.has(file)) return seen;
  seen.add(file);
  const source = readFileSync(file, 'utf8');
  for (const [, spec] of source.matchAll(/(?:from|import)\s*\(?\s*['"]([^'"]+)['"]/g)) {
    if (allowed.includes(spec)) continue;
    assert.ok(spec.startsWith('.'), `${relative(root, file)} が外部の ${spec} を読み込んでいる`);
    reachable(resolve(dirname(file), spec), allowed, seen);
  }
  return seen;
}

for (const [entry, names] of Object.entries(expected)) {
  const target = pkg.exports[entry];
  assert.ok(existsSync(resolve(root, target.types)), `${entry} の型定義がない`);

  const mod = await import(pkg.name + entry.slice(1));
  assert.deepEqual(Object.keys(mod).sort(), [...names].sort(), `${entry} の公開するもの`);

  const part = entry.split('/')[1];
  for (const file of reachable(resolve(root, target.default), externals[entry] ?? [])) {
    const dir = relative(resolve(root, 'dist'), file).split(/[\\/]/)[0];
    assert.ok(dir === part || dir === 'shared', `${entry} が ${dir} を読み込んでいる`);
  }
}
console.log(`入り口 ${Object.keys(expected).length} 件を確かめた`);
