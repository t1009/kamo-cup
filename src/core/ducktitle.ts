/**
 * カモの肩書き（D211）。「どんなカモか（前半）」と「どんな一生だったか（後半）」の組み合わせで、1000通りより多い。
 * 持ち主の「そのカモだけの肩書きこそ、かなりパターンがあったほうがいい」「1000種類くらいあってもいい」。
 * 前半は、かぶりもの・わざ・成長の型・気質・くせから、カモごとに1つ（種で決める）。読み当ての答え（性格・得意な天気・得意な区間）は使わない（シェアに答えが載らないように）。
 * 後半は、戦績から一生の型を決め、型ごとの言いかえの中から1つ（版22の卵からは、起きた出来事から決める。ducktitle22.ts。D402）。同じカモはいつも同じ肩書き（画面・カード・シェアで同じ）。
 */
import type { Quirk } from './duckquirk.ts';
import { careerV2, classIndex, growthOf, hashSeed, lookParts, rulesOf, statOf, STATS, type Career, type Kuse, type Stat, type Waza } from './duckrace.ts';
import { YOUNG_RULES } from './duckrules.ts';
import { fittedStories, nounOf22, storiesOf } from './ducktitle22.ts';

/** 肩書きの前半（どんなカモか）。 */
export interface TitlePrefix {
  ja: string;
  en: string;
}

/** 一生の型（後半を選ぶもと）。 */
export type TitleStory =
  | 'champion'
  | 'upset'
  | 'unbeaten'
  | 'streak'
  | 'comeback'
  | 'g1run'
  | 'graded'
  | 'lastMinute'
  | 'ironman'
  | 'early'
  | 'silver'
  | 'bronze'
  | 'maiden'
  | 'potential'
  | 'oneWin'
  | 'listed'
  | 'gradedRegular'
  | 'gradedTry'
  | 'free';

/** 肩書きの後半（どんな一生だったか）。 */
export interface TitleNoun {
  story: TitleStory;
  ja: string;
  en: string;
}

