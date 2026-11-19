/**
 * とくべつなエサ（D158）の効き方を測る（開発用）。同じ卵を、エサの使い方だけ変えて育て、G1 まで行く・優勝の割合を比べる。
 * - なし: いつものエサだけ（好物）
 * - サイダー: やる気がふつう以下ならサイダー
 * - 無料のとくべつ: おかゆ・お祝いケーキが出たら使う＋サイダー
 * - ごちそう（pt）: はじめての重賞で特上ごちそう（ほかは無料のとくべつ）
 * - プロテイン（pt）: 1戦目でプロテイン（ほかは無料のとくべつ）
 * 選び方は「読みきった人」と「でたらめ」の2つ。
 * 使い方: tsx scripts/duck-food.ts（N=1日あたりの羽数）
 */
import {
  BASE_FOODS,
  FOOD_SECTION,
  foodAvailable,
  hasTrait,
  newCareer,
  nextField,
  raceOptions,
  SECTIONS,
  TACTICS,
  type Ability,
  type Career,
  type Food,
  type RaceOption,
  type Section,
  type Tactic,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { log } from '../src/server/log.ts';

const N = Number(process.env.N ?? 1000);
const dates = ['2026-11-12', '2026-11-13', '2026-11-14'];
type Policy = 'none' | 'cider' | 'free' | 'gochiso' | 'protein';
let seed = 5;
/** 決まった種から毎回同じ並びを出す乱数（0 以上 1 未満）。 */
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;

/** コースと天気の、そのカモへの合い方（本当の能力で）。 */
const fit = (c: Career, o: RaceOption) =>
  o.course.segments.reduce((t, g) => t + c.ability[g.kind] * g.len, 0) / 100 + (o.weather === c.ability.weather ? 1.5 : 0);
/** コースでいちばん長い区間（読みきった人はここを調教する）。 */
const longest = (o: RaceOption): Section => o.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
/** ほかの先行の数と気質から、合う作戦を選ぶ（先行が多ければ差し、いなければ先行）。 */
function bestTactic(a: Ability, otherSenko: number): Tactic {
  if (otherSenko >= 2) return 'sashi';
  if (otherSenko === 0) return hasTrait(a, 'nonbiri') ? 'jizai' : 'senko';
  return hasTrait(a, 'oikomi') ? 'sashi' : 'senko';
}

/** エサを選ぶ（いつものエサは好物。続けすぎない）。 */
function pickFood(c: Career, policy: Policy, oracle: boolean): Food {
  const best = SECTIONS.reduce((x, s) => (c.ability[s] > c.ability[x] ? s : x), 'run' as Section);
  const fav = oracle && c.ability.fav ? c.ability.fav : BASE_FOODS.find((x) => FOOD_SECTION[x] === best)!;
  const last2 = c.races.slice(-2).map((r) => r.food);
  const plain: Food = last2.length === 2 && last2.every((x) => x === fav) ? BASE_FOODS.find((x) => x !== fav)! : fav;
  if (policy === 'none') return plain;
  if (policy === 'protein' && c.races.length === 0 && foodAvailable(c, 'protein')) return 'protein';
  if (policy === 'gochiso' && (c.stage === 'junkessho' || c.stage === 'g2') && foodAvailable(c, 'gochiso')) return 'gochiso';
  if (policy !== 'cider') {
    if (foodAvailable(c, 'okayu')) return 'okayu';
    if (foodAvailable(c, 'cake')) return 'cake';
  }
  const lastFood = c.races.length ? c.races[c.races.length - 1]!.food : undefined;
  if (c.motivation <= 0 && lastFood !== 'cider') return 'cider';
  return plain;
}

/** 1羽を引退まで育てる。oracle なら本当の能力で選び、エサは policy の使い方にする。 */
function play(date: string, key: string, oracle: boolean, policy: Policy): Career {
  let c = newCareer(date, key);
  while (c.stage !== 'retired') {
    const opts = raceOptions(c, key);
    const opt = oracle ? opts.reduce((x, o) => (fit(c, o) > fit(c, x) ? o : x)) : opts[Math.floor(rand() * opts.length)]!;
    let t: Training = oracle ? longest(opt) : (['run', 'swim', 'fly', 'rest'] as Training[])[Math.floor(rand() * 4)]!;
    if (oracle && c.motivation <= -1 && policy === 'none') t = 'rest';
    const f = oracle || policy !== 'none' ? pickFood(c, policy, oracle) : BASE_FOODS[Math.floor(rand() * 3)]!;
    const others = nextField(c, key, t, opt).field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
    const tac: Tactic = oracle ? bestTactic(c.ability, others) : TACTICS[Math.floor(rand() * 3)]!;
    c = playTurn(c, key, { option: opts.indexOf(opt), training: t, food: f, ...(c.stage !== 'maiden' ? { tactic: tac } : {}) }).career;
  }
  return c;
}

const lines: string[] = [];
for (const oracle of [true, false]) {
  for (const policy of ['none', 'cider', 'free', 'gochiso', 'protein'] as const) {
    let g1 = 0;
    let win = 0;
    let all = 0;
    for (const date of dates) {
      for (let i = 0; i < N; i++) {
        seed = i * 7 + 1;
        const c = play(date, `fd${i}`, oracle, policy);
        all++;
        if (c.races.some((r) => r.stage === 'kessho')) g1++;
        if (c.races.some((r) => r.stage === 'kessho' && r.place === 1)) win++;
      }
    }
    lines.push(`${oracle ? '読みきった人' : 'でたらめ'}・${policy.padEnd(8)} G1 ${((g1 / all) * 100).toFixed(1)}%  優勝 ${((win / all) * 100).toFixed(1)}%`);
  }
}
log.info(`とくべつなエサ（各 ${N * dates.length}羽）\n${lines.join('\n')}`);
