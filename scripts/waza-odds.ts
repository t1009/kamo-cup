/**
 * わざの出方を数える（開発用。D372）。画面の「おまかせ」と同じ選び方で、引退まで N 羽を育て、
 * わざごとに「覚えたカモの割合」と、出やすさの段ごとの平均を出す。
 * 日ごとにコースの状態（良・やや重・重）がちがうので、始めの日から何日ぶんかに分けて育てる（D373）。
 * 使い方: npx tsx scripts/waza-odds.ts [羽数] [始めの卵の日] [日数]
 */
import type { Waza } from '../src/core/duckrace.ts';
import { WAZA, WAZA50_RULES, WAZA_NAME, WAZA_RANK, type WazaRank } from '../src/core/duckwaza.ts';
import { rulesFrom } from '../src/core/duckrules.ts';
import { log } from '../src/server/log.ts';
import { daysFrom, raiseCareer } from './story-plan.ts';

/** 数える羽数・始めの卵の日・日数（引数がなければ）。 */
const DEFAULT_COUNT = 600;
const DEFAULT_DAY = rulesFrom(WAZA50_RULES);
const DEFAULT_DAYS = 14;
/** 1羽のレースの数の上限（引退しないカモで止まらないように）。 */
const MAX_TURNS = 40;

const count = Number(process.argv[2] ?? DEFAULT_COUNT);
const day = process.argv[3] ?? DEFAULT_DAY;
const days = Number(process.argv[4] ?? DEFAULT_DAYS);
const dayList = daysFrom(day, days);
const seen = new Map<Waza, number>();
let total = 0;
let races = 0;
for (let k = 0; k < count; k++) {
  const c = raiseCareer(dayList[k % days]!, `odds-${String(k)}`, MAX_TURNS);
  races += c.races.length;
  for (const w of c.waza ?? []) seen.set(w, (seen.get(w) ?? 0) + 1);
  total += c.waza?.length ?? 0;
}
/** 割合（百分率の字）。 */
const pct = (n: number): string => `${((n / count) * 100).toFixed(1)}%`;
const lines = [`${String(count)}羽（${day} から${String(days)}日） 平均 ${(races / count).toFixed(1)}戦・わざ ${(total / count).toFixed(2)}個`];
for (const rank of ['common', 'uncommon', 'rare', 'legend'] as WazaRank[]) {
  const ws = WAZA.filter((w) => WAZA_RANK[w] === rank);
  const sum = ws.reduce((a, w) => a + (seen.get(w) ?? 0), 0);
  lines.push(`[${rank}] 1種類あたり ${pct(sum / ws.length)}`);
  for (const w of ws.toSorted((a, b) => (seen.get(b) ?? 0) - (seen.get(a) ?? 0))) lines.push(`  ${WAZA_NAME[w]} ${pct(seen.get(w) ?? 0)}`);
}
log.info(lines.join('\n'));