/** わざ（カードにも名前が出るもの）。 */
const WAZA_PREFIX: Record<Waza, TitlePrefix> = {
  amekosha: { ja: '雨巧者の', en: 'Rain-master' },
  kazeyomi: { ja: '風よみの', en: 'Wind-reading' },
  suashi: { ja: 'ラストスパートの', en: 'Late-kicking' },
  dash: { ja: 'スタートダッシュの', en: 'Fast-starting' },
  serikachi: { ja: '競り勝ちの', en: 'Duel-winning' },
  idaten: { ja: '走り名人の', en: 'Swift-footed' },
  mizukaki: { ja: '水かき名人の', en: 'Strong-paddling' },
  tsubasa: { ja: '翼名人の', en: 'Strong-winged' },
  oobutai: { ja: '大舞台に強い', en: 'Big-stage' },
  okiagari: { ja: 'おきあがりの', en: 'Bounce-back' },
  // 版11で足したわざ（D372）
  hidamari: { ja: 'お日さま好きの', en: 'Sun-loving' },
  dorokko: { ja: 'どろんこ好きの', en: 'Mud-loving' },
  kazeyoke: { ja: '風よけ上手の', en: 'Slipstreaming' },
  nakadarumi: { ja: '中だるみ知らずの', en: 'Steady' },
  uchimawari: { ja: '内まわりの', en: 'Inside-running' },
  norikae: { ja: '乗りかえ上手の', en: 'Quick-switching' },
  kuyashi: { ja: 'くやし伸びの', en: 'Chasing' },
  ushirokara: { ja: '後ろからの', en: 'Closing' },
  nigeashi: { ja: '逃げ足の', en: 'Front-running' },
  nigiyaka: { ja: 'にぎやか好きの', en: 'Crowd-loving' },
  tobitachi: { ja: '飛び立ち上手の', en: 'Quick-liftoff' },
  chakuchi: { ja: '着地上手の', en: 'Sure-landing' },
  nonbiri: { ja: 'のんびりペースの', en: 'Slow-pace' },
  highpace: { ja: 'ハイペース上等の', en: 'High-pace' },
  doshaburi: { ja: 'どしゃぶりに強い', en: 'Downpour' },
  kyakuryoku: { ja: '脚力自慢の', en: 'Strong-legged' },
  moguri: { ja: 'もぐり名人の', en: 'Diving' },
  kakku: { ja: '滑空名人の', en: 'Gliding' },
  meiso: { ja: 'めいそうする', en: 'Meditative' },
  hitoritabi: { ja: 'ひとり旅の', en: 'Lone-leading' },
  makuri: { ja: '追い上げ上手の', en: 'Surging' },
  makenki: { ja: '負けん気の', en: 'Feisty' },
  oomakuri: { ja: '大逆転の', en: 'Big-comeback' },
  kuchibashi: { ja: 'くちばし一閃の', en: 'Beak-flash' },
  sanbyoshi: { ja: '三拍子そろった', en: 'All-round' },
  arashi: { ja: '嵐を呼ぶ', en: 'Storm-born' },
  niji: { ja: '虹の羽の', en: 'Rainbow-winged' },
  gyakkyo: { ja: '逆境に強い', en: 'Underdog' },
  bankuruwase: { ja: '番狂わせの', en: 'Giant-killing' },
  kirifuda: { ja: '切り札の', en: 'Ace' },
  noroshi: { ja: '反撃の', en: 'Counterattacking' },
  kawasemi: { ja: 'カワセミ飛びの', en: 'Kingfisher' },
  muhai: { ja: '無敗の誇りの', en: 'Undefeated' },
  suiriku: { ja: '水陸両用の', en: 'Amphibious' },
  densetsu: { ja: '羽ばたく伝説の', en: 'Legendary-winged' },
  fushicho: { ja: '不死鳥の', en: 'Phoenix' },
  meikyo: { ja: '明鏡止水の', en: 'Serene' },
  inazuma: { ja: 'いなずまの', en: 'Lightning' },
  nagareboshi: { ja: 'ながれ星の', en: 'Shooting-star' },
  kinkuchi: { ja: '金のくちばしの', en: 'Golden-beaked' },
};
const GROWTH_PREFIX = { soujuku: { ja: '早咲きの', en: 'Early-blooming' }, bansei: { ja: '遅咲きの', en: 'Late-blooming' } } as const;
/** 気質の両端（-1 以下の側, +1 以上の側）。 */
const STAT_PREFIX: Record<Stat, [TitlePrefix, TitlePrefix]> = {
  weight: [
    { ja: '身軽な', en: 'Featherweight' },
    { ja: 'どっしりした', en: 'Heavyset' },
  ],
  temper: [
    { ja: 'おっとりした', en: 'Gentle' },
    { ja: '気の強い', en: 'Fiery' },
  ],
  wits: [
    { ja: '素直な', en: 'Honest' },
    { ja: 'かしこい', en: 'Clever' },
  ],
  grit: [
    { ja: 'せっかちな', en: 'Hasty' },
    { ja: 'がまん強い', en: 'Patient' },
  ],
};
const KUSE_PREFIX: Record<Kuse, TitlePrefix> = {
  deokure: { ja: '出遅れぐせの', en: 'Slow-starting' },
  batekuse: { ja: 'ばてぐせの', en: 'Tiring' },
  amegirai: { ja: '雨ぎらいの', en: 'Rain-hating' },
  kiokure: { ja: '気おくれする', en: 'Shy' },
  yosomi: { ja: 'よそ見ぐせの', en: 'Distracted' },
};
/** かぶりもの（見た目の百の位。0 はかぶりものなし＝すっぴん）。assets/kamo/parts.json の hats と同じ順。 */
const HAT_PREFIX: readonly TitlePrefix[] = [
  { ja: 'すっぴんの', en: 'Bare-headed' },
  { ja: 'はちまきの', en: 'Headband' },
  { ja: '野球帽の', en: 'Capped' },
  { ja: 'シルクハットの', en: 'Top-hatted' },
  { ja: '麦わら帽子の', en: 'Straw-hatted' },
  { ja: '王冠の', en: 'Crowned' },
  { ja: 'リボンの', en: 'Ribboned' },
  { ja: '毛糸の帽子の', en: 'Beanie' },
  { ja: '葉っぱをのせた', en: 'Leaf-topped' },
  { ja: 'サングラスの', en: 'Shades-wearing' },
];

