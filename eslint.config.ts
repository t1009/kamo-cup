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
  {
    // マジックナンバーを使わない（D189）: ゲームの計算・サーバー・画面のロジックの数には、名前をつけた定数を使う（調整する数がどこにあるか分かるように）。
    // 0・1・2・-1 と、百分率の 100 はそのまま書いてよい。配列の添え字・型の中の数・引数の既定値・定数の宣言の右辺もよい。
    // 絵の座標（src/pixel のカード、レース・卵・ミニの絵・コース図）と音のデータは、数そのものが絵や音なので対象外（AGENTS.md）。
    files: ['src/core/**/*.ts', 'src/server/**/*.ts', 'src/web/**/*.ts'],
    ignores: ['src/web/duck/race-view.ts', 'src/web/duck/mini.ts', 'src/web/duck/hatch.ts', 'src/web/duck/course-map.ts', 'src/web/duck/sound-data.ts'],
    rules: {
      '@typescript-eslint/no-magic-numbers': [
        'error',
        {
          ignore: [-1, 0, 1, 2, 100],
          ignoreArrayIndexes: true,
          ignoreDefaultValues: true,
          ignoreClassFieldInitialValues: true,
          ignoreEnums: true,
          ignoreNumericLiteralTypes: true,
          ignoreReadonlyClassProperties: true,
          ignoreTypeIndexes: true,
          detectObjects: false,
          enforceConst: false,
        },
      ],
    },
  },
);
