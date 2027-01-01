/**
 * 肩書きの後半（版22の卵から。D402）。そのカモに本当に起きたこと（強敵を倒した・雨の日に何度も勝った・KAMO DERBY を勝った、など）から決める。
 * 出来事は段に分け、いちばん上の段に当てはまるものから選ぶ（KAMO CUP・KAMO DERBY → G1 → 目立つ出来事 → そのほか）。
 * 版21までの卵の後半は ducktitle.ts の TITLE_NOUNS（前に出した引退カードの肩書きは変えない）。
 */
import { classIndex, type Career, type RaceRecord, type Section, courseById } from './duckrace.ts';
import { rulesOf } from './duckrules.ts';
import { bestStreak, cameFromBehind, isSolo, ledAll, wonAbove, wonByBill, wonByFar, wonG1 } from './ducktitlestats.ts';
import { DERBY_CUP } from './duckyoung.ts';

/** 出来事から決まる言葉。 */
interface Noun22 {
  story: string;
  ja: string;
  en: string;
}

/** 出来事ごとの言葉（[日本語, 英語]。日本語は10字まで: 前半とあわせてカードに収まる長さ）。 */
const WORDS = {
  // いちばん上: 最後の1戦を勝った
  derby: [
    ['ダービーガモ', 'Derby Duck'],
    ['若き王者', 'Young Champion'],
    ['世代の頂点', 'Best of Its Class'],
    ['ダービーの主役', 'Star of the Derby'],
  ],
  cup: [
    ['頂点のカモ', 'Champion'],
    ['伝説のカモ', 'Legend'],
    ['カモの王者', 'King of Ducks'],
    ['カップの覇者', 'Cup Conqueror'],
  ],
  // G1 を勝った
  g1Unbeaten: [
    ['無敗の王者', 'Unbeaten Champion'],
    ['負け知らず', 'Never Beaten'],
  ],
  g1Many: [
    ['G1 マスター', 'G1 Master'],
    ['G1 の帝王', 'G1 Emperor'],
  ],
  g1Double: [
    ['二冠のカモ', 'Double Crown Duck'],
    ['二度の頂点', 'Twice on Top'],
  ],
  g1Honmei: [
    ['強敵を倒したカモ', 'Champ Slayer'],
    ['強敵キラー', 'Champ Killer'],
  ],
  g1Up: [
    ['飛び級の王者', 'Grade-skipping Champ'],
    ['いきなりの G1', 'Overnight G1 Star'],
  ],
  g1: [
    ['G1 ウィナー', 'G1 Winner'],
    ['G1 の星', 'G1 Star'],
    ['大舞台の主役', 'Big-stage Star'],
  ],
  // 目立つ出来事
  honmei: [
    ['強敵に先着したカモ', 'Champ Beater'],
    ['大物食い', 'Giant Killer'],
  ],
  upset: [
    ['下克上の主', 'Giant Slayer'],
    ['格上ハンター', 'Upset Hunter'],
    ['背のびの勝者', 'Reach-high Winner'],
  ],
  g1Second: [
    ['G1 の銀メダル', 'G1 Silver'],
    ['頂点まであと一歩', 'Nearly at the Top'],
  ],
  g1Third: [
    ['G1 の銅メダル', 'G1 Bronze'],
    ['表彰台のカモ', 'Podium Duck'],
  ],
  g1Run: [
    ['大舞台の挑戦者', 'Big-stage Challenger'],
    ['G1 を知るカモ', 'G1 Veteran'],
    ['夢の舞台のカモ', 'Dream-stage Duck'],
  ],
  gradedMany: [
    ['重賞マスター', 'Graded Master'],
    ['重賞荒らし', 'Graded Raider'],
  ],
  graded: [
    ['重賞ウィナー', 'Graded Winner'],
    ['タイトルホルダー', 'Title Holder'],
    ['重賞を知るカモ', 'Graded Veteran'],
  ],
  streak: [
    ['連勝街道の主', 'Streak Master'],
    ['止まらないカモ', 'Unstoppable Duck'],
    ['勢いのカモ', 'Duck on a Roll'],
  ],
  unbeaten: [
    ['無敗の新星', 'Unbeaten Rookie'],
    ['負け知らずの引退', 'Retired Unbeaten'],
  ],
  debut: [
    ['期待の星', 'Rising Star'],
    ['デビューの星', 'Debut Star'],
    ['好発進のカモ', 'Fast Starter'],
  ],
  comeback: [
    ['逆転のカモ', 'Comeback Kid'],
    ['不死鳥', 'Phoenix'],
    ['立ち直りの名人', 'Bounce-back Master'],
  ],
  // 走り方・天気・コース・練習
  rain: [
    ['雨の日の主役', 'Rainy-day Star'],
    ['水たまりの王者', 'Puddle King'],
  ],
  wind: [
    ['風の日の主役', 'Windy-day Star'],
    ['追い風のカモ', 'Tailwind Duck'],
  ],
  sun: [
    ['晴れの日の主役', 'Sunny-day Star'],
    ['日なたのカモ', 'Sunshine Duck'],
  ],
  mud: [
    ['どろんこの主役', 'Mud Star'],
    ['ぬかるみの勝者', 'Winner in the Mire'],
  ],
  lead: [
    ['逃げ切りの名手', 'Wire-to-wire Ace'],
    ['先頭の景色のカモ', 'Front-view Duck'],
  ],
  closer: [
    ['追い込みの名手', 'Late-charge Ace'],
    ['ゴール前の主役', 'Homestretch Star'],
  ],
  soloRun: [
    ['原っぱの主', 'Lord of the Field'],
    ['かけっこの達人', 'Sprint Expert'],
  ],
  soloSwim: [
    ['大池の主', 'Lord of the Pond'],
    ['泳ぎの達人', 'Swim Expert'],
  ],
  soloFly: [
    ['大空の主', 'Lord of the Sky'],
    ['飛ぶ達人', 'Flight Expert'],
  ],
  photo: [
    ['くちばし差の勝者', 'Winner by a Bill'],
    ['紙一重のカモ', 'Hair-breadth Duck'],
  ],
  far: [
    ['圧勝のカモ', 'Runaway Winner'],
    ['後ろを見ないカモ', 'Never-look-back Duck'],
  ],
  practice: [
    ['練習の虫', 'Training Bug'],
    ['会心のカモ', 'Breakthrough Duck'],
  ],
  waza: [
    ['わざのデパート', 'Trick Collector'],
    ['わざ師', 'Trickster'],
  ],
  rivals: [
    ['ライバル泣かせ', 'Rival Tormentor'],
    ['ライバルキラー', 'Rival Beater'],
  ],
  fullCard: [
    ['走りきったカモ', 'Ran-it-all Duck'],
    ['20戦の勇者', '20-race Hero'],
  ],
  ironman: [
    ['鉄のカモ', 'Iron Duck'],
    ['生涯現役', 'Lifelong Racer'],
    ['まだ走れるカモ', 'Still-got-it Duck'],
  ],
  lateFirst: [
    ['苦労カモ', 'Hard-luck Hero'],
    ['やっと咲いた花', 'Late Blossom'],
    ['土壇場のカモ', 'Last-minute Duck'],
  ],
  // ほかに目立つことがないとき
  oneWin: [
    ['1勝カモ', 'One-win Wonder'],
    ['一度きりの勝者', 'Once a Winner'],
    ['ここいちばんのカモ', 'Clutch Duck'],
  ],
  listed: [
    ['L の住人', 'Listed Regular'],
    ['叩き上げ', 'Self-made Duck'],
    ['L のがんばり屋', 'Listed Hard-worker'],
  ],
  gradedRun: [
    ['重賞に届いたカモ', 'Graded Arrival'],
    ['重賞の挑戦者', 'Graded Challenger'],
    ['あと一歩のカモ', 'So-close Duck'],
  ],
  silver: [
    ['シルバーコレクター', 'Silver Collector'],
    ['万年2着', 'Eternal Runner-up'],
  ],
  bronze: [
    ['ブロンズ職人', 'Bronze Specialist'],
    ['3着の名人', 'Third-place Expert'],
  ],
  early: [
    ['早すぎた引退', 'Early Retiree'],
    ['のんびり隠居', 'Easygoing Retiree'],
  ],
  nearWin: [
    ['夢の途中', 'Dream in Progress'],
    ['あきらめないカモ', 'Never-give-up Duck'],
    ['次は勝てたカモ', 'Next-time Winner'],
  ],
  noWin: [
    ['名もなきカモ', 'Nameless Duck'],
    ['未完の大器', 'Unfinished Talent'],
    ['のびしろのかたまり', 'Bundle of Potential'],
    ['マイペースなカモ', 'Own-pace Duck'],
  ],
  free: [
    ['気ままなカモ', 'Free Spirit'],
    ['池の人気者', 'Pond Favorite'],
  ],
} as const satisfies Record<string, readonly (readonly [string, string])[]>;

