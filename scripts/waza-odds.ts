/**
 * わざの出方を数える（開発用。D372）。画面の「おまかせ」と同じ選び方で、引退まで N 羽を育て、
 * わざごとに「覚えたカモの割合」と、出やすさの段ごとの平均を出す。
 * 使い方: npx tsx scripts/waza-odds.ts [羽数] [卵の日]
 */
import { newCareer, type Waza } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { WAZA, WAZA_NAME, WAZA_RANK, type WazaRank } from '../src/core/duckwaza.ts';
import { log } from '../src/server/log.ts';
import { screenPick } from './story-plan.ts';

/** 数える羽数と卵の日（引数がなければ）。 */
const DEFAULT_COUNT = 600;
const DEFAULT_DAY = '2026-12-07';
/** 1羽のレースの数の上限（引退しないカモで止まらないように）。 */
const MAX_TURNS = 40;

const count = Number(process.argv[2] ?? DEFAULT_COUNT);
const day = process.argv[3] ?? DEFAULT_DAY;
const seen = new Map<Waza, number>();
let total = 0;
let races = 0;
for (let k = 0; k < count; k++) {
  const key = `odds-${String(k)}`;
  let c = newCareer(day, key);
  for (let turn = 0; c.stage !== 'retired' && turn < MAX_TURNS; turn++) c = playTurn(c, key, screenPick(c, key)).career;
  races += c.races.length;
  for (const w of c.waza ?? []) seen.set(w, (seen.get(w) ?? 0) + 1);
  total += c.waza?.length ?? 0;
}
/** 割合（百分率の字）。 */
const pct = (n: number): string => `${((n / count) * 100).toFixed(1)}%`;
const lines = [`${String(count)}羽（${day}） 平均 ${(races / count).toFixed(1)}戦・わざ ${(total / count).toFixed(2)}個`];
for (const rank of ['common', 'uncommon', 'rare', 'legend'] as WazaRank[]) {
  const ws = WAZA.filter((w) => WAZA_RANK[w] === rank);
  const sum = ws.reduce((a, w) => a + (seen.get(w) ?? 0), 0);
  lines.push(`[${rank}] 1種類あたり ${pct(sum / ws.length)}`);
  for (const w of ws.toSorted((a, b) => (seen.get(b) ?? 0) - (seen.get(a) ?? 0))) lines.push(`  ${WAZA_NAME[w]} ${pct(seen.get(w) ?? 0)}`);
}
log.info(lines.join('\n'));
