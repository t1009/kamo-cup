/**
 * KAMO CUP の「腕の差」を測る（開発用）。同じ卵を、選び方の違う3人に育てさせて比べる。
 * - でたらめ: レース・調教・エサをでたらめに選ぶ
 * - 調教だけ上手: レースはでたらめ。調教は選んだコースでいちばん長い区間、エサは好物（続けすぎない）
 * - 読みきった人: 本当の得意を知っていて、得意な区間が長いコース・得意な天気を選び、いちばん長い区間を調教し、好物をあげる。
 *   トーナメントの作戦は、性格と持久力から選ぶ（でたらめ・調教だけ上手は、作戦をでたらめに選ぶ）
 * レースは本番と同じ playTurn で走らせる（調教のコツ・わざ・やる気・エサの反応もふくむ）。
 * 使い方: tsx scripts/duck-skill.ts
 */
import { trainAdvice } from '../src/core/duckpreptip.ts';
import {
  bestSection,
  classIndex,
  hasTrait,
  newCareer,
  nextField,
  raceOptions,
  OPPONENT_LEVEL,
  SECTIONS,
  TACTICS,
  type Ability,
  type Career,
  type BaseFood,
  type Food,
  type RaceOption,
  type Section,
  type Tactic,
  type Training,
} from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';

// 相手の強さを試すとき: LEVELS=0.8,0.9,1,1.1 tsx scripts/duck-skill.ts
if (process.env.LEVELS) {
  const [m, y, j, g, k] = process.env.LEVELS.split(',').map(Number);
  Object.assign(OPPONENT_LEVEL, { maiden: m, yosen: y, junkessho: j, g2: g, kessho: k });
}
const N = Number(process.env.N ?? 1000);
const dates = ['2026-11-12', '2026-11-13', '2026-11-14', '2026-11-15', '2026-11-16', '2026-11-17'];
type Strategy = 'random' | 'train' | 'oracle';
const FOODS: BaseFood[] = ['pan', 'sakana', 'aona'];
const FOOD_SECTION: Record<BaseFood, Section> = { pan: 'fly', sakana: 'swim', aona: 'run' };

/** 読みきった人の作戦。出走表のほかの先行の数と、性格から選ぶ（src/core/duckmemo.ts の tacticAdvice の版2までの考え方。この道具は 11/12〜11/17 の卵で測る。版3からの6つの作戦と、版11の最後が陸の目安（D375）は入っていない）。 */
function bestTactic(a: Ability, otherSenko: number): Tactic {
  if (otherSenko >= 2) return 'sashi';
  if (otherSenko === 0) return hasTrait(a, 'nonbiri') ? 'jizai' : 'senko';
  return hasTrait(a, 'oikomi') ? 'sashi' : 'senko';
}

/**
 * コースと天気の、そのカモへの合い方（本当の能力で計算）。覚えたわざが活きる場面（得意な天気の雨・風、得意な区間が最後・最初）も足す（D098）。
 */
function fit(c: Career, o: RaceOption): number {
  const a = c.ability;
  const w = c.waza ?? [];
  const best = bestSection(a);
  const segs = o.course.segments;
  let x = segs.reduce((s, g) => s + a[g.kind] * g.len, 0) / 100 + (o.weather === a.weather ? 1.5 : 0);
  if (w.includes('amekosha') && o.weather === 'ame' && a.weather === 'ame') x += 1;
  if (w.includes('kazeyomi') && o.weather === 'kaze' && a.weather === 'kaze') x += 1;
  if (w.includes('suashi') && segs[segs.length - 1]!.kind === best) x += 1;
  if (w.includes('dash') && segs[0]!.kind === best) x += 0.7;
  return x;
}

/** コースでいちばん長い区間（調教が上手な人はここを調教する）。 */
function longest(o: RaceOption): Section {
  return o.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
}

let seed = 7;
/** 決まった種から毎回同じ並びを出す乱数（0 以上 1 未満）。 */
const rand = () => ((seed = (seed * 1_103_515_245 + 12_345) >>> 0) >>> 8) / 16_777_216;

/** 1羽を、st の選び方（でたらめ・調教だけ上手・読みきった人）で引退まで育てる。 */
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
      opt = st === 'oracle' ? opts.reduce((x, o) => (fit(c, o) > fit(c, x) ? o : x)) : opts[Math.floor(rand() * opts.length)]!;
      // いちばん長い区間を調教する（当日の効果は区間の長さに比例して効く）。読みきった人は、画面の「おすすめ」と同じ選び方（D362）
      const last = c.races.length ? c.races[c.races.length - 1]!.training : null;
      t = st === 'oracle' ? trainAdvice(opt, last, c.motivation).pick : longest(opt);
      const best = SECTIONS.reduce<Section>((x, s) => (c.ability[s] > c.ability[x] ? s : x), 'run');
      const fav = st === 'oracle' && c.ability.fav ? c.ability.fav : FOODS.find((x) => FOOD_SECTION[x] === best)!;
      const last2 = foods.slice(-2);
      f = last2.length === 2 && last2.every((x) => x === fav) ? FOODS.find((x) => x !== fav)! : fav;
    }
    foods.push(f);
    const others = nextField(c, key, t, opt).field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
    const tac: Tactic = st === 'oracle' ? bestTactic(c.ability, others) : TACTICS[Math.floor(rand() * 3)]!;
    c = playTurn(c, key, { option: opts.indexOf(opt), training: t, food: f, ...(c.stage !== 'maiden' ? { tactic: tac } : {}) }).career;
  }
  return c;
}

/** 1つの選び方で育てた結果（未勝利脱出・G1・優勝などの割合）を1行書き出す。 */
const row = (label: string, st: Strategy) => {
  let mishori = 0;
  let final = 0;
  let win = 0;
  let maidenRuns = 0;
  let escaped = 0;
  const tops = [0, 0, 0, 0];
  let gradedWin = 0;
  for (const date of dates) {
    for (let i = 0; i < N; i++) {
      const c = play(date, `p${i}`, st);
      if (c.endReason === 'mishori') mishori++;
      else {
        escaped++;
        maidenRuns += c.races.filter((r) => r.stage === 'maiden').length;
      }
      if (c.races.some((r) => r.stage === 'kessho')) final++;
      tops[Math.max(c.peak ?? 0, ...c.races.map((r) => classIndex(r.stage)))]!++;
      if (c.races.some((r) => (r.stage === 'junkessho' || r.stage === 'g2') && r.place === 1)) gradedWin++;
      if (c.races.some((r) => r.stage === 'kessho' && r.place === 1)) win++;
    }
  }
  const all = N * dates.length;
  const pc = (x: number) => `${((x / all) * 100).toFixed(1)}%`.padStart(6);
  process.stdout.write(
    `${label.padEnd(10, '　')} 未勝利脱出 ${pc(all - mishori)}（平均 ${(maidenRuns / Math.max(1, escaped)).toFixed(1)}戦目）  G1 ${pc(final)}  優勝 ${pc(win)}  重賞勝ち ${pc(gradedWin)}  いちばん上 未${pc(tops[0]!)} L${pc(tops[1]!)} 重賞${pc(tops[2]!)} G1${pc(tops[3]!)}\n`,
  );
};
row('でたらめ', 'random');
row('調教だけ上手', 'train');
row('読みきった人', 'oracle');
