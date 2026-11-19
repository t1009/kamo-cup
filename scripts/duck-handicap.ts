/**
 * 対戦のハンデ（D154）の距離を決める（開発用）。
 * 今日の卵を、選び方の違う人（でたらめ・調教だけ上手・読みきった人）に育てさせて、引退したカモをハンデの段（未勝利〜G1 優勝）に分ける。
 * 段の違うカモどうしを、1対1と6羽立てで走らせ、段ごとの距離の表（T）ごとに、強いカモの勝ち方を比べる。
 * 手順は、どちらも同じ考え方（コースのいちばん長い区間を調教・好物・作戦は自在）にして、ハンデの効きだけを見る。
 * 使い方: tsx scripts/duck-handicap.ts（N=育てる数、R=1組の対戦の数、T=表を「/」で区切って 例 0,8,14,19,22/0,10,17,22,25）
 */
import {
  hasTrait,
  newCareer,
  nextField,
  raceOptions,
  rng,
  simulateRace,
  SECTIONS,
  TACTICS,
  type Ability,
  type Career,
  type Course,
  type BaseFood,
  type Food,
  type RaceOption,
  type Section,
  type Tactic,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { HANDICAP_BACK, HCAP_LABEL, handicapStep, versusCourse, versusEntrant, versusField, type VersusPrep } from '../src/core/duckversus.ts';
import { log } from '../src/server/log.ts';

const N = Number(process.env.N ?? 1500);
const R = Number(process.env.R ?? 3000);
const TABLES = (process.env.T ?? `0,0,0,0,0/${HANDICAP_BACK.join(',')}`).split('/').map((t) => t.split(',').map(Number));
const FOODS: BaseFood[] = ['pan', 'sakana', 'aona'];
const FOOD_SECTION: Record<BaseFood, Section> = { pan: 'fly', sakana: 'swim', aona: 'run' };
type Strategy = 'random' | 'train' | 'oracle';

let seed = 11;
/** 決まった種から毎回同じ並びを出す乱数（0 以上 1 未満）。 */
const rand = () => ((seed = (seed * 1103515245 + 12345) >>> 0) >>> 8) / 16777216;

/** コースと天気の、そのカモへの合い方（本当の能力で。scripts/duck-skill.ts と同じ考え方を短く）。 */
function fit(c: Career, o: RaceOption): number {
  const a = c.ability;
  return o.course.segments.reduce((t, g) => t + a[g.kind] * g.len, 0) / 100 + (o.weather === a.weather ? 1.5 : 0);
}
/** コースでいちばん長い区間（読みきった人はここを調教する）。 */
const longest = (o: { segments: Course['segments'] }): Section => o.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
/** ほかの先行の数と気質から、合う作戦を選ぶ（先行が多ければ差し、いなければ先行）。 */
function bestTactic(a: Ability, otherSenko: number): Tactic {
  if (otherSenko >= 2) return 'sashi';
  if (otherSenko === 0) return hasTrait(a, 'nonbiri') ? 'jizai' : 'senko';
  return hasTrait(a, 'oikomi') ? 'sashi' : 'senko';
}

/** 今日の卵を引退まで育てる。 */
function play(date: string, key: string, st: Strategy): Career {
  let c = newCareer(date, key);
  while (c.stage !== 'retired') {
    const opts = raceOptions(c, key);
    const opt = st === 'oracle' ? opts.reduce((x, o) => (fit(c, o) > fit(c, x) ? o : x)) : opts[Math.floor(rand() * opts.length)]!;
    let t: Training = st === 'random' ? (['run', 'swim', 'fly', 'rest'] as Training[])[Math.floor(rand() * 4)]! : longest(opt.course);
    if (st === 'oracle' && c.motivation <= -1) t = 'rest';
    const best = SECTIONS.reduce((x, s) => (c.ability[s] > c.ability[x] ? s : x), 'run' as Section);
    const f =
      st === 'random' ? FOODS[Math.floor(rand() * 3)]! : st === 'oracle' && c.ability.fav ? c.ability.fav : FOODS.find((x) => FOOD_SECTION[x] === best)!;
    const others = nextField(c, key, t, opt).field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
    const tac: Tactic = st === 'oracle' ? bestTactic(c.ability, others) : TACTICS[Math.floor(rand() * 3)]!;
    c = playTurn(c, key, { option: opts.indexOf(opt), training: t, food: f, ...(c.stage !== 'maiden' ? { tactic: tac } : {}) }).career;
  }
  return c;
}

// 段ごとのカモ
const pool: Array<Array<{ c: Career; key: string }>> = HCAP_LABEL.map(() => []);
const dates = ['2026-11-12', '2026-11-13', '2026-11-14'];
for (const st of ['random', 'train', 'oracle'] as const) {
  for (const date of dates) {
    for (let i = 0; i < N; i++) {
      const key = `${st}${i}`;
      const c = play(date, key, st);
      pool[handicapStep(c)]!.push({ c, key });
    }
  }
}
const lines: string[] = [`段ごとのカモの数: ${HCAP_LABEL.map((l, k) => `${l} ${pool[k]!.length}`).join('・')}`];

/** 同じ考え方の手順（コースのいちばん長い区間を調教・好物・自在）。 */
const prepFor = (c: Career, course: Course): VersusPrep => {
  const best = SECTIONS.reduce((x, s) => (c.ability[s] > c.ability[x] ? s : x), 'run' as Section);
  return { training: longest(course), food: c.ability.fav ?? FOODS.find((x) => FOOD_SECTION[x] === best)!, tactic: 'jizai' };
};
/** その段のカモから、乱数で1羽を選ぶ。 */
const pick = (k: number, r: () => number) => pool[k]![Math.floor(r() * pool[k]!.length)]!;

for (const m of TABLES) {
  const r = rng(1234);
  // 1対1: 段の差ごとの、強いカモの勝率
  const byDiff = [0, 0, 0, 0, 0].map(() => ({ win: 0, n: 0 }));
  for (let a = 0; a < HCAP_LABEL.length; a++) {
    for (let b = a + 1; b < HCAP_LABEL.length; b++) {
      if (!pool[a]!.length || !pool[b]!.length) continue;
      for (let i = 0; i < R; i++) {
        const s = Math.floor(r() * 2 ** 31);
        const { course, weather } = versusCourse(s);
        const lo = pick(a, r);
        const hi = pick(b, r);
        const { field, at } = versusField(
          [versusEntrant(lo.c, lo.key, prepFor(lo.c, course), 'lo'), versusEntrant(hi.c, hi.key, prepFor(hi.c, course), 'hi')],
          s,
          m,
        );
        const res = simulateRace(field, s, course, weather);
        byDiff[b - a]!.n++;
        if (res.order[0] === at[1]) byDiff[b - a]!.win++;
      }
    }
  }
  // 6羽立て: 段をでたらめに混ぜたときの、段ごとの1着の割合（1羽あたり。公平なら 1/6 = 16.7%）
  const share = HCAP_LABEL.map(() => ({ win: 0, n: 0 }));
  for (let i = 0; i < R * 3; i++) {
    const s = Math.floor(r() * 2 ** 31);
    const { course, weather } = versusCourse(s);
    const ks = Array.from({ length: 6 }, () => Math.floor(r() * HCAP_LABEL.length)).filter((k) => pool[k]!.length);
    const ducks = ks.map((k) => pick(k, r));
    const { field, at } = versusField(
      ducks.map((d, j) => versusEntrant(d.c, d.key, prepFor(d.c, course), `p${j}`)),
      s,
      m,
    );
    const res = simulateRace(field, s, course, weather);
    ks.forEach((k, j) => {
      share[k]!.n++;
      if (res.order[0] === at[j]) share[k]!.win++;
    });
  }
  const pc = (x: { win: number; n: number }) => (x.n ? `${((x.win / x.n) * 100).toFixed(1)}%` : '-').padStart(6);
  lines.push(
    `[${m.join(',')}] m: 1対1で強いほうの勝率 段の差1 ${pc(byDiff[1]!)} 差2 ${pc(byDiff[2]!)} 差3 ${pc(byDiff[3]!)} 差4 ${pc(byDiff[4]!)}　｜　6羽立ての1着（1羽あたり）${HCAP_LABEL.map((l, k) => `${l} ${pc(share[k]!)}`).join(' ')}`,
  );
}
log.info(`ハンデの測定\n${lines.join('\n')}`);
