/**
 * 「競走ガモに生まれたら」（D430）の、一生の話: 題名（〇〇した一生）・子どものころ・その後と、約〇羽に1羽の珍しさ。
 * 珍しさは作りものではなく、同じ計算でたくさんの一生を走らせて数えた割合（scripts/life-count.ts）。
 */
import { FIELD_SIZE, raceSize } from './duckfield.ts';
import { raceTitle, rulesOf, SECTIONS, type Career, type RaceRecord } from './duckrace.ts';
import { DERBY_CUP } from './duckyoung.ts';
import type { Life } from './life.ts';

/** 話を決めるのに使う事実。 */
interface Facts {
  /** いちばんうしろだった回数。 */
  lasts: number;
  races: readonly RaceRecord[];
  places: readonly number[];
  wins: number;
  /** その出来事が起きた回数。 */
  times: (kind: string) => number;
  /** G1（最後の1戦をのぞく）の着順。 */
  g1: readonly number[];
}

// 話になる回数（これ以上・これ以下なら、その話）
/** よくころぶ・よくまようなど。 */
const OFTEN = 3;
const SLEEPY_MIN = 5;
const STREAK_MIN = 5;
const SILVER_MIN = 5;
const TAIL_MIN = 4;
const DEBUT_WINS = 3;
/** はじめて勝つまでの戦数。 */
const LATE_WIN = 6;
const LONG_RACES = 20;
const SHORT_RACES = 4;
/** 1着から8着まで。 */
const EVERY_PLACE = Array.from({ length: FIELD_SIZE.kessho }, (_, i) => i + 1);
/** 10進のけた（割合を上から2けたに丸める）。 */
const DECIMAL = 10;

/** その着順の回数。 */
const timesOf = (places: readonly number[], place: number): number => places.filter((x) => x === place).length;

/** いちばん長い連勝。 */
function streakOf(places: readonly number[]): number {
  let [best, now] = [0, 0];
  for (const place of places) {
    now = place === 1 ? now + 1 : 0;
    best = Math.max(best, now);
  }
  return best;
}

/** 3回つづいた、2着から下の同じ着順（なければ 0）。 */
const tripledOf = (places: readonly number[]): number => places.find((x, k) => x > 1 && places[k + 1] === x && places[k + 2] === x) ?? 0;

/** はじめて勝った戦（1 から。勝っていなければ 0）。 */
const firstWinOf = (places: readonly number[]): number => places.indexOf(1) + 1;

/** そのレースの頭数（いちばんうしろの着順）。 */
function fieldOf(career: Career, { stage, cup }: RaceRecord): number {
  return raceSize(rulesOf(career), { grade: stage === 'retired' ? 'kessho' : stage, cup });
}

/** いちばんうしろだった回数。 */
const lastsOf = (career: Career): number => career.races.filter((x) => x.place === fieldOf(career, x)).length;

/** その格のレースを勝ったか。 */
const wonGrade = (races: readonly RaceRecord[], stage: RaceRecord['stage']): boolean => races.some((x) => x.stage === stage && x.place === 1);

/** 一生から、話を決めるのに使う事実をまとめる。 */
function factsOf(life: Life): Facts {
  const { races } = life.career;
  const places = races.map((x) => x.place);
  const happened = life.happenings.flat();
  return {
    races,
    lasts: lastsOf(life.career),
    places,
    wins: timesOf(places, 1),
    times: (kind) => happened.filter((x) => x === kind).length,
    g1: races.filter((x) => x.stage === 'kessho' && x.cup === undefined).map((x) => x.place),
  };
}

/** 1つの話。 */
interface Plot {
  id: string;
  when: (f: Facts) => boolean;
  /** 題名の2行（1行は全角11字まで）。うしろに「一生」がつく。 */
  title: (f: Facts) => readonly [string, string];
  /** その後の話の2行（あわせて全角19字まで）。 */
  after: readonly [string, string];
}

