/**
 * ファイナルレース（D130）の、人が足りない組を埋める CPU の強さを決める（開発用）。
 * 人の未勝利のカモ（未勝利戦を0〜3戦でたらめに走ったもの）が、CPU 5羽の組で何割勝つかを、CPU の強さごとに測る。
 * 人が6羽そろった組なら、勝つのは6分の1（約17%）。1羽だけで出ても同じくらいになる強さを LAST_FILL_LEVEL にする。
 * 使い方: tsx scripts/duck-final-race.ts
 */
import {
  DUCK_NAMES,
  hashSeed,
  makeAbility,
  newCareer,
  raceOptions,
  rng,
  simulateRace,
  type Career,
  type Entrant,
  type Food,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn, prepareTurn } from '../src/core/duckturn.ts';
import { lastOption, LAST_SIZE } from '../src/core/duckcup.ts';
import { log } from '../src/server/log.ts';

const N = Number(process.env.N ?? 4000);
const LEVELS = (process.env.LEVELS ?? '0.72,0.9,1.0,1.1,1.2,1.35').split(',').map(Number);
const FOODS: Food[] = ['pan', 'sakana', 'aona'];
const TRAIN: Training[] = ['run', 'swim', 'fly', 'rest'];

/** 人の未勝利のカモを1羽（でたらめに0〜3戦。勝ったら、そこまでで止める）。 */
function maidenDuck(i: number, r: () => number): { c: Career; key: string; date: string } {
  const date = new Date(Date.parse('2026-11-16T00:00:00Z') + (i % 28) * 86400e3).toISOString().slice(0, 10);
  const key = `fr${i}`;
  let c = newCareer(date, key);
  const k = Math.floor(r() * 4);
  for (let n = 0; n < k; n++) {
    const next = playTurn(c, key, {
      option: Math.floor(r() * raceOptions(c, key).length),
      training: TRAIN[Math.floor(r() * 4)]!,
      food: FOODS[Math.floor(r() * 3)]!,
    }).career;
    if (next.stage !== 'maiden') break;
    c = next;
  }
  return { c, key, date };
}

for (const level of LEVELS) {
  const r = rng(hashSeed(`calib:${level}`));
  let win = 0;
  for (let i = 0; i < N; i++) {
    const { c, key, date } = maidenDuck(i, r);
    const { course, weather } = lastOption(date);
    const longest = course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
    const training = r() < 0.5 ? longest : TRAIN[Math.floor(r() * 4)]!;
    const me = prepareTurn(c, key, { option: 0, training, food: FOODS[Math.floor(r() * 3)]! }).field.find((e) => e.isPlayer)!;
    const field: Entrant[] = [];
    const lane = Math.floor(r() * LAST_SIZE);
    for (let k = 0; k < LAST_SIZE; k++) {
      if (k === lane) field.push({ ...me, lane: k + 1 });
      else field.push({ name: DUCK_NAMES[k]!, lane: k + 1, ability: makeAbility(r, level), cond: (r() - 0.5) * 0.1, look: 0, tactic: 'jizai' });
    }
    const res = simulateRace(field, Math.floor(r() * 2 ** 31), course, weather);
    if (res.order[0] === lane) win++;
  }
  log.info(`CPU の強さ ${level}: 人の未勝利のカモの1着 ${((win / N) * 100).toFixed(1)}%（目安 16.7%）`);
}
