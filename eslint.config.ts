/**
 * ESLint の設定（D189）。typescript-eslint の strictTypeChecked と stylisticTypeChecked（型を見た、厳しい推奨）を土台にする。
 * 見た目の整形は Prettier（.prettierrc.json）に任せ、ESLint は書き方のまちがいと危ない書き方を見る。
 * 土台から変えたところは、下にそれぞれ理由を書く（変えるときは docs/decisions.md にも書く）。
 */
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import sonarjs from 'eslint-plugin-sonarjs';
import unicorn from 'eslint-plugin-unicorn';

export default tseslint.config(
  {
    ignores: [
      'dist/**',
      // 公開しない文書と、その中の撮影の道具（別の git。tsconfig にも入れていない）
      'docs/**',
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
  // 人のチームの決まりに合わせる（D338。持ち主の「人間のエンジニアリングに沿ったコーディング規約を徹底してほしい」）:
  // sonarjs（重複・複雑さ・まちがいやすい書き方）と unicorn（新しい書き方）の推奨を足す。
  // 前からあるコードの違反は eslint-suppressions.json に記録して見逃し、新しい違反は通さない（直したら npx eslint --prune-suppressions で記録から外す）
  sonarjs.configs.recommended,
  unicorn.configs.recommended,
  {
    rules: {
      // ファイル・関数の大きさと複雑さ（人が読める大きさに保つ）
      'max-lines': ['error', { max: 800, skipBlankLines: true, skipComments: true }],
      'max-lines-per-function': ['error', { max: 120, skipBlankLines: true, skipComments: true }],
      complexity: ['error', 20],
      // 名前は略さない。ただし、どこでも同じ意味で通じる短い名前は許す（ctx・db・env は Hono と Workers の決まった名前。i・j・k は数える添字。x・y は座標。
      // props・args・params は、関数の引数のまとまりを指す広く使われる言い方で、略さない形（properties など）のほうがかえって通じにくい）
      'unicorn/prevent-abbreviations': [
        'error',
        { allowList: { ctx: true, db: true, env: true, i: true, j: true, k: true, x: true, y: true, props: true, args: true, params: true } },
      ],
      // null は使ってよい（DOM・D1・JSON が null を返す。TypeScript では null と undefined を使い分ける）
      'unicorn/no-null': 'off',
      // `(await f()).x` は読みやすい（1行の中で await の結果を使う）
      'unicorn/no-await-expression-member': 'off',
      // 入れ子の三項演算子は sonarjs/no-nested-conditional で見る（同じことを2つのルールで出さない。unicorn の括弧の決まりは Prettier と食いちがう）
      'unicorn/no-nested-ternary': 'off',
      // ファイル名の形はいまの名前（kamo-flow.ts・duckrace.ts）のまま
      'unicorn/filename-case': 'off',
      // 16進の大文字・小文字は Prettier が小文字にそろえる（同じことを2つの道具で決めない）
      'unicorn/number-literal-case': 'off',
      // 10進の大きな数は 3けたごとに区切る。16進・2進・8進は区切らない（ハッシュの決まった値などを、よく知られた形のまま検索できるように）
      'unicorn/numeric-separators-style': [
        'error',
        { hexadecimal: { onlyIfContainsSeparator: true }, binary: { onlyIfContainsSeparator: true }, octal: { onlyIfContainsSeparator: true } },
      ],
    },
  },
  {
    // 英語の訳の辞書は、画面の文が増えるだけ長くなるデータなので、ファイルの長さを見ない
    files: ['src/web/duck/strings-en.ts'],
    rules: { 'max-lines': 'off' },
  },
  {
    // 画面を撮る道具（scripts）は、動きの途中を撮るために、わざと決まった時間だけ待つ（テストの「待ち」とはちがう）
    files: ['scripts/**/*.ts'],
    rules: { 'sonarjs/no-fixed-wait-in-tests': 'off' },
  },
  {
    // DB から読んだ値は、型の上では number でも、念のため Number() で数にする（D1 と Node の SQLite で返り方がちがうことがある）
    files: ['src/server/**/*.ts', 'tests/**/*.ts', 'scripts/**/*.ts'],
    rules: { '@typescript-eslint/no-unnecessary-type-conversion': 'off' },
  },
  {
    // マジックナンバーを使わない（D189）: ゲームの計算・サーバー・画面のロジックの数には、名前をつけた定数を使う（調整する数がどこにあるか分かるように）。
    // 0・1・2・-1 と、百分率の 100 はそのまま書いてよい。配列の添え字・型の中の数・引数の既定値・定数の宣言の右辺もよい。
    // 絵の座標（src/pixel のカード、レース・卵・ミニの絵）と音のデータは、数そのものが絵や音なので対象外（AGENTS.md）。
    files: ['src/core/**/*.ts', 'src/server/**/*.ts', 'src/web/**/*.ts'],
    ignores: ['src/web/duck/race-view.ts', 'src/web/duck/awake-view.ts', 'src/web/duck/mini.ts', 'src/web/duck/hatch.ts', 'src/web/duck/sound-data.ts'],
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