/** 話の表。上から順に見て、はじめに当てはまったものになる（珍しいもの・おかしいものを先に）。 */
const PLOTS = [
  {
    id: 'sg',
    when: (f) => f.races.some((x) => x.cup !== undefined && x.place === 1),
    title: () => ['池のてっぺんに', '立った'],
    after: ['銅像が立った。', 'よくハトがとまっている。'],
  },
  {
    id: 'g1pan',
    when: (f) => f.g1.includes(1) && f.times('pan') >= 2,
    title: () => ['パンを気にしながら', 'G1 を勝った'],
    after: ['優勝賞品は、', '食パン1年分だった。'],
  },
  {
    id: 'g1zzz',
    when: (f) => f.g1.includes(1) && f.times('zzz') >= 2,
    title: () => ['寝ぼけたまま', 'G1 を勝った'],
    after: ['「よく寝ること」の', '本が、よく売れた。'],
  },
  {
    id: 'g1twice',
    when: (f) => timesOf(f.g1, 1) >= 2,
    title: (f) => [`G1 を ${String(timesOf(f.g1, 1))}回`, '勝った'],
    after: ['トロフィーで、', '水あびをしている。'],
  },
  {
    id: 'streak',
    when: (f) => streakOf(f.places) >= STREAK_MIN,
    title: (f) => [`${String(streakOf(f.places))}回つづけて`, '勝った'],
    after: ['毎朝の散歩も、', '一日も休まない。'],
  },
  { id: 'never', when: (f) => f.wins === 0, title: () => ['一度も', '勝てなかった'], after: ['公園の池で、', 'いちばん人気になった。'] },
  {
    id: 'trip',
    when: (f) => f.times('trip') >= OFTEN,
    title: (f) => [`${String(f.times('trip'))}回ころんで`, `${String(f.times('trip'))}回起きた`],
    after: ['受け身の教室を', 'ひらいた。'],
  },
  {
    id: 'complete',
    when: (f) => EVERY_PLACE.every((x) => f.places.includes(x)),
    title: () => ['1着から8着まで', 'ぜんぶ取った'],
    after: ['「どの着順も、', '景色がちがう」と語る。'],
  },
  {
    id: 'maigo',
    when: (f) => f.times('maigo') >= OFTEN,
    title: (f) => [`${String(f.times('maigo'))}回`, '道をまちがえた'],
    after: ['散歩に出たまま、', 'となり町に住んでいる。'],
  },
  {
    id: 'pan',
    when: (f) => f.times('pan') >= OFTEN,
    title: (f) => [`${String(f.times('pan'))}回`, 'パンに見とれた'],
    after: ['パン屋の前の池に', '引っこした。'],
  },
  {
    id: 'zzz',
    when: (f) => f.times('zzz') >= SLEEPY_MIN,
    title: (f) => [`${String(f.times('zzz'))}回`, 'スタートで寝ていた'],
    after: ['やっと、', 'ゆっくり寝ている。'],
  },
  { id: 'g1', when: (f) => f.g1.includes(1), title: () => ['G1 を', '勝った'], after: ['となりのカモに、', '毎日その話をしている。'] },
  {
    id: 'near',
    when: (f) => timesOf(f.g1, 2) >= 2,
    title: (f) => [`G1 の2着を ${String(timesOf(f.g1, 2))}回`, 'くり返した'],
    after: ['銀色のものを見ると、', 'そっと目をそらす。'],
  },
  { id: 'farewell', when: (f) => f.places.at(-1) === 1, title: () => ['最後の1戦を', '勝ってしめた'], after: ['いまも池で、', '「あの日」とだけ言う。'] },
  {
    id: 'debut3',
    when: (f) => f.places.slice(0, DEBUT_WINS).every((x) => x === 1),
    title: () => ['デビューから', '3連勝した'],
    after: ['子ガモに', '「先生」と呼ばれている。'],
  },
  {
    id: 'gust',
    when: (f) => f.times('gust') >= 2,
    title: (f) => [`${String(f.times('gust'))}回`, '突風にあった'],
    after: ['風の強い日は、', '家から出ない。'],
  },
  {
    id: 'silver',
    when: (f) => timesOf(f.places, 2) >= SILVER_MIN,
    title: (f) => [`2着を ${String(timesOf(f.places, 2))}回`, '取った'],
    after: ['行列では、', 'かならず2番目に並ぶ。'],
  },
  {
    id: 'triple',
    when: (f) => tripledOf(f.places) > 0,
    title: (f) => ['3回つづけて', `${String(tripledOf(f.places))}着だった`],
    after: ['同じ数がならぶと、', '落ち着くらしい。'],
  },
  {
    id: 'late',
    when: (f) => firstWinOf(f.places) >= LATE_WIN,
    title: (f) => [`${String(firstWinOf(f.places))}戦目で`, 'はじめて勝った'],
    after: ['その日のコースを、', '毎朝あるいている。'],
  },
  {
    id: 'tail',
    when: (f) => f.lasts >= TAIL_MIN,
    title: (f) => [`しんがりを ${String(f.lasts)}回`, 'つとめた'],
    after: ['みんなの後ろ姿に、', 'くわしい。'],
  },
  { id: 'long', when: (f) => f.places.length >= LONG_RACES, title: () => ['20回走っても', 'まだ走る気だった'], after: ['池を、いまも', '1日20周している。'] },
  {
    id: 'short',
    when: (f) => f.places.length <= SHORT_RACES,
    title: (f) => [`${String(f.places.length)}戦だけ走って`, '池に帰った'],
    after: ['「長さだけが、', '池じゃない」が口ぐせ。'],
  },
  { id: 'once', when: (f) => f.wins === 1, title: () => ['一度だけ', 'いちばんだった'], after: ['その日の写真を、', '羽の下にしまっている。'] },
  {
    id: 'g1ran',
    when: (f) => f.g1.length > 0,
    title: (f) => [`G1 で ${String(Math.min(...f.g1))}着に`, 'なった'],
    after: ['テレビに映った3秒を、', '何度も見ている。'],
  },
  { id: 'g2', when: (f) => wonGrade(f.races, 'g2'), title: () => ['G2 を', '勝った'], after: ['池の長老に、', '少しだけほめられた。'] },
  { id: 'g3', when: (f) => wonGrade(f.races, 'junkessho'), title: () => ['G3 を', '勝った'], after: ['池のまわりで、', 'サインを2回した。'] },
  { id: 'plain', when: () => true, title: (f) => [`${String(f.wins)}つ勝って`, '池に帰った'], after: ['田んぼの虫とりで、', 'たよりにされている。'] },
] as const satisfies readonly Plot[];
type PlotId = (typeof PLOTS)[number]['id'];
export const PLOT_IDS: readonly PlotId[] = PLOTS.map((x) => x.id);

