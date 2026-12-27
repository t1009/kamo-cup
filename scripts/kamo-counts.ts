/**
 * KAMO CUP の「どこでやめているか」を表で見る（運営用。D099）。
 * 使い方（PowerShell）:
 *   $env:KAMO_URL = 'https://（公開した URL）'; $env:ADMIN_TOKEN = '（.env の ADMIN_TOKEN）'; npx tsx scripts/kamo-counts.ts 14
 * 引数は日数（既定 14）。トークンはコードに書かず、環境変数で渡す。
 */
import { log } from '../src/server/log.ts';

const base = process.env.KAMO_URL ?? 'http://localhost:8787';
const token = process.env.ADMIN_TOKEN;
const days = Number(process.argv[2] ?? 14);
if (!token) {
  log.error('ADMIN_TOKEN を環境変数で渡してください');
  process.exit(1);
}
const res = await fetch(`${base}/api/admin/kamo/counts?days=${days}`, { headers: { authorization: `Bearer ${token}` } });
if (!res.ok) {
  log.error(`読めませんでした（${res.status}）`);
  process.exit(1);
}
/** 来た元ごとの数（D320）。 */
interface Funnel {
  open: number;
  touch: number;
  hatch: number;
  race2: number;
  return: number;
}
const rows = (await res.json()) as { date: string; counts: Record<string, number>; rates: Record<string, number | null>; bySource?: Record<string, Funnel> }[];
const cols = ['open', 'return', 'touch', 'egg_view', 'egg_tap', 'land', 'land_play', 'hatch', 'race1', 'race2', 'retire', 'share', 'final_pick', 'duel_run'];
/** 来た元（D270。5つの分け方）。 */
const srcCols = ['src_x', 'src_sns', 'src_search', 'src_link', 'src_direct'];
const rateCols = Object.keys(rows[0]?.rates ?? {});
/** 表の列をそろえるため、左を空白で埋めて n 文字にする。 */
const pad = (s: string, n: number) => s.padStart(n);
process.stdout.write(`日付        ${cols.map((c) => pad(c, 11)).join('')}\n`);
for (const r of rows) process.stdout.write(`${r.date}  ${cols.map((c) => pad(String(r.counts[c] ?? 0), 11)).join('')}\n`);
process.stdout.write(`\n日付        ${rateCols.map((c) => pad(c, 12)).join('')}\n`);
for (const r of rows) process.stdout.write(`${r.date}  ${rateCols.map((c) => pad(r.rates[c] === null ? '-' : `${r.rates[c]}%`, 12)).join('')}\n`);
process.stdout.write(`\n来た元      ${srcCols.map((c) => pad(c, 11)).join('')}\n`);
for (const r of rows) process.stdout.write(`${r.date}  ${srcCols.map((c) => pad(String(r.counts[c] ?? 0), 11)).join('')}\n`);

// 「競走ガモに生まれたら」（D430）: 開いた → 流しはじめた → カードまで見た → シェア → そこからゲームへ
const lifeCols = ['life_open', 'life_play', 'life_end', 'life_share', 'via_umaretara'];
process.stdout.write(`\n生まれたら  ${lifeCols.map((c) => pad(c, 15)).join('')}\n`);
for (const r of rows) process.stdout.write(`${r.date}  ${lifeCols.map((c) => pad(String(r.counts[c] ?? 0), 15)).join('')}\n`);

// 来た元ごとの「開いた → さわった → 卵を割った → 2戦目 → 次の日も来た」（D320。?via= のしるしがある人は、しるしのほうに入る）
process.stdout.write(`
来た元ごと（開いた/さわった/卵/2戦目/次の日。さわったは 2026-12-26 から）
`);
for (const r of rows) {
  const parts = Object.entries(r.bySource ?? {})
    .sort((a, b) => b[1].open - a[1].open)
    .map(([k, f]) => `${k.replace(/^(via|src)_/, (_m, p: string) => (p === 'via' ? '#' : ''))} ${f.open}/${f.touch}/${f.hatch}/${f.race2}/${f.return}`);
  process.stdout.write(`${r.date}  ${parts.join('  ') || '-'}
`);
}
