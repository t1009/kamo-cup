/**
 * わざごとの強さを測る（開発用。D373）。画面の「おまかせ」で育てる途中の場面（日ごとにコースの状態がちがうので、何日ぶんか）で、
 * 次のレースを「そのわざだけ持つ」と「わざなし」で、本番と同じ手順（prepareTurn）で走らせ、1戦あたりの着順の上がりと勝率の差を出す。
 * 作戦を選べるレースの作戦（おまかせは先行）と、格上の札があれば選ぶか、を変えて測れる（人が選べる場面で効くわざは、おまかせでは弱く出るため）。
 * 使い方: npx tsx scripts/waza-power.ts [1日の羽数] [日数] [始めの卵の日] [作戦（senko・sashi・oikomi など）] [up（格上の札を選ぶ）] [わざの id をカンマで]
 */
import { classIndex, raceOptions, simulateRace, WAZA, WAZA50_RULES, WAZA_NAME, WAZA_RANK, type Career, type Tactic, type Waza } from '../src/core/duckrace.ts';
import { rulesFrom, rulesOf } from '../src/core/duckrules.ts';
import { prepareTurn, type TurnChoice } from '../src/core/duckturn.ts';
import { log } from '../src/server/log.ts';
import { daysFrom, raiseCareer, screenPick } from './story-plan.ts';

/** 1日の羽数・日数・始めの卵の日（引数がなければ）。 */
const DEFAULT_PER_DAY = 15;
const DEFAULT_DAYS = 14;
const DEFAULT_DAY = rulesFrom(WAZA50_RULES);
/** 1羽のレースの数の上限（引退しないカモで止まらないように）。 */
const MAX_TURNS = 40;

const perDay = Number(process.argv[2] ?? DEFAULT_PER_DAY);
const days = Number(process.argv[3] ?? DEFAULT_DAYS);
const firstDay = process.argv[4] ?? DEFAULT_DAY;
const tactic = process.argv[5] as Tactic | undefined;
const pickUp = process.argv[6] === 'up';
const only = process.argv[7]?.split(',');

/** 選び方: おまかせに、作戦と「格上の札を選ぶ」を上書きする。 */
function pick(c: Career, key: string): TurnChoice {
  const base = screenPick(c, key);
  const up = pickUp ? raceOptions(c, key).findIndex((o) => o.grade !== undefined && classIndex(o.grade) > classIndex(c.stage)) : -1;
  return { ...base, ...(tactic && base.tactic ? { tactic } : {}), ...(up === -1 ? {} : { option: up }) };
}

/** 測る場面（育てる途中のカモと、その回の選び方）。 */
interface Scene {
  c: Career;
  key: string;
  choice: TurnChoice;
}
const scenes: Scene[] = [];
for (const day of daysFrom(firstDay, days))
  for (let k = 0; k < perDay; k++) {
    const key = `power-${String(k)}`;
    raiseCareer(day, key, MAX_TURNS, (c, choice) => scenes.push({ c, key, choice }), pick);
  }

/** その場面で、わざを ws だけにして次のレースを走らせた自分の着順（調教のコツはなしにして、ほかのわざが混ざらないように）。 */
function placeWith(s: Scene, ws: Waza[]): number {
  const c: Career = { ...s.c, waza: ws, kotsu: {} };
  const { field, option } = prepareTurn(c, s.key, s.choice);
  const result = simulateRace(field, option.seed, option.course, option.weather, false, option.going ?? 'ryo', rulesOf(c));
  return result.order.indexOf(field.findIndex((entrant) => entrant.isPlayer)) + 1;
}

const base = scenes.map((s) => placeWith(s, []));
const baseWin = base.filter((p) => p === 1).length / base.length;
const lines = [
  `場面 ${String(scenes.length)}（${firstDay} から${String(days)}日・作戦 ${tactic ?? 'おまかせ'}${pickUp ? '・格上を選ぶ' : ''}）・わざなしの勝率 ${(baseWin * 100).toFixed(1)}%`,
  '段\tid\t名前\t着順の上がり\t勝率の差(pt)',
];
for (const w of WAZA.filter((x) => !only || only.includes(x))) {
  let gain = 0;
  let wins = 0;
  for (const [k, s] of scenes.entries()) {
    const p = placeWith(s, [w]);
    gain += base[k]! - p;
    if (p === 1) wins++;
  }
  lines.push([WAZA_RANK[w], w, WAZA_NAME[w], (gain / scenes.length).toFixed(3), ((wins / scenes.length - baseWin) * 100).toFixed(2)].join('\t'));
}
log.info(lines.join('\n'));