/** 羽のもよう（版22の卵から。0 はもようなし）。assets/kamo/parts.json の patterns と同じ順。 */
const PATTERN_PREFIX: readonly (TitlePrefix | null)[] = [
  null,
  { ja: 'くびわの', en: 'Ring-necked' },
  { ja: '胸もようの', en: 'Bib-chested' },
  { ja: 'おなかもようの', en: 'Pale-bellied' },
  { ja: 'しましまの', en: 'Striped' },
  { ja: 'まだらの', en: 'Dappled' },
  { ja: '水玉の', en: 'Polka-dotted' },
  { ja: 'つばさ鏡の', en: 'Bright-winged' },
  { ja: '赤いしっぽの', en: 'Red-tailed' },
  { ja: '星じるしの', en: 'Star-marked' },
  { ja: 'ハートの', en: 'Heart-marked' },
];

/** 肩書きの前半の、ぜんぶ（数えるため・テストのため）。 */
export const TITLE_PREFIXES: readonly TitlePrefix[] = [
  ...Object.values(WAZA_PREFIX),
  ...Object.values(GROWTH_PREFIX),
  ...Object.values(STAT_PREFIX).flat(),
  ...Object.values(KUSE_PREFIX),
  ...HAT_PREFIX,
  ...PATTERN_PREFIX.filter((p) => p !== null),
];

/** 肩書きの後半（一生の型ごとの言いかえ）。 */
export const TITLE_NOUNS: readonly TitleNoun[] = [
  { story: 'champion', ja: '頂点のカモ', en: 'Champion' },
  { story: 'champion', ja: '伝説のカモ', en: 'Legend' },
  { story: 'champion', ja: 'カモの王者', en: 'King of Ducks' },
  { story: 'upset', ja: '下克上の主', en: 'Giant Slayer' },
  { story: 'unbeaten', ja: '無敗の新星', en: 'Unbeaten Rookie' },
  { story: 'unbeaten', ja: '期待の星', en: 'Rising Star' },
  { story: 'streak', ja: '連勝街道の主', en: 'Streak Master' },
  { story: 'comeback', ja: '逆転のカモ', en: 'Comeback Kid' },
  { story: 'comeback', ja: '不死鳥', en: 'Phoenix' },
  { story: 'g1run', ja: '大舞台の挑戦者', en: 'Big-stage Challenger' },
  { story: 'g1run', ja: 'G1 の常連', en: 'G1 Regular' },
  { story: 'graded', ja: '重賞ウィナー', en: 'Graded Winner' },
  { story: 'graded', ja: 'タイトルホルダー', en: 'Title Holder' },
  { story: 'graded', ja: '重賞を知るカモ', en: 'Graded Veteran' },
  { story: 'lastMinute', ja: '土壇場の昇級カモ', en: 'Last-minute Climber' },
  { story: 'ironman', ja: '鉄のカモ', en: 'Iron Duck' },
  { story: 'ironman', ja: '生涯現役', en: 'Lifelong Racer' },
  { story: 'early', ja: '早すぎた引退', en: 'Early Retiree' },
  { story: 'silver', ja: 'シルバーコレクター', en: 'Silver Collector' },
  { story: 'silver', ja: '万年2着', en: 'Eternal Runner-up' },
  { story: 'bronze', ja: 'ブロンズ職人', en: 'Bronze Specialist' },
  { story: 'maiden', ja: '名もなきカモ', en: 'Nameless Duck' },
  { story: 'maiden', ja: '夢の途中', en: 'Dream in Progress' },
  { story: 'maiden', ja: 'あきらめないカモ', en: 'Never-give-up Duck' },
  { story: 'potential', ja: 'のびしろのかたまり', en: 'Bundle of Potential' },
  { story: 'potential', ja: '未完の大器', en: 'Unfinished Talent' },
  { story: 'oneWin', ja: '1勝カモ', en: 'One-win Wonder' },
  { story: 'oneWin', ja: '一度きりの勝者', en: 'Once a Winner' },
  { story: 'oneWin', ja: 'ここいちばんのカモ', en: 'Clutch Duck' },
  { story: 'listed', ja: 'L の住人', en: 'Listed Regular' },
  { story: 'listed', ja: '叩き上げ', en: 'Self-made Duck' },
  { story: 'listed', ja: 'L のがんばり屋', en: 'Listed Hard-worker' },
  { story: 'gradedRegular', ja: '重賞の常連', en: 'Graded Regular' },
  { story: 'gradedRegular', ja: 'あと一歩のカモ', en: 'So-close Duck' },
  { story: 'gradedRegular', ja: '重賞の壁に挑んだカモ', en: 'Wall Challenger' },
  // 重賞を1戦だけ走った（D259。「重賞の常連」と呼ぶには少ない）
  { story: 'gradedTry', ja: '重賞に届いたカモ', en: 'Graded Arrival' },
  { story: 'gradedTry', ja: '重賞の壁に挑んだカモ', en: 'Wall Challenger' },
  { story: 'gradedTry', ja: 'あと一歩のカモ', en: 'So-close Duck' },
  { story: 'free', ja: '気ままなカモ', en: 'Free Spirit' },
];

