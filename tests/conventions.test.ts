/**
 * コーディング規約のテスト（D177）。AGENTS.md の「絶対に守る制約」のうち、コードで確かめられるものを毎回確かめる。
 * - 言語は TypeScript だけ（ほかの言語のファイルを置かない）
 * - any を使わない・型チェックを止めない（@ts-ignore など）
 * - ログはロガー（src/server/log.ts）を通す（console をじかに使わない）
 * - 絵文字を使わない（アイコンはドット絵）
 * - モジュールと関数には日本語の説明コメント
 * - 認証情報をコードに書かない
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { describe, expect, it } from 'vitest';

const ROOT = join(import.meta.dirname, '..');
/** 調べるフォルダ（作り出したファイル src/generated と、動画の材料 video/public（D346）は除く）。 */
const DIRS = ['src', 'scripts', 'tests', 'video'];
const SKIP = new Set(['node_modules', 'generated', 'dist', 'video/public']);

/** フォルダの中のファイルを全部たどる（リポジトリからの相対パス、区切りは /）。 */
function walk(dir: string): string[] {
  const out: string[] = [];
  for (const name of readdirSync(join(ROOT, dir))) {
    const rel = `${dir}/${name}`;
    if (SKIP.has(name) || SKIP.has(rel)) continue;
    if (statSync(join(ROOT, rel)).isDirectory()) out.push(...walk(rel));
    else out.push(rel);
  }
  return out;
}

const files = DIRS.flatMap(walk);
const tsFiles = files.filter((f) => /\.tsx?$/.test(f));
/** ファイルを文字列で読む（先頭の BOM は外す）。 */
const read = (f: string): string => readFileSync(join(ROOT, f), 'utf8').replace(/^﻿/, '');
/** 見つかった場所を「ファイル:行: 中身」の形にする（落ちたときに直す場所がすぐ分かるように）。 */
const at = (f: string, i: number, line: string): string => `${relative(ROOT, join(ROOT, f)).split(sep).join('/')}:${i + 1}: ${line.trim().slice(0, 100)}`;

/** 行ごとに調べて、当てはまった行を集める。 */
function grepLines(list: readonly string[], test: (line: string, f: string) => boolean): string[] {
  const hits: string[] = [];
  for (const f of list)
    read(f)
      .split('\n')
      .forEach((l, i) => test(l, f) && hits.push(at(f, i, l)));
  return hits;
}

/** 日本語（ひらがな・カタカナ・漢字）を含むか。 */
const hasJapanese = (s: string): boolean => /[぀-ヿ一-鿿]/.test(s);

