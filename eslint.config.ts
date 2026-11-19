/**
 * ESLint の設定（D189）。typescript-eslint の strictTypeChecked と stylisticTypeChecked（型を見た、厳しい推奨）を土台にする。
 * 見た目の整形は Prettier（.prettierrc.json）に任せ、ESLint は書き方のまちがいと危ない書き方を見る。
 * 土台から変えたところは、下にそれぞれ理由を書く（変えるときは docs/decisions.md にも書く）。
 */
import js from '@eslint/js';
import tseslint from 'typescript-eslint';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      'src/generated/**',
      'node_modules/**',
      '.wrangler/**',
      'eslint.config.ts',
      'eslint.magic.config.ts',
      'vite.config.ts',
      'vitest.config.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.strictTypeChecked,
  ...tseslint.configs.stylisticTypeChecked,
  {
    languageOptions: { parserOptions: { projectService: true, tsconfigRootDir: import.meta.dirname } },
    rules: {
      // tsconfig の noUncheckedIndexedAccess で、配列や表を読むたびに undefined がつく。範囲の中だと分かっている読み出しは `!` で言い切る（使うときは、範囲の中だと分かること）
      '@typescript-eslint/no-non-null-assertion': 'off',
      // 数を文字列に埋めるのはふつうのこと（数以外のオブジェクトや undefined を埋めるのは、引き続きだめ）
      '@typescript-eslint/restrict-template-expressions': ['error', { allowNumber: true }],
      // 日本語の文と注釈では全角の空白を使う（文字列・テンプレート・コメントの中だけ許す）
      'no-irregular-whitespace': ['error', { skipStrings: true, skipTemplates: true, skipComments: true, skipRegExps: true }],
      // 画面のイベントに async の関数を渡す（失敗は関数の中で受ける）
      '@typescript-eslint/no-misused-promises': ['error', { checksVoidReturn: { arguments: false, attributes: false } }],
      // `() => el.remove()` のような短い矢印関数は、値を返す書き方でもよい
      '@typescript-eslint/no-confusing-void-expression': ['error', { ignoreArrowShorthand: true, ignoreVoidOperator: true }],
    },
  },
  {
    // DB から読んだ値は、型の上では number でも、念のため Number() で数にする（D1 と Node の SQLite で返り方がちがうことがある）
    files: ['src/server/**/*.ts', 'tests/**/*.ts', 'scripts/**/*.ts'],
    rules: { '@typescript-eslint/no-unnecessary-type-conversion': 'off' },
  },
);