/** 一生の型を決める数（3着・連勝・2着や3着を集めた数・長く走った・早く引退した・しんがり・着外の線）。 */
const STORY_LINE = { third: 3, unbeaten: 2, streak: 3, collector: 3, ironman: 12, early: 3, lastPlace: 6, offBoard: 4, gradedRegular: 2 } as const;

/** 「重賞に届いた」の型を使いはじめた卵の日（D259 を出した日）。 */
const GRADED_TRY_FROM = '2026-11-22';

/** 戦績から、一生の型を決める（上から順に当てはまるもの）。 */
export function titleStory(c: Career): TitleStory {
  const places = c.races.map((r) => r.place);
  const n = places.length;
  const wins = places.filter((p) => p === 1).length;
  const count = (p: number) => places.filter((x) => x === p).length;
  if (c.endReason === 'kanso' || c.races.some((r) => r.stage === 'kessho' && r.place === 1)) return 'champion';
  // 格上挑戦（L のカモが G3）を勝った: L のあいだに走った重賞の1着
  let stage = 'maiden';
  for (const r of c.races) {
    if (stage === 'yosen' && r.stage === 'junkessho' && r.place === 1) return 'upset';
    if (r.place === 1 && (stage === 'maiden' || stage === 'yosen')) stage = stage === 'maiden' ? 'yosen' : 'junkessho';
  }
  let debut = 0;
  while (debut < n && places[debut] === 1) debut++;
  if (debut >= STORY_LINE.unbeaten) return 'unbeaten';
  let streak = 0;
  let best = 0;
  for (const p of places) {
    streak = p === 1 ? streak + 1 : 0;
    best = Math.max(best, streak);
  }
  if (best >= STORY_LINE.streak) return 'streak';
  if (places.some((p, k) => p >= STORY_LINE.lastPlace && places[k + 1] === 1)) return 'comeback';
  if (c.races.some((r) => r.stage === 'kessho')) return 'g1run';
  if (c.races.some((r) => (r.stage === 'junkessho' || r.stage === 'g2') && r.place === 1)) return 'graded';
  const last = c.races[n - 1];
  if (last?.place === 1 && n >= STORY_LINE.ironman - 1 && classIndex(last.stage) <= 1) return 'lastMinute';
  if (n >= STORY_LINE.ironman) return 'ironman';
  if (n <= STORY_LINE.early && c.endReason !== 'mishori') return 'early';
  if (wins === 0 && count(2) >= STORY_LINE.collector) return 'silver';
  if (wins === 0 && count(STORY_LINE.third) >= STORY_LINE.collector) return 'bronze';
  if (c.endReason === 'mishori') return places.every((p) => p >= STORY_LINE.offBoard) ? 'potential' : 'maiden';
  if (wins === 0) return 'potential';
  if (wins === 1) return 'oneWin';
  const top = Math.max(c.peak ?? 0, ...c.races.map((r) => classIndex(r.stage)));
  if (top === 1) return 'listed';
  // 「重賞の常連」は、重賞を STORY_LINE.gradedRegular 戦以上走ったカモだけ（D259）
  // 前の日の卵（GRADED_TRY_FROM より前）は前のまま（D275。前に出した引退カードの肩書きが変わらないように）
  if (top === 2)
    return c.date < GRADED_TRY_FROM || c.races.filter((r) => r.stage === 'junkessho' || r.stage === 'g2').length >= STORY_LINE.gradedRegular
      ? 'gradedRegular'
      : 'gradedTry';
  return 'free';
}