type Story22 = keyof typeof WORDS;

/** 版22の後半の言葉の、ぜんぶ。 */
export const NOUNS_22: readonly Noun22[] = Object.entries(WORDS).flatMap(([story, words]) => words.map(([ja, en]) => ({ story, ja, en })));

/** 出来事とみなす数（同じ天気や作戦で勝った数・晴れは多いので3・連勝・G1や重賞の数・会心や併せ鴨・わざ・人のカモに先着・長く走った・2着や3着）。 */
const NEED = {
  sameWins: 2,
  sunWins: 3,
  streak: 3,
  debut: 2,
  g1Double: 2,
  gradedMany: 3,
  practice: 3,
  waza: 4,
  rivals: 8,
  full: 20,
  ironman: 14,
  lateFirst: 6,
  early: 3,
  collector: 3,
} as const;
/** 大きく負けたとみなす着順（この着以下）と、おしかった着順（この着まで）。 */
const PLACES = { bad: 6, near: 3 } as const;

/** 出来事が起きたかを順に並べたもの（[出来事, 起きたか]）。 */
type Checks = readonly (readonly [Story22, boolean])[];

/** 起きたものだけ。 */
const happened = (checks: Checks): Story22[] => checks.filter(([, ok]) => ok).map(([story]) => story);

