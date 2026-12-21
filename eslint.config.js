// @ts-check
import js from '@eslint/js';
import prettier from 'eslint-config-prettier';
import tseslint from 'typescript-eslint';

/** 端末の外と通信する API。音声・テキストを外へ送らないため、src では使わない。 */
const networkGlobals = [
  'fetch',
  'XMLHttpRequest',
  'WebSocket',
  'WebTransport',
  'EventSource',
  'RTCPeerConnection',
  'navigator',
].map((name) => ({ name, message: '端末の外へ送るコードを入れない（README の冒頭）' }));

/** 環境や実行ごとに結果が変わるもの。採点は同じ入力に同じ結果を返す。 */
const nondeterministic = [
  { object: 'Math', property: 'random', message: '乱数は seed から作る' },
  { object: 'Date', property: 'now', message: '時刻に頼らない' },
  { property: 'localeCompare', message: '並びが環境で変わる。文字コードの順で比べる' },
];

export default tseslint.config(
  { ignores: ['dist/**', 'coverage/**', 'node_modules/**'] },
  js.configs.recommended,
  ...tseslint.configs.recommendedTypeChecked,
  {
    languageOptions: {
      parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname },
    },
    rules: {
      '@typescript-eslint/consistent-type-imports': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
    },
  },
  {
    files: ['src/**/*.ts'],
    rules: {
      'no-console': 'error',
      'no-restricted-globals': ['error', ...networkGlobals],
    },
  },
  {
    files: ['src/scoring/**/*.ts'],
    rules: { 'no-restricted-properties': ['error', ...nondeterministic] },
  },
  {
    files: ['**/*.js', '**/*.mjs'],
    ...tseslint.configs.disableTypeChecked,
    languageOptions: {
      ...tseslint.configs.disableTypeChecked.languageOptions,
      globals: {
        Buffer: 'readonly',
        console: 'readonly',
        fetch: 'readonly',
        process: 'readonly',
        URL: 'readonly',
      },
    },
  },
  prettier,
);
