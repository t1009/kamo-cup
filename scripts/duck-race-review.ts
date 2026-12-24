/**
 * レースの展開を、見る人の目線で測る（開発用。D327 の見直し）。持ち主の「レースの展開のアヤ」「ペースによって勝ち負け」「レース映像を見た感想」。
 * ふつうの出走表（8羽・CPU と同じ作戦の配り方）で、決まりの版ごとに N レース走らせて、次を数える。
 * - 先頭の入れかわり（全体の1割を過ぎてから、先頭が変わった回数）
 * - 直線の入り口（65%）で先頭だったカモが勝つ割合／勝ったカモが直線の入り口で何番手だったか
 * - 1着と2着の差（秒）・ゴールの瞬間の先頭から最後方までの開き（m）
 * - 前に行くカモ（大逃げ・逃げ・先行）の数ごとの、前に行く作戦と後ろで控える作戦の勝ち
 * あわせて、何本かのレースの「先頭からの差（m）の動き」を SVG の線にして、PNG に撮る（目で見る用）。
 * 使い方: npx tsx scripts/duck-race-review.ts [版（既定 7）] [レースの数（既定 3000）] [出力のフォルダ（既定 docs/reviews/race-2026-11-26）]
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import {
  ALL_TACTICS,
  TICKS_PER_SEC,
  VARIED_COURSES,
  courseLength,
  cpuTactic,
  makeAbility,
  rng,
  simulateRace,
  type Entrant,
  type RaceResult,
  type Course,
  type Tactic,
} from '../src/core/duckrace.ts';
import { say } from './shorts-kit.ts';

const RULES = Number(process.argv[2] ?? 7);
const N = Number(process.argv[3] ?? 3000);
const OUT = process.argv[4] ?? 'docs/reviews/race-2026-11-26';
const FIELD = 8;
const STRETCH_AT = 0.65;
const FRONT: readonly Tactic[] = ['oonige', 'nige', 'senko'];
const BACK: readonly Tactic[] = ['sashi', 'oikomi'];
const COLORS: Record<Tactic, string> = { oonige: '#e8503a', nige: '#f08a3c', senko: '#ffc94a', jizai: '#9aa3ad', sashi: '#5aa9e6', oikomi: '#3b5bdb' };

/** 1レースを走らせる（出走表は k で決まる）。 */
function race(k: number): { field: Entrant[]; res: RaceResult; len: number; course: Course } {
  const r = rng(k * 7919 + 13);
  const field: Entrant[] = Array.from({ length: FIELD }, (_, i) => ({
    name: `d${i}`,
    lane: i + 1,
    ability: makeAbility(rng(k * 131 + i * 17 + 3), 0),
    cond: 0,
    look: i,
    tactic: cpuTactic(RULES, r()),
  }));
  const course = VARIED_COURSES[k % VARIED_COURSES.length]!;
  const res = simulateRace(field, 5000 + k, course, (['hare', 'ame', 'kaze'] as const)[k % 3]!, true, 'ryo', RULES);
  return { field, res, len: courseLength(course), course };
}

/** 先頭の添字（同じ位置なら小さい添字）。 */
const leaderOf = (row: number[]): number => row.reduce((b, x, i) => (x > row[b]! ? i : b), 0);

let changes = 0;
let stretchLeaderWins = 0;
const winnerRankAtStretch = new Array<number>(FIELD).fill(0);
let marginSum = 0;
let close = 0;
let wide = 0;
let spreadSum = 0;
const byFront: Record<string, { races: number; frontWins: number; backWins: number; frontRuns: number; backRuns: number }> = {};
const samples: { field: Entrant[]; res: RaceResult; len: number; k: number }[] = [];
/** コースの長さ・最後の区間ごとの、ペースの数と、前に行く作戦・後ろで控える作戦の勝ち（D327）。 */
interface Group {
  races: number;
  slow: number;
  mid: number;
  high: number;
  fw: number;
  fr: number;
  bw: number;
  br: number;
}
const byLen: Record<string, Group> = {};
const byFin: Record<string, Group> = {};
/** 作戦・ペースごとの、スタミナを使いきった数（D327）。 */
const spent: Record<string, { n: number; out: number }> = {};
const SECTION_JA = { run: '陸', swim: '水', fly: '空' } as const;
const PACE_JA = { slow: 'スロー', mid: '平均', high: 'ハイ' } as const;