/** G1 を勝ったカモの出来事（特別なことがなければ、ふつうの G1 の言葉）。 */
function g1Stories(rules: number, races: readonly RaceRecord[], g1: readonly RaceRecord[]): Story22[] {
  const special = happened([
    ['g1Unbeaten', races.every((r) => r.place === 1)],
    ['g1Many', g1.length > NEED.g1Double],
    ['g1Double', g1.length === NEED.g1Double],
    ['g1Honmei', g1.some((r) => (r.honmei ?? 0) > 0)],
    ['g1Up', g1.some((r) => wonAbove(rules, r))],
  ]);
  return special.length > 0 ? special : ['g1'];
}

/** 目立つ出来事（強敵に先着・格上を勝った・重賞・連勝・逆転など）。 */
function highlights(rules: number, races: readonly RaceRecord[]): Story22[] {
  const wins = races.filter((r) => r.place === 1);
  const graded = wins.filter((r) => r.stage === 'junkessho' || r.stage === 'g2').length;
  const g1Best = Math.min(...races.filter((r) => r.stage === 'kessho').map((r) => r.place), Infinity);
  const firstLoss = races.findIndex((r) => r.place !== 1);
  const unbeaten = firstLoss === -1 && races.length >= NEED.debut;
  return happened([
    ['honmei', races.some((r) => (r.honmei ?? 0) > 0)],
    ['upset', wins.some((r) => wonAbove(rules, r))],
    ['g1Second', g1Best === 2],
    ['g1Third', g1Best === PLACES.near],
    ['g1Run', g1Best > PLACES.near && g1Best < Infinity],
    ['gradedMany', graded >= NEED.gradedMany],
    ['graded', graded > 0 && graded < NEED.gradedMany],
    ['streak', bestStreak(races) >= NEED.streak],
    ['unbeaten', unbeaten],
    ['debut', firstLoss >= NEED.debut],
    ['comeback', races.some((r, k) => r.place >= PLACES.bad && races[k + 1]?.place === 1)],
  ]);
}