/** 話ごとの数（scripts/life-count.ts で数えた。話の決まりか、一生の走らせ方を変えたら数え直す）。 */
export const PLOT_COUNTS: Record<PlotId, number> = {
  g1ran: 20_462,
  never: 13_032,
  zzz: 12_733,
  complete: 10_773,
  pan: 10_655,
  maigo: 10_372,
  plain: 10_238,
  g1: 9101,
  once: 8521,
  late: 8152,
  triple: 7337,
  silver: 6107,
  gust: 4485,
  short: 4122,
  g3: 4089,
  trip: 2616,
  g2: 2281,
  tail: 2069,
  long: 1888,
  g1pan: 1557,
  farewell: 1396,
  debut3: 1211,
  near: 1093,
  sg: 1027,
  g1zzz: 1002,
  streak: 532,
  g1twice: 348,
};
/** 数えた羽の数。 */
export const PLOT_TOTAL = 157_199;

/** その一生の話を選ぶ（どれにも当てはまらなければ、最後のふつうの話）。 */
export function plotOf(life: Life): Plot & { id: PlotId } {
  const facts = factsOf(life);
  return PLOTS.find((x) => x.when(facts)) ?? PLOTS.at(-1)!;
}

/** いちばん得意な区間から決める、子どものころの話。 */
const CHILDHOOD = {
  run: [
    ['池より、土手のほうが', '好きな子だった。'],
    ['ひなの列を、いつも', '3羽ぶん追いこした。'],
  ],
  swim: [
    ['もぐったまま、', '昼ごはんを忘れた。'],
    ['池を出るのは、', '雨の日だけだった。'],
  ],
  fly: [
    ['はじめて飛んだ日、', 'となり町で見つかった。'],
    ['高いところから', 'おりるのだけ、苦手だった。'],
  ],
} as const;

/** 割合から「約〇羽に1羽」の〇（上から2けたに丸める）。 */
function oneInOf(share: number): number {
  const birds = 1 / share;
  const unit = DECIMAL ** Math.max(0, Math.floor(Math.log10(birds)) - 1);
  return Math.max(2, Math.round(birds / unit) * unit);
}

/** 画面とカードに出す、一生の話。 */
export interface Story {
  id: PlotId;
  title: readonly [string, string];
  after: readonly [string, string];
  child: readonly [string, string];
  /** 約〇羽に1羽の一生か。 */
  oneIn: number;
  wins: number;
}

/** 一生の話をまとめる。 */
export function storyOf(life: Life): Story {
  const facts = factsOf(life);
  const plot = plotOf(life);
  const born = life.steps[0]!.before.ability;
  const best = SECTIONS.toSorted((a, b) => born[b] - born[a])[0]!;
  const lines = CHILDHOOD[best];
  return {
    id: plot.id,
    title: plot.title(facts),
    after: plot.after,
    child: lines[life.career.look % lines.length]!,
    oneIn: oneInOf(PLOT_COUNTS[plot.id] / PLOT_TOTAL),
    wins: facts.wins,
  };
}

/** 「だんごは、寝ぼけたままG1 を勝った一生」。 */
export const sentenceOf = (name: string, story: Pick<Story, 'title'>): string => `${name}は、${story.title.join('')}一生`;

/** レースの名前（なければクラスの名前）。 */
export function lifeRaceName(race: RaceRecord): string {
  if (race.cup !== undefined) return race.cup === DERBY_CUP ? 'KAMO DERBY' : 'KAMO CUP';
  return raceTitle(race.stage, race.title) ?? '未勝利戦';
}