for (let k = 0; k < N; k++) {
  const { field, res, len, course } = race(k);
  const tr = res.track;
  const startAt = tr.findIndex((row) => Math.max(...row) >= len * 0.1);
  let prev = leaderOf(tr[startAt]!);
  for (let t = startAt + 1; t < tr.length; t++) {
    const row = tr[t]!;
    if (Math.max(...row) >= len) break;
    const l = leaderOf(row);
    if (l !== prev) changes++;
    prev = l;
  }
  const w = res.order[0]!;
  const sRow = tr.find((row) => Math.max(...row) >= len * STRETCH_AT)!;
  const rank = [...sRow.keys()].sort((a, b) => sRow[b]! - sRow[a]!).indexOf(w);
  winnerRankAtStretch[rank]!++;
  if (rank === 0) stretchLeaderWins++;
  const f = [...res.finish].sort((a, b) => a - b);
  const margin = (f[1]! - f[0]!) / TICKS_PER_SEC;
  marginSum += margin;
  const fRow = tr.find((row) => Math.max(...row) >= len) ?? tr[tr.length - 1]!;
  // ゴールの瞬間の1着と2着の差（m）。0.15秒は、このゲームの速さでは約4m にあたり、写真判定の物差しにならない
  const top = [...fRow].sort((a, b) => b - a);
  if (top[0]! - top[1]! < 1) close++;
  if (top[0]! - top[1]! >= 5) wide++;
  spreadSum += Math.max(...fRow) - Math.min(...fRow);
  const fronts = field.filter((e) => FRONT.includes(e.tactic!)).length;
  const key = fronts <= 1 ? '0-1' : fronts <= 3 ? '2-3' : fronts <= 5 ? '4-5' : '6+';
  const b = (byFront[key] ??= { races: 0, frontWins: 0, backWins: 0, frontRuns: 0, backRuns: 0 });
  b.races++;
  b.frontRuns += fronts;
  b.backRuns += field.filter((e) => BACK.includes(e.tactic!)).length;
  if (FRONT.includes(field[w]!.tactic!)) b.frontWins++;
  if (BACK.includes(field[w]!.tactic!)) b.backWins++;
  if (k < 8) samples.push({ field, res, len, k });
  // コースの長さごと・最後の区間ごと（D327）
  const fin = SECTION_JA[course.segments[course.segments.length - 1]!.kind];
  for (const [table, key] of [
    [byLen, `${len}m`],
    [byFin, `最後が${fin}`],
  ] as const) {
    const g = (table[key] ??= { races: 0, slow: 0, mid: 0, high: 0, fw: 0, fr: 0, bw: 0, br: 0 });
    g.races++;
    if (res.pace) g[res.pace]++;
    g.fr += fronts;
    g.br += field.filter((e) => BACK.includes(e.tactic!)).length;
    if (FRONT.includes(field[w]!.tactic!)) g.fw++;
    if (BACK.includes(field[w]!.tactic!)) g.bw++;
  }
  // スタミナを使いきった割合（作戦ごと・ペースごと）
  field.forEach((e, i) => {
    const key = `${e2j(e.tactic!)}・${res.pace ? PACE_JA[res.pace] : '-'}`;
    const g = (spent[key] ??= { n: 0, out: 0 });
    g.n++;
    if ((res.spentAt?.[i] ?? -1) >= 0) g.out++;
  });
}