/** 肩書きを、性格と逆に読めず、得意の答えも見せないものだけにした卵の日（D460。「『おっとりした』と送られて、性格は負けずぎらい」）。前の日の卵は、前のまま。 */
export const TITLE_FIT_FROM = '2027-01-02';
/** 前半の言葉と、逆に読める性格。 */
const MISFIT: ReadonlyMap<string, readonly Quirk[]> = new Map([
  [STAT_PREFIX.temper[0].ja, ['makezugirai', 'ochoshi', 'medachi']],
  [STAT_PREFIX.temper[1].ja, ['kowagari', 'nonbiri', 'sabishigari']],
  [STAT_PREFIX.grit[0].ja, ['nonbiri', 'nebosuke']],
  [STAT_PREFIX.wits[1].ja, ['maigo']],
  [STAT_PREFIX.wits[0].ja, ['kimagure']],
  [KUSE_PREFIX.kiokure.ja, ['makezugirai', 'ochoshi', 'medachi']],
]);
/**
 * 得意な区間か天気に聞こえるわざ。肩書きにしない（肩書きは、お別れで読み当ての前に出て、シェアのページにも載る。得意と合えば答えを見せ、合わなければうそになる）。
 */
const TELLING_WAZA: ReadonlySet<Waza> = new Set<Waza>([
  ...(['idaten', 'kyakuryoku', 'mizukaki', 'moguri', 'tsubasa', 'kakku'] as const),
  ...(['amekosha', 'doshaburi', 'dorokko', 'kazeyomi', 'hidamari'] as const),
]);
/** その言葉が、そのカモの性格と食いちがわないか。 */
const natureFits = ({ ability: { quirk, quirk2 } }: Career, { ja }: TitlePrefix): boolean =>
  !(MISFIT.get(ja) ?? []).some((trait) => trait === quirk || trait === quirk2);

/** そのカモに当てはまる、肩書きの前半の候補。 */
function prefixCandidates(c: Career): TitlePrefix[] {
  const a = c.ability;
  // 読み当ての答え（性格・得意な天気・得意な区間）は使わない（シェアに答えが載らないように）。性格と逆に読める言葉を外すのにだけ、性格を見る。かぶりものは見た目で分かる
  const { hat, pattern } = lookParts(c.look);
  const mark = PATTERN_PREFIX[pattern];
  const out: TitlePrefix[] = [HAT_PREFIX[hat] ?? HAT_PREFIX[0]!, ...(mark ? [mark] : [])];
  const fitted = c.date >= TITLE_FIT_FROM;
  for (const w of c.waza ?? []) if (!fitted || !TELLING_WAZA.has(w)) out.push(WAZA_PREFIX[w]);
  if (careerV2(c)) {
    const g = growthOf(c);
    if (g !== 'futsu') out.push(GROWTH_PREFIX[g]);
  }
  for (const s of STATS) {
    const v = statOf(a, s);
    if (v <= -1) out.push(STAT_PREFIX[s][0]);
    if (v >= 1) out.push(STAT_PREFIX[s][1]);
  }
  for (const k of c.kuse ?? []) out.push(KUSE_PREFIX[k]);
  return fitted ? out.filter((prefix) => natureFits(c, prefix)) : out;
}

/** 肩書きの長さの上限（日本語の字数。前半と後半のあいだの空白も数える。カードに収まる長さ）。 */
export const TITLE_MAX_LEN = 18;

/** 版21までの卵の、肩書きの後半。 */
function oldNoun(c: Career, seed: number): TitleNoun {
  const story = titleStory(c);
  const nouns = TITLE_NOUNS.filter((x) => x.story === story);
  return nouns[seed % nouns.length]!;
}

/** カモの肩書き（日本語・英語と、前半・後半の日本語）。同じカモはいつも同じ。 */
export function careerTitle(c: Career): { ja: string; en: string; prefix: string; noun: string } {
  const seed = hashSeed(`title:${c.date}:${c.eggNo}:${c.look}:${c.name}`);
  const cands = prefixCandidates(c);
  const prefix0 = cands[seed % cands.length]!;
  const stories = c.date >= TITLE_FIT_FROM ? fittedStories(c) : storiesOf(c);
  const noun = rulesOf(c) >= YOUNG_RULES ? nounOf22(stories, Math.floor(seed / cands.length)) : oldNoun(c, Math.floor(seed / cands.length));
  // 長すぎる組み合わせ（カードに収まらない）は、収まる前半のうち、選んだものの次から探す（D220。名前の表を増やしたら、長い組み合わせが当たるカモが出た）
  const fits = (p: { ja: string }) => p.ja.length + 1 + noun.ja.length <= TITLE_MAX_LEN;
  const prefix = fits(prefix0)
    ? prefix0
    : (cands
        .slice(seed % cands.length)
        .concat(cands)
        .find(fits) ?? prefix0);
  return { ja: `${prefix.ja} ${noun.ja}`, en: `${prefix.en} ${noun.en}`, prefix: prefix.ja, noun: noun.ja };
}