/** 走り方・天気・コース・練習の出来事。 */
function styleStories(c: Career): Story22[] {
  const wins = c.races.filter((r) => r.place === 1);
  const won = (f: (r: RaceRecord) => boolean): number => wins.filter((r) => f(r)).length;
  /** その区間だけのコースを勝ったか。 */
  const solo = (s: Section): boolean => wins.some((r) => isSolo(r) && courseById(r.course ?? '')?.segments[0]?.kind === s);
  const n = c.races.length;
  return happened([
    ['rain', won((r) => r.weather === 'ame') >= NEED.sameWins],
    ['wind', won((r) => r.weather === 'kaze') >= NEED.sameWins],
    ['sun', won((r) => r.weather === 'hare') >= NEED.sunWins],
    ['mud', won((r) => r.going === 'omo') > 0],
    ['lead', won(ledAll) >= NEED.sameWins],
    ['closer', won(cameFromBehind) >= NEED.sameWins],
    ['soloRun', solo('run')],
    ['soloSwim', solo('swim')],
    ['soloFly', solo('fly')],
    ['photo', wins.some((r) => wonByBill(r))],
    ['far', wins.some((r) => wonByFar(r))],
    ['practice', c.races.filter((r) => r.boost === true || r.bake === true || r.practice !== undefined || r.lucky !== undefined).length >= NEED.practice],
    ['waza', (c.waza ?? []).length >= NEED.waza],
    ['rivals', c.races.reduce((sum, r) => sum + (r.beat ?? 0), 0) >= NEED.rivals],
    ['fullCard', n >= NEED.full],
    ['ironman', n >= NEED.ironman && n < NEED.full],
    ['lateFirst', c.races.findIndex((r) => r.place === 1) >= NEED.lateFirst - 1],
  ]);
}

/** ほかに目立つことがないときの、一生のまとめ。 */
function plainStory(c: Career): Story22 {
  const places = c.races.map((r) => r.place);
  const count = (p: number): number => places.filter((x) => x === p).length;
  const wins = count(1);
  if (places.length <= NEED.early && c.endReason !== 'mishori') return 'early';
  if (wins === 0) {
    if (count(2) >= NEED.collector) return 'silver';
    if (count(PLACES.near) >= NEED.collector) return 'bronze';
    return places.some((p) => p <= PLACES.near) ? 'nearWin' : 'noWin';
  }
  if (wins === 1) return 'oneWin';
  const top = Math.max(...c.races.map((r) => classIndex(r.stage)));
  if (top === 1) return 'listed';
  return top === 2 ? 'gradedRun' : 'free';
}

/** そのカモに当てはまる出来事（この中から1つ選ぶ。かならず1つはある）。 */
export function storiesOf(c: Career): Story22[] {
  const g1 = c.races.filter((r) => wonG1(r));
  if (g1.some((r) => r.cup === DERBY_CUP)) return ['derby'];
  if (g1.some((r) => r.cup !== undefined)) return ['cup'];
  if (g1.length > 0) return g1Stories(rulesOf(c), c.races, g1);
  const notable = [...highlights(rulesOf(c), c.races), ...styleStories(c)];
  return notable.length > 0 ? notable : [plainStory(c)];
}

/** 得意な天気に聞こえる出来事。 */
const TELLING: ReadonlySet<Story22> = new Set<Story22>(['rain', 'mud', 'wind', 'sun']);

/** 得意な天気に聞こえる出来事を外したもの（D460。「得意な天気は晴れなのに、肩書きは風の日の主役」。合うときだけ残すと、読み当ての前に答えを見せる）。 */
export function fittedStories(c: Career): Story22[] {
  const fitted = storiesOf(c).filter((story) => !TELLING.has(story));
  return fitted.length > 0 ? fitted : [plainStory(c)];
}

/** そのカモの後半の候補（出来事を1つ選んでから、その言葉。seed はそのカモの種）。 */
export function nounOf22(stories: readonly Story22[], seed: number): Noun22 {
  const story = stories[seed % stories.length]!;
  const words = NOUNS_22.filter((n) => n.story === story);
  return words[Math.floor(seed / stories.length) % words.length]!;
}