/** 割合（%。小数1けた）。 */
const pct = (x: number, of = N) => `${Math.round((x / of) * 1000) / 10}%`;
const lines: string[] = [];
lines.push(`# レースの展開の数（版${RULES}・${N}レース・8羽）`, '');
lines.push(`| 見るところ | 数 |`, `|---|---|`);
lines.push(`| 先頭の入れかわり（1レースの平均。1割を過ぎてから） | ${(changes / N).toFixed(2)} 回 |`);
lines.push(`| 直線の入り口（65%）で先頭のカモが勝つ | ${pct(stretchLeaderWins)} |`);
lines.push(`| 勝ったカモの、直線の入り口での順位 | ${winnerRankAtStretch.map((x, i) => `${i + 1}番手 ${pct(x)}`).join('・')} |`);
lines.push(`| 1着と2着の差（平均。計算の秒） | ${(marginSum / N).toFixed(2)} 秒 |`);
lines.push(`| ゴールで1着と2着が 1m 未満（鼻差・団子） | ${pct(close)} |`);
lines.push(`| ゴールで1着と2着が 5m 以上（ちぎって勝つ） | ${pct(wide)} |`);
lines.push(`| ゴールの瞬間の、先頭から最後方まで（平均） | ${(spreadSum / N).toFixed(1)} m |`, '');
lines.push(
  `## 前に行くカモ（大逃げ・逃げ・先行）の数と、勝つ作戦`,
  '',
  `| 前に行くカモ | レース | 前に行く作戦の勝ち（公平な取り分の何倍） | 後ろで控える作戦の勝ち（同じ） |`,
  `|---|---|---|---|`,
);
for (const key of ['0-1', '2-3', '4-5', '6+']) {
  const b = byFront[key];
  if (!b) continue;
  const fair = (runs: number) => runs / FIELD;
  const ratio = (wins: number, runs: number) => (runs ? (wins / fair(runs)).toFixed(2) : '-');
  lines.push(`| ${key} 羽 | ${b.races} | ${ratio(b.frontWins, b.frontRuns)} | ${ratio(b.backWins, b.backRuns)} |`);
}
for (const [title, table] of [
  ['コースの長さごと', byLen],
  ['最後の区間ごと', byFin],
] as const) {
  lines.push(
    '',
    `## ${title}（ペースの割合と、勝つ作戦）`,
    '',
    '| | レース | スロー | 平均 | ハイ | 前に行く作戦の勝ち | 後ろで控える作戦の勝ち |',
    '|---|---|---|---|---|---|---|',
  );
  for (const [key, g] of Object.entries(table).sort()) {
    const ratio = (wins: number, runs: number) => (runs ? (wins / (runs / FIELD)).toFixed(2) : '-');
    lines.push(
      `| ${key} | ${g.races} | ${pct(g.slow, g.races)} | ${pct(g.mid, g.races)} | ${pct(g.high, g.races)} | ${ratio(g.fw, g.fr)} | ${ratio(g.bw, g.br)} |`,
    );
  }
}
if (Object.keys(spent).some((k) => !k.endsWith('-'))) {
  lines.push('', '## スタミナを使いきった割合（作戦・ペースごと）', '', '| 作戦 | スロー | 平均 | ハイ |', '|---|---|---|---|');
  for (const t of ALL_TACTICS) {
    const cell = (p: keyof typeof PACE_JA) => {
      const g = spent[`${e2j(t)}・${PACE_JA[p]}`];
      return g ? pct(g.out, g.n) : '-';
    };
    lines.push(`| ${e2j(t)} | ${cell('slow')} | ${cell('mid')} | ${cell('high')} |`);
  }
}
mkdirSync(OUT, { recursive: true });
writeFileSync(join(OUT, `stats-v${RULES}.md`), `${lines.join('\n')}\n`);
process.stdout.write(`${lines.join('\n')}\n`);

/** 1レースの「先頭からの差（m）」の線（横は距離の割合、縦は先頭からの差）。 */
function chart(s: (typeof samples)[number]): string {
  const W = 520;
  const H = 260;
  const MAXGAP = 40;
  const tr = s.res.track;
  const lastT = tr.findIndex((row) => Math.max(...row) >= s.len);
  const rows = tr.slice(0, lastT < 0 ? tr.length : lastT + 1);
  const paths = s.field.map((e, i) => {
    const pts = rows.map((row) => {
      const lead = Math.max(...row);
      const x = (lead / s.len) * W;
      const y = Math.min(MAXGAP, lead - row[i]!) * (H / MAXGAP);
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    });
    const win = s.res.order[0] === i;
    return `<polyline fill="none" stroke="${COLORS[e.tactic!]}" stroke-width="${win ? 4 : 2}" points="${pts.join(' ')}"/>`;
  });
  const stretchX = STRETCH_AT * W;
  const legend = s.res.order.map((i, p) => `${p + 1}着 ${e2j(s.field[i]!.tactic!)}`).join('　');
  return `<figure><svg width="${W}" height="${H}" style="background:#1e2140"><line x1="${stretchX}" y1="0" x2="${stretchX}" y2="${H}" stroke="#555" stroke-dasharray="4"/>${paths.join('')}</svg><figcaption>レース ${s.k}（${s.len}m）: ${legend}</figcaption></figure>`;
}
/** 作戦の日本語。 */
function e2j(t: Tactic): string {
  return { oonige: '大逃げ', nige: '逃げ', senko: '先行', jizai: '自在', sashi: '差し', oikomi: '追い込み' }[t];
}
const legend = ALL_TACTICS.map((t) => `<span style="color:${COLORS[t]}">■${e2j(t)}</span>`).join(' ');
const html = `<!doctype html><meta charset="utf-8"><body style="margin:0;padding:12px;background:#111;color:#eee;font:13px sans-serif;width:1100px"><div>${legend}（太い線が1着。縦は先頭からの差 0〜40m、横はレースの進み。点線は直線の入り口）</div><div style="display:flex;flex-wrap:wrap;gap:12px">${samples.map(chart).join('')}</div></body>`;
const browser = await chromium.launch({ channel: 'msedge' });
const page = await browser.newPage({ viewport: { width: 1124, height: 1300 } });
await page.setContent(html);
await page.screenshot({ path: join(OUT, `charts-v${RULES}.png`), fullPage: true });
await browser.close();
say(`レースの展開: ${OUT}`);
