/**
 * KAMO CUP の「腕の差」を測る（開発用）。同じ卵を、選び方の違う3人に育てさせて比べる。
 * - でたらめ: レース・調教・エサをでたらめに選ぶ
 * - 調教だけ上手: レースはでたらめ。調教は選んだコースでいちばん長い区間、エサは好物（続けすぎない）
 * - 読みきった人: 本当の得意を知っていて、得意な区間が長いコース・得意な天気を選び、いちばん長い区間を調教し、好物をあげる。
 *   トーナメントの作戦は、性格と持久力から選ぶ（でたらめ・調教だけ上手は、作戦をでたらめに選ぶ）
 * 使い方: tsx scripts/duck-skill.ts
 */
import {
  advance, feed, hasTrait, motivationPrep, newCareer, raceOptions, MOTIVATION_SPEED, OPPONENT_LEVEL, SECTIONS, TACTICS, type Ability, type Career, type Food, type RaceOption, type Section, type Tactic, type Training,
} from '../src/core/duckrace.ts';

// 相手の強さを試すとき: LEVELS=0.8,0.9,1,1.1 tsx scripts/duck-skill.ts
if (process.env.LEVELS) {
  const [m, y, j, k] = process.env.LEVELS.split(',').map(Number);
  Object.assign(OPPONENT_LEVEL, { maiden: m, yosen: y, junkessho: j, kessho: k });
}
const N = Number(process.env.N ?? 1000);
const dates = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'];
type Strategy = 'random' | 'train' | 'oracle';
const FOODS: Food[] = ['pan', 'sakana', 'aona'];
const FOOD_SECTION: Record<Food, Section> = { pan: 'fly', sakana: 'swim', aona: 'run' };

/** 読みきった人の作戦。出走表のほかの先行の数と、性格から選ぶ（src/core/duckmemo.ts の tacticAdvice と同じ考え方）。 */
function bestTactic(a: Ability, otherSenko: number): Tactic {
  if (otherSenko >= 2) return 'sashi';
  if (otherSenko === 0) return hasTrait(a, 'nonbiri') ? 'jizai' : 'senko';
  return hasTrait(a, 'oikomi') ? 'sashi' : hasTrait(a, 'ochoshi') ? 'senko' : 'jizai';
}

/** コースと天気の、そのカモへの合い方（本当の能力で計算）。 */
function fit(a: Ability, o: RaceOption): number {
  return o.course.segments.reduce((s, g) => s + a[g.kind] * g.len, 0) / 100 + (o.weather === a.weather ? 1.5 : 0);
}

function longest(o: RaceOption): Section {
  return o.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
}

let seed = 7;
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;

function play(date: string, key: string, st: Strategy): Career {
  let c = newCareer(date, key);
  const foods: Food[] = [];
  while (c.stage !== 'retired') {
    const opts = raceOptions(c, key);
    let opt: RaceOption;
    let t: Training;
    let f: Food;
    if (st === 'random') {
      opt = opts[Math.floor(rand() * opts.length)]!;
      t = (['run', 'swim', 'fly', 'rest'] as Training[])[Math.floor(rand() * 4)]!;
      f = FOODS[Math.floor(rand() * 3)]!;
    } else {
      opt = st === 'oracle' ? opts.reduce((x, o) => (fit(c.ability, o) > fit(c.ability, x) ? o : x)) : opts[Math.floor(rand() * opts.length)]!;
      // いちばん長い区間を調教する（当日の効果は区間の長さに比例して効く）。上手な人は、やる気が下がっていたら休ませる
      t = longest(opt);
      const last = c.races.length ? c.races[c.races.length - 1]!.training : null;
      if (st === 'oracle' && (c.motivation <= -1 || t === last)) t = c.motivation <= 0 ? 'rest' : t;
      const best = SECTIONS.reduce((x, s) => (c.ability[s] > c.ability[x] ? s : x), 'run' as Section);
      const fav = st === 'oracle' && c.ability.fav ? c.ability.fav : FOODS.find((x) => FOOD_SECTION[x] === best)!;
      const last2 = foods.slice(-2);
      f = last2.length === 2 && last2.every((x) => x === fav) ? FOODS.find((x) => x !== fav)! : fav;
    }
    const mood = feed(c.ability, f, foods, Math.floor(rand() * 1e9)).mood;
    foods.push(f);
    const last = c.races.length ? c.races[c.races.length - 1]!.training : null;
    const mot = motivationPrep(c.motivation, t, last, mood).m;
    const others = nextField(c, key, t, opt).field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
    const tac: Tactic = c.stage === 'maiden' ? 'jizai' : st === 'oracle' ? bestTactic(c.ability, others) : TACTICS[Math.floor(rand() * 3)]!;
    const one = runWith(c, key, t, opt, mot * MOTIVATION_SPEED, tac);
    c = advance(c, { stage: c.stage, place: one.place, training: t, splits: one.splits, food: f, motivation: mot });
  }
  return c;
}

import { nextField, simulateRace } from '../src/core/duckrace.ts';
function runWith(c: Career, key: string, t: Training, opt: RaceOption, cond: number, tac: Tactic) {
  const { field } = nextField(c, key, t, opt, cond, tac);
  const res = simulateRace(field, opt.seed, opt.course, opt.weather);
  const me = field.findIndex((e) => e.isPlayer);
  return { place: res.order.indexOf(me) + 1, splits: res.splits[me]! };
}

const row = (label: string, st: Strategy) => {
  let mishori = 0;
  let final = 0;
  let win = 0;
  let maidenRuns = 0;
  let escaped = 0;
  for (const date of dates) {
    for (let i = 0; i < N; i++) {
      const c = play(date, `p${i}`, st);
      if (c.endReason === 'mishori') mishori++;
      else {
        escaped++;
        maidenRuns += c.races.filter((r) => r.stage === 'maiden').length;
      }
      if (c.races.some((r) => r.stage === 'kessho')) final++;
      if (c.races.some((r) => r.stage === 'kessho' && r.place === 1)) win++;
    }
  }
  const all = N * dates.length;
  const pc = (x: number) => `${((x / all) * 100).toFixed(1)}%`.padStart(6);
  process.stdout.write(`${label.padEnd(10, '　')} 未勝利脱出 ${pc(all - mishori)}（平均 ${(maidenRuns / Math.max(1, escaped)).toFixed(1)}戦目）  決勝 ${pc(final)}  優勝 ${pc(win)}\n`);
};
row('でたらめ', 'random');
row('調教だけ上手', 'train');
row('読みきった人', 'oracle');
