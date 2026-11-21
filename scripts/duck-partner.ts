/**
 * いっしょに走る調教（D160）の効き方を測る（開発用）。同じ卵を、相手なし・毎回 G1 の段の相手・毎回同じ段の相手で育てて、G1 まで行く・優勝の割合を比べる。
 * 相手は毎レースちがうカモ小屋のカモ（同じ相手は1日1回なので、カモ小屋にカモが多い人の、いちばん得な使い方）。
 * 使い方: tsx scripts/duck-partner.ts（N=1日あたりの羽数）
 */
import {
  BASE_FOODS,
  FOOD_SECTION,
  careerStep,
  hasTrait,
  newCareer,
  nextField,
  raceOptions,
  SECTIONS,
  TACTICS,
  type Ability,
  type Career,
  type Partner,
  type RaceOption,
  type Section,
  type Tactic,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { log } from '../src/server/log.ts';

const N = Number(process.env.N ?? 1000);
const dates = ['2026-11-12', '2026-11-13', '2026-11-14'];
type Policy = 'none' | 'top' | 'same';
let seed = 3;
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

/** 1羽を引退まで育てる。oracle なら本当の能力で選び、いっしょに走る相手は policy（なし・G1 の段・同じ段）にする。 */
function play(date: string, key: string, oracle: boolean, policy: Policy): Career {
  let c = newCareer(date, key);
  while (c.stage !== 'retired') {
    const opts = raceOptions(c, key);
    const opt = oracle ? opts.reduce((x, o) => (fit(c, o) > fit(c, x) ? o : x)) : opts[Math.floor(rand() * opts.length)]!;
    let t: Training = oracle ? longest(opt) : (['run', 'swim', 'fly', 'rest'] as Training[])[Math.floor(rand() * 4)]!;
    if (oracle && c.motivation <= -1) t = 'rest';
    const best = SECTIONS.reduce<Section>((x, s) => (c.ability[s] > c.ability[x] ? s : x), 'run');
    const fav = oracle && c.ability.fav ? c.ability.fav : BASE_FOODS.find((x) => FOOD_SECTION[x] === best)!;
    const last2 = c.races.slice(-2).map((r) => r.food);
    const f = !oracle ? BASE_FOODS[Math.floor(rand() * 3)]! : last2.length === 2 && last2.every((x) => x === fav) ? BASE_FOODS.find((x) => x !== fav)! : fav;
    const partner: Partner | undefined = policy === 'none' || t === 'rest' ? undefined : { id: c.races.length + 1, step: policy === 'top' ? 4 : careerStep(c) };
    const others = nextField(c, key, t, opt).field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
    const tac: Tactic = oracle ? bestTactic(c.ability, others) : TACTICS[Math.floor(rand() * 3)]!;
    c = playTurn(c, key, {
      option: opts.indexOf(opt),
      training: t,
      food: f,
      ...(partner ? { partner } : {}),
      ...(c.stage !== 'maiden' ? { tactic: tac } : {}),
    }).career;
  }
  return c;
}

const lines: string[] = [];
for (const oracle of [true, false]) {
  for (const policy of ['none', 'top', 'same'] as const) {
    let g1 = 0;
    let win = 0;
    let escaped = 0;
    let all = 0;
    for (const date of dates) {
      for (let i = 0; i < N; i++) {
        seed = i * 11 + 1;
        const c = play(date, `pt${i}`, oracle, policy);
        all++;
        if (c.endReason !== 'mishori') escaped++;
        if (c.races.some((r) => r.stage === 'kessho')) g1++;
        if (c.races.some((r) => r.stage === 'kessho' && r.place === 1)) win++;
      }
    }
    const pc = (x: number) => `${((x / all) * 100).toFixed(1)}%`;
    lines.push(`${oracle ? '読みきった人' : 'でたらめ'}・相手 ${policy.padEnd(5)} 未勝利脱出 ${pc(escaped)}  G1 ${pc(g1)}  優勝 ${pc(win)}`);
  }
}
log.info(`いっしょに走る調教（各 ${N * dates.length}羽）\n${lines.join('\n')}`);