describe('コーディング規約（D177）', () => {
  it('コードは TypeScript だけ（JavaScript・Python・シェルなどのファイルを置かない）', () => {
    expect(files.filter((f) => /\.(js|mjs|cjs|jsx|py|sh|ps1|rb)$/.test(f))).toEqual([]);
  });

  it('any を使わず、型チェックを止めない', () => {
    expect(
      grepLines(
        tsFiles.filter((f) => f !== 'tests/conventions.test.ts'),
        (l) => /(:\s*any\b|\bas any\b|<any>|\bany\[\]|Array<any>|,\s*any>)/.test(l) && !/^\s*(\/\/|\*)/.test(l),
      ),
    ).toEqual([]);
    expect(
      grepLines(
        tsFiles.filter((f) => f !== 'tests/conventions.test.ts'),
        (l) => /@ts-(ignore|nocheck|expect-error)|eslint-disable/.test(l),
      ),
    ).toEqual([]);
  });

  it('ログはロガーを通す（console をじかに使うのは src/server/log.ts だけ）', () => {
    expect(
      grepLines(
        tsFiles.filter((f) => f !== 'src/server/log.ts' && f !== 'tests/conventions.test.ts'),
        (l) => /\bconsole\.\w+\(/.test(l),
      ),
    ).toEqual([]);
  });

  it('絵文字を使わない（画面・サーバー・道具。テストの入力に使う NG の例は除く）', () => {
    // 絵文字の範囲と、絵文字にする記号（★☆♪♥☀ など）と、絵文字にする印（U+FE0F）
    const emoji = /[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{2B50}\u{2B55}]|\u{FE0F}/u;
    expect(
      grepLines(
        tsFiles.filter((f) => f.startsWith('src/') || f.startsWith('scripts/')),
        (l) => emoji.test(l),
      ),
    ).toEqual([]);
  });

  it('どのファイルも、先頭に日本語の説明コメントがある', () => {
    const bad = tsFiles.filter((f) => {
      const s = read(f).trimStart();
      const m = /^(\/\*[\s\S]*?\*\/|(\/\/[^\n]*\n)+)/.exec(s);
      return !m || !hasJapanese(m[0]);
    });
    expect(bad).toEqual([]);
  });

  it('いちばん外側の関数（export も、ファイルの中だけのものも）には、すぐ上に日本語の説明コメントがある', () => {
    const fn =
      /^(export (default )?)?(async )?function[ *]|^(export )?const \w+ = (async )?(\([^)]*\)|\w+)(: [^=]+)? =>|^(export )?const \w+ = (async )?function\b|^export (default )?class |^class /;
    const hits: string[] = [];
    for (const f of tsFiles) {
      const L = read(f).split('\n');
      L.forEach((l, i) => {
        if (!fn.test(l)) return;
        let j = i - 1;
        while (j >= 0 && /^\s*$/.test(L[j]!)) j--;
        const prev = L[j] ?? '';
        // すぐ上がコメントの終わり（*/）か // の行で、そのコメントに日本語があること
        if (/\*\/\s*$/.test(prev)) {
          let k = j;
          while (k > 0 && !L[k]!.includes('/*')) k--;
          if (hasJapanese(L.slice(k, j + 1).join('\n'))) return;
        } else if (/^\s*\/\//.test(prev) && hasJapanese(prev)) return;
        hits.push(at(f, i, l));
      });
    }
    expect(hits).toEqual([]);
  });

  it('説明コメント（/** */）は日本語で書く', () => {
    const hits: string[] = [];
    for (const f of tsFiles.filter((x) => x !== 'tests/conventions.test.ts')) {
      const s = read(f);
      for (const m of s.matchAll(/\/\*\*([\s\S]*?)\*\//g)) {
        if (!hasJapanese(m[1]!)) hits.push(`${f}: ${m[0].slice(0, 80)}`);
      }
    }
    expect(hits).toEqual([]);
  });

  it('大きすぎるファイルは、これ以上伸ばさない（D338。小さくしたら、下の上限も下げる）', () => {
    // ESLint の max-lines（800行）を超えていたファイルと、2026-11-28 の行数（空行・コメントも数えた行数）。
    // 新しく足すものは、別のファイル（画面ごと・流れごと）に分けて書く
    const CEILING: Record<string, number> = {
      'scripts/duck-video.ts': 1117,
      'src/core/duckrace.ts': 3763,
      'src/server/kamo.ts': 1186,
      'src/server/kamocup.ts': 967,
      'src/web/duck/main.ts': 6304,
      'tests/e2e/kamo-flow.ts': 1487,
      'tests/kamo-api.test.ts': 832,
    };
    const over = Object.entries(CEILING)
      // 行数は改行の数（wc -l と同じ数え方）
      .map(([f, max]) => ({ f, n: read(f).split('\n').length - 1, max }))
      .filter((x) => x.n > x.max)
      .map((x) => `${x.f}: ${x.n}行（上限 ${x.max}行）`);
    expect(over).toEqual([]);
  });

  it('認証情報をコードに書かない（鍵・トークンの形をした文字列がない）', () => {
    const secret =
      /-----BEGIN [A-Z ]*PRIVATE KEY-----|\bsk-[A-Za-z0-9]{20,}|\bAKIA[0-9A-Z]{16}\b|\bghp_[A-Za-z0-9]{30,}|\bxox[abp]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}/;
    expect(
      grepLines(
        tsFiles.filter((f) => f !== 'tests/conventions.test.ts'),
        (l) => secret.test(l),
      ),
    ).toEqual([]);
  });
});
