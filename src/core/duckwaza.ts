/**
 * わざ（遊んでいる途中で覚える、目に見える特技。最大4つ）の表と、覚え方・効き目（D098・D295・D372）。
 * レースの出来事や調教のコツで覚え、特定の場面でだけ少し速くなる。隠れた能力（読む遊び）とは別に、覚えたその場がごほうびになる。
 * 引退カードにも載るので、同じ卵でも人ごとに違うカードになる。
 * D372（持ち主の「もうちょっと置いてほしい。50種類くらいで、よく出るわざ・稀に出るわざ」）で、10種類から50種類にし、
 * 出やすさの段（よく出る・ときどき・めったに出ない・まぼろし）をつけた。新しい40種類は決まりの版11（duckrules.ts）の卵から覚える。
 * 前の10種類の効き目は duckrace.ts に前のまま残す。覚え方とコツの選び方は、版10までの選び方もこのファイルにあり、前の日の卵を同じに再現する。
 * 決まりの版の表（duckrules.ts）のほかは、モジュールを読み込まない（duckrace.ts から読む。区間・天気などの型は、同じ字の並びをここにも書く）。
 */
import { CLASS_COURSES_RULES } from './duckrules.ts';

/** 区間・天気・コースの状態・ペース（duckrace.ts の Section・Weather・Going・Pace と同じ字）。 */
type Sec = 'run' | 'swim' | 'fly';
type Wx = 'hare' | 'ame' | 'kaze';
type Going = 'ryo' | 'yayaomo' | 'omo';
type Pace = 'slow' | 'mid' | 'high';

/** 天気の種類の数（晴れ・雨・風。虹の羽）。 */
const WEATHER_KINDS = 3;
/** 区間の種類の数（陸・水・空）。 */
const SECTION_KINDS = 3;
/** 前の10種類（版10まで。並びは覚える順の決まりに使うので変えない）。 */
export const WAZA_V1 = ['amekosha', 'kazeyomi', 'suashi', 'dash', 'serikachi', 'idaten', 'mizukaki', 'tsubasa', 'oobutai', 'okiagari'] as const;
/** 版11で足した40種類。 */
const WAZA_V11 = [
  // よく出る
  'hidamari',
  'dorokko',
  'kazeyoke',
  'nakadarumi',
  'uchimawari',
  'norikae',
  'kuyashi',
  'ushirokara',
  'nigeashi',
  // ときどき
  'nigiyaka',
  'tobitachi',
  'chakuchi',
  'nonbiri',
  'highpace',
  'doshaburi',
  'kyakuryoku',
  'moguri',
  'kakku',
  'meiso',
  'hitoritabi',
  'makuri',
  'makenki',
  // めったに出ない
  'oomakuri',
  'kuchibashi',
  'sanbyoshi',
  'arashi',
  'niji',
  'gyakkyo',
  'bankuruwase',
  'kirifuda',
  'noroshi',
  'kawasemi',
  'muhai',
  'suiriku',
  // まぼろし
  'densetsu',
  'fushicho',
  'meikyo',
  'inazuma',
  'nagareboshi',
  'kinkuchi',
] as const;
/** 前の10種類のわざ。 */
export type WazaV1 = (typeof WAZA_V1)[number];
/** わざ（前の10種類と、版11の40種類）。 */
export type Waza = WazaV1 | (typeof WAZA_V11)[number];
/** わざのぜんぶ（前の10種類が先）。 */
export const WAZA: readonly Waza[] = [...WAZA_V1, ...WAZA_V11];
/** 覚えられるわざの数。 */
export const WAZA_MAX = 4;

/** わざの出やすさの段（D372）。 */
export type WazaRank = 'common' | 'uncommon' | 'rare' | 'legend';
/** 出やすさの段の呼び名（覚えたときに出す。よく出るわざは出さない）。 */
export const WAZA_RANK_LABEL: Record<WazaRank, string> = {
  common: 'よく出るわざ',
  uncommon: 'ときどき出るわざ',
  rare: 'めったに出ないわざ',
  legend: 'まぼろしのわざ',
};

/** わざの表: 名前・「覚え方 → 効き目」・出やすさの段。 */
const TABLE: Record<Waza, { name: string; note: string; rank: WazaRank }> = {
  amekosha: { name: '雨巧者', note: '雨のレースで3着以内 → 雨の日に速い', rank: 'common' },
  kazeyomi: { name: '風よみ', note: '風のレースで3着以内 → 風の日に速く、突風を味方にする', rank: 'common' },
  suashi: { name: 'ラストスパート', note: '最後の区間がいちばん速かった → 最後の区間で伸びる', rank: 'common' },
  dash: { name: 'スタートダッシュ', note: '最初の区間がいちばん速かった → 出だしが速い', rank: 'common' },
  serikachi: { name: '競り勝ち', note: '2.4秒差以内で1着 → ゴール前の競り合いで粘る', rank: 'uncommon' },
  idaten: { name: '走り名人', note: '走りこみのコツ → 陸で少し速い', rank: 'common' },
  mizukaki: { name: '水かき名人', note: '泳ぎこみのコツ → 水で少し速い', rank: 'common' },
  tsubasa: { name: '翼名人', note: '飛びこみのコツ → 空で少し速い', rank: 'common' },
  oobutai: { name: '大舞台', note: 'G1 に出た → G1 で少し速い', rank: 'uncommon' },
  okiagari: { name: 'おきあがり', note: '大負けの次に2着以内 → 前のレースで負けていると速い', rank: 'uncommon' },
  hidamari: { name: 'お日さま好き', note: '晴れのレースで1着 → 晴れの日に速い', rank: 'common' },
  dorokko: { name: 'どろんこ好き', note: 'やや重・重のレースで3着以内 → ぬかるんだ陸で速い', rank: 'common' },
  kazeyoke: { name: '風よけ上手', note: '差し・追い込みで3着以内 → すぐ前にカモがいると速い', rank: 'common' },
  nakadarumi: { name: '中だるみ知らず', note: 'どの区間も3位以内で3着以内 → レースの中ほどで速い', rank: 'common' },
  uchimawari: { name: '内まわり', note: '前に行く作戦で3着以内 → 内側を走ると速い', rank: 'common' },
  norikae: { name: '乗りかえ上手', note: '区間が4つ以上のコースで3着以内 → 区間が変わったすぐあとで速い', rank: 'common' },
  kuyashi: { name: 'くやし伸び', note: '2着 → 2番手のとき、ゴール前で速い', rank: 'common' },
  ushirokara: { name: '後ろから', note: '最初の区間で後ろの半分にいて3着以内 → 後ろにいると、後半に速い', rank: 'common' },
  nigeashi: { name: '逃げ足', note: '最初の区間がいちばん速く、1着 → 先頭を走っていると速い', rank: 'common' },
  nigiyaka: { name: 'にぎやか好き', note: '8羽以上のレースで1着 → 頭数が多いレースで速い', rank: 'uncommon' },
  tobitachi: { name: '飛び立ち上手', note: '水と空の区間がどちらも1位 → 空の区間に入ったすぐあとで速い', rank: 'uncommon' },
  chakuchi: { name: '着地上手', note: '空と陸の区間がどちらも1位 → 空から降りたすぐあとと、空でゴールする前で速い', rank: 'uncommon' },
  nonbiri: { name: 'のんびりペース', note: 'スローペースのレースで1着 → スローペースで速い', rank: 'uncommon' },
  highpace: { name: 'ハイペース上等', note: 'ハイペースのレースで1着 → ハイペースで速い', rank: 'uncommon' },
  doshaburi: { name: 'どしゃぶり', note: '雨でぬかるんだレースで3着以内 → やや重・重の日に速く、雨ならもっと速い', rank: 'uncommon' },
  kyakuryoku: { name: '脚力自慢', note: '走りこみのコツ（ときどき） → 後半の陸で速い', rank: 'uncommon' },
  moguri: { name: 'もぐり名人', note: '泳ぎこみのコツ（ときどき） → 水で、すぐ前にカモがいると速い', rank: 'uncommon' },
  kakku: { name: '滑空名人', note: '飛びこみのコツ（ときどき） → 後半の空で速い', rank: 'uncommon' },
  meiso: { name: 'めいそう', note: 'ひと休みのコツ（ときどき） → 出だしで落ち着いて速い', rank: 'uncommon' },
  hitoritabi: { name: 'ひとり旅', note: '6秒以上の差で1着 → 先頭で後ろを大きく離すと、さらに速い', rank: 'uncommon' },
  makuri: { name: '追い上げ上手', note: '最初の区間で後ろの半分にいて1着 → 後ろにいると、中ほどで速い', rank: 'uncommon' },
  makenki: { name: '負けん気', note: '前のレースより着順を3つ以上上げて3着以内 → 並ばれると速い', rank: 'uncommon' },
  oomakuri: { name: '大逆転', note: '最初の区間で最下位から1着 → 最後の区間で後ろにいると、大きく速い', rank: 'rare' },
  kuchibashi: { name: 'くちばし一閃', note: 'わずかな差で1着 → ゴール前の競り合いで速い', rank: 'rare' },
  sanbyoshi: { name: '三拍子', note: '陸・水・空の区間がすべて1位で1着 → どの区間でも少し速い', rank: 'rare' },
  arashi: { name: '嵐の申し子', note: '風のレースで、空の区間が1位で1着 → 風の日の空で速く、突風を味方にする', rank: 'rare' },
  niji: { name: '虹の羽', note: '晴れ・雨・風のレースで、それぞれ1着 → 得意でない天気の日に速い', rank: 'rare' },
  gyakkyo: { name: '逆境の星', note: 'やる気が低いときに1着 → やる気がふつう以下のとき調子が上がる', rank: 'rare' },
  bankuruwase: { name: '番狂わせ', note: '格上のレースで1着 → 格上のレースで調子が上がる', rank: 'rare' },
  kirifuda: { name: '切り札', note: '3連勝 → 後半に先頭だと速い', rank: 'rare' },
  noroshi: { name: '反撃ののろし', note: '4着以下が2回続いたあとに1着 → 4着以下が2回続くと調子が上がる', rank: 'rare' },
  kawasemi: {
    name: 'カワセミ飛び',
    note: '水と空の境目があるコースで、水と空の区間がどちらも1位、6秒以上の差で1着 → 水と空の境目のあとの区間で大きく速い',
    rank: 'rare',
  },
  muhai: { name: '無敗の誇り', note: '負けなしで重賞へ → 重賞と G1 で調子が上がる', rank: 'rare' },
  suiriku: { name: '水陸両用', note: '陸と水の区間がどちらも1位で1着 → 陸と水で少し速い', rank: 'rare' },
  densetsu: { name: '伝説の羽ばたき', note: 'G1 を6秒以上の差で1着 → 重賞で調子が上がり、G1 と KAMO CUP ではもっと上がる', rank: 'legend' },
  fushicho: { name: '不死鳥', note: '未勝利戦を5戦以上かかって抜けて、重賞で1着 → 後半に後ろにいると、大きく速い', rank: 'legend' },
  meikyo: { name: '明鏡止水', note: 'とてもかしこいカモが G1 で1着 → 後半で速い', rank: 'legend' },
  inazuma: { name: 'いなずま', note: '最初の区間がいちばん速く、12秒以上の差で1着 → 出だしとゴール前で速い', rank: 'legend' },
  nagareboshi: { name: 'ながれ星', note: 'ひらめきでだけ覚える → ゴール前で速い', rank: 'legend' },
  kinkuchi: { name: '金のくちばし', note: 'KAMO CUP をわずかな差で1着 → 引退カードに残る記念のわざ', rank: 'legend' },
};
/** わざの名前。 */
export const WAZA_NAME = Object.fromEntries(WAZA.map((w) => [w, TABLE[w].name])) as Record<Waza, string>;
/** わざの「覚え方 → 効き目」。 */
export const WAZA_NOTE = Object.fromEntries(WAZA.map((w) => [w, TABLE[w].note])) as Record<Waza, string>;
/** 版14で覚え方が変わるわざの「覚え方」（効き目は同じ）。 */
const LEARN_NOTE_SHORT: Partial<Record<Waza, string>> = {
  serikachi: '0.6秒差以内で1着',
  norikae: '最初の区間より最後の区間の順位が上で、3着以内',
  hitoritabi: '1.8秒以上の差で1着',
  sanbyoshi: '陸・水・空の区間1位を、これまでにぜんぶとって、重賞で1着',
  kawasemi: '水と空の境目があるコースで、水と空の区間がどちらも1位、1.8秒以上の差で1着',
  densetsu: 'G1 を1.8秒以上の差で1着',
  inazuma: '最初の区間がいちばん速く、3秒以上の差で1着',
};
/** わざの「覚え方 → 効き目」（その決まりの版の）。 */
export function wazaNote(w: Waza, rules: number): string {
  const learn = rules >= CLASS_COURSES_RULES ? LEARN_NOTE_SHORT[w] : undefined;
  return learn === undefined ? WAZA_NOTE[w] : `${learn} →${WAZA_NOTE[w].split('→', 2)[1] ?? ''}`;
}
/** わざの出やすさの段。 */
export const WAZA_RANK = Object.fromEntries(WAZA.map((w) => [w, TABLE[w].rank])) as Record<Waza, WazaRank>;

/** 調教のコツでだけ覚えるわざ（前の名人の3つと、版11のときどき出る4つ）。 */
export const KOTSU_ONLY: readonly Waza[] = ['idaten', 'mizukaki', 'tsubasa', 'kyakuryoku', 'moguri', 'kakku', 'meiso'];
/** ひらめきでだけ覚えるわざ。 */
export const FLASH_ONLY: readonly Waza[] = ['nagareboshi'];
/** 調教（duckrace.ts の Training と同じ字）。 */
type Drill = 'run' | 'swim' | 'fly' | 'rest' | 'fureai';
/** わざを覚えるのに要るコツの数。 */
export const KOTSU_NEED = 2;
/** 版10までの、調教ごとにコツがつかめるわざ。 */
export const KOTSU_BY_TRAINING: Record<Drill, readonly Waza[]> = {
  run: ['idaten', 'dash', 'suashi'],
  swim: ['mizukaki', 'amekosha'],
  fly: ['tsubasa', 'kazeyomi'],
  rest: ['serikachi', 'okiagari', 'oobutai'],
  fureai: [],
};
/** 調教でコツがつかめる確率（手ごたえ ◎・○・△ と、ひと休み）。 */
const KOTSU_CHANCE = { '◎': 0.8, '○': 0.55, '△': 0.3, rest: 0.4 } as const;
/** 版11の、調教ごとのコツのわざ（前の名人などに、ときどき出るわざを足した。スタートダッシュは出来事だけで覚える）。 */
const KOTSU_V11: Record<Drill, readonly Waza[]> = {
  run: ['idaten', 'suashi', 'kyakuryoku'],
  swim: ['mizukaki', 'amekosha', 'moguri'],
  fly: ['tsubasa', 'kazeyomi', 'kakku'],
  rest: ['serikachi', 'okiagari', 'oobutai', 'meiso'],
  fureai: [],
};

/** 覚え方の数（着順・差の秒・頭数など）。差の秒は計算の秒で、上の説明の文には、レースの時計の秒（duckclock.ts の clockSec。D389）で書く。 */
export const LEARN = {
  /** 「3着以内」の着順。 */
  top3: 3,
  /** 中だるみ知らず: どの区間もこの順位以内。 */
  steadyRank: 3,
  /** 乗りかえ上手: 区間の数がこれ以上のコース。 */
  manySegs: 4,
  /** 競り勝ち: 2着との差（計算の秒）。 */
  duelMargin: 0.4,
  /** にぎやか好き: 頭数がこれ以上。 */
  crowd: 8,
  /** ひとり旅・伝説の羽ばたき: 2着との差（計算の秒）がこれ以上。 */
  bigWin: 1,
  /** いなずま: 2着との差（計算の秒）がこれ以上。 */
  hugeWin: 2,
  /** 負けん気: 前のレースから上げた着順の数。 */
  rise: 3,
  /** 切り札: 連勝の数（このレースを入れて）。 */
  streak: 3,
  /** 反撃ののろし: 続いた負けの数と、負けの着順（これ以下）。 */
  lossRun: 2,
  lossPlace: 4,
  /** 不死鳥: 未勝利戦の数がこれ以上。 */
  lateMaiden: 5,
  /** 明鏡止水: 賢さがこれ以上（気質の端）。 */
  witsTop: 2,
} as const;

/**
 * 版14の、着差の覚え方の数（計算の秒）。60〜180m のレースは着差が小さい。1着と2着の差が 0.3 秒以上になるのは 60m で1%・120m で1〜5%・180m で2〜5%、0.5 秒以上は、どれも 0.5% 以下（各クラス 約2,200レース。2戦目・ひと休み。1着がどのカモでも。D390）。
 */
export const LEARN_SHORT = { duelMargin: 0.1, bigWin: 0.3, hugeWin: 0.5 } as const;

/** レースの出来事で覚えるわざを決める、そのレースとそれまでの事実（duckrace.ts の learnWaza が作る）。 */
export interface WazaFacts {
  place: number;
  /** 頭数。 */
  size: number;
  /** 1着なら2着との差、そうでなければ1着との差（計算の秒）。 */
  margin: number | undefined;
  /** わずかな差の1着か（GOAL_MARGIN.close。実況と写真判定の「くちばしの差」は、もっと小さい差だけ。わざの覚え方は決まりなので、変えない。D460）。 */
  photo: boolean;
  weather: Wx | undefined;
  going: Going;
  pace: Pace | undefined;
  /** レースの格と、走る前のカモのクラス。 */
  stage: string;
  careerStage: string;
  /** 格上のレースか。 */
  upClass: boolean;
  /** KAMO CUP か。 */
  cup: boolean;
  /** 前に行く作戦・後ろで控える作戦か。 */
  front: boolean;
  closer: boolean;
  /** やる気が低かったか。 */
  low: boolean;
  firstRank: number | undefined;
  lastRank: number | undefined;
  firstBest: boolean;
  lastBest: boolean;
  /** 区間の種類ごとの順位（コースにない区間は 0）。 */
  ranks: Record<Sec, number>;
  /** コースの区間の並び。 */
  segs: readonly Sec[];
  /** このレースまでに、1位をとったことのある区間の種類（版14の三拍子。D390）。 */
  topKinds?: readonly Sec[];
  /** それまでのレースの着順・格（古い順）。 */
  prevPlaces: readonly number[];
  prevStages: readonly string[];
  /** 前のレースが大負けだったか（おきあがり）。 */
  prevBad: boolean;
  /** それまでに1着した天気。 */
  wonWeathers: readonly Wx[];
  /** 賢さ（-2〜+2）。 */
  wits: number;
  /** 雨ぎらいのくせがあるか（雨巧者を覚えない。D259）。 */
  amegirai: boolean;
}

/** 前のレースから続く1着の数（このレースは入れない）。 */
const winRun = (places: readonly number[]): number => {
  let n = 0;
  for (let k = places.length - 1; k >= 0 && places[k] === 1; k--) n++;
  return n;
};
/** 終わりの count 戦が、どれも lossPlace 着以下か。 */
const lossRunOf = (places: readonly number[], count: number): boolean => places.length >= count && places.slice(-count).every((p) => p >= LEARN.lossPlace);
/** 水と空がとなりあう境目があるコースか（カワセミ飛び）。 */
export const swimFlyEdge = (segs: readonly Sec[]): boolean =>
  segs.some((s, k) => (s === 'swim' && segs[k - 1] === 'fly') || (s === 'fly' && segs[k - 1] === 'swim'));
/** 3着以内か。 */
const top3 = (f: WazaFacts): boolean => f.place <= LEARN.top3;
/** 1着か。 */
const win = (f: WazaFacts): boolean => f.place === 1;
/** 重賞（G1・KAMO CUP も）か。 */
const gradedStage = (f: WazaFacts): boolean => f.stage !== 'maiden' && f.stage !== 'yosen';
/** 最初の区間で後ろの半分にいたか。 */
const fromBack = (f: WazaFacts): boolean => (f.firstRank ?? 0) > f.size / 2;

/** レースの出来事で覚えるわざの条件（調教のコツ・ひらめきでだけ覚えるわざはない）。前の10種類も版11は同じ条件。 */
export const WAZA_LEARN: Partial<Record<Waza, (f: WazaFacts) => boolean>> = {
  amekosha: (f) => f.weather === 'ame' && top3(f) && !f.amegirai,
  kazeyomi: (f) => f.weather === 'kaze' && top3(f),
  suashi: (f) => f.lastBest,
  dash: (f) => f.firstBest,
  serikachi: (f) => win(f) && f.margin !== undefined && f.margin <= LEARN.duelMargin,
  oobutai: (f) => f.stage === 'kessho',
  okiagari: (f) => f.prevBad && f.place <= 2,
  hidamari: (f) => f.weather === 'hare' && win(f),
  dorokko: (f) => f.going !== 'ryo' && top3(f),
  kazeyoke: (f) => f.closer && top3(f),
  nakadarumi: (f) => top3(f) && Object.values(f.ranks).every((r) => r <= LEARN.steadyRank),
  uchimawari: (f) => f.front && top3(f),
  norikae: (f) => f.segs.length >= LEARN.manySegs && top3(f),
  kuyashi: (f) => f.place === 2,
  ushirokara: (f) => fromBack(f) && top3(f),
  nigeashi: (f) => f.firstBest && win(f),
  nigiyaka: (f) => f.size >= LEARN.crowd && win(f),
  tobitachi: (f) => f.ranks.swim === 1 && f.ranks.fly === 1,
  chakuchi: (f) => f.ranks.fly === 1 && f.ranks.run === 1,
  nonbiri: (f) => f.pace === 'slow' && win(f),
  highpace: (f) => f.pace === 'high' && win(f),
  doshaburi: (f) => f.weather === 'ame' && f.going !== 'ryo' && top3(f),
  hitoritabi: (f) => win(f) && (f.margin ?? 0) >= LEARN.bigWin,
  makuri: (f) => fromBack(f) && win(f),
  makenki: (f) => top3(f) && f.prevPlaces.length > 0 && f.prevPlaces.at(-1)! - f.place >= LEARN.rise,
  oomakuri: (f) => win(f) && f.firstRank === f.size,
  kuchibashi: (f) => win(f) && f.photo,
  sanbyoshi: (f) => win(f) && f.ranks.run === 1 && f.ranks.swim === 1 && f.ranks.fly === 1,
  arashi: (f) => win(f) && f.weather === 'kaze' && f.ranks.fly === 1,
  niji: (f) => win(f) && f.weather !== undefined && new Set<Wx>([...f.wonWeathers, f.weather]).size === WEATHER_KINDS,
  gyakkyo: (f) => win(f) && f.low,
  bankuruwase: (f) => win(f) && f.upClass,
  kirifuda: (f) => win(f) && winRun(f.prevPlaces) >= LEARN.streak - 1,
  noroshi: (f) => win(f) && lossRunOf(f.prevPlaces, LEARN.lossRun),
  kawasemi: (f) => win(f) && swimFlyEdge(f.segs) && f.ranks.swim === 1 && f.ranks.fly === 1 && (f.margin ?? 0) >= LEARN.bigWin,
  muhai: (f) => win(f) && f.careerStage === 'yosen' && f.prevPlaces.length > 0 && f.prevPlaces.every((p) => p === 1),
  suiriku: (f) => win(f) && f.ranks.run === 1 && f.ranks.swim === 1,
  densetsu: (f) => win(f) && f.stage === 'kessho' && (f.margin ?? 0) >= LEARN.bigWin,
  fushicho: (f) => win(f) && gradedStage(f) && f.prevStages.filter((s) => s === 'maiden').length >= LEARN.lateMaiden,
  meikyo: (f) => win(f) && f.stage === 'kessho' && f.wits >= LEARN.witsTop,
  inazuma: (f) => win(f) && f.firstBest && (f.margin ?? 0) >= LEARN.hugeWin,
  kinkuchi: (f) => win(f) && f.cup && f.photo,
};

/** 1着で、2着との差が sec（計算の秒）以上か。 */
const wonBy = (f: WazaFacts, sec: number): boolean => win(f) && (f.margin ?? 0) >= sec;
/** 版14で変わる覚え方（D390）。 */
const WAZA_LEARN_SHORT: typeof WAZA_LEARN = {
  serikachi: (f) => win(f) && f.margin !== undefined && f.margin <= LEARN_SHORT.duelMargin,
  norikae: (f) => top3(f) && f.lastRank !== undefined && f.lastRank < (f.firstRank ?? 0),
  hitoritabi: (f) => wonBy(f, LEARN_SHORT.bigWin),
  sanbyoshi: (f) => win(f) && gradedStage(f) && new Set(f.topKinds).size === SECTION_KINDS,
  kawasemi: (f) => wonBy(f, LEARN_SHORT.bigWin) && swimFlyEdge(f.segs) && f.ranks.swim === 1 && f.ranks.fly === 1,
  densetsu: (f) => wonBy(f, LEARN_SHORT.bigWin) && f.stage === 'kessho',
  inazuma: (f) => wonBy(f, LEARN_SHORT.hugeWin) && f.firstBest,
};
/** その決まりの版の、わざの覚え方の条件（レースの出来事で覚えないわざは undefined）。 */
export const wazaLearn = (w: Waza, rules: number): ((f: WazaFacts) => boolean) | undefined =>
  (rules >= CLASS_COURSES_RULES ? WAZA_LEARN_SHORT[w] : undefined) ?? WAZA_LEARN[w];

/**
 * 版11の、わざの選び方の数。条件を満たしたら LEARN_CHANCE の見込みで覚え、満たしたわざの中から、段ごとの重みのくじで1つ
 * （条件がきびしい段ほど重い。満たしたら覚えやすい）。ひらめき（条件と関係なく1つ）は、段ごとの重みを逆にして、まれな段ほど出にくい。
 * 条件のゆるいスタートダッシュ・ラストスパートは、版6と同じく選ばれにくく、選ばれても COMMON_KEEP の見込みでしか覚えない（D305・D306）。
 * scripts/waza-odds.ts で、引退までに覚えるわざの出方を見て合わせた。
 */
const WAZA_PICK = {
  learnChance: 0.4,
  flashChance: 0.06,
  weight: { common: 1, uncommon: 2, rare: 3, legend: 4 } as Record<WazaRank, number>,
  flashWeight: { common: 10, uncommon: 4, rare: 1, legend: 0.2 } as Record<WazaRank, number>,
  looseWeight: 0.3,
  looseKeep: 0.4,
  /** 調教のコツ: つかむ見込みにかける割合（版10までより少なく。名人のわざで4つの枠が早く埋まらないように）と、段ごとの重み。 */
  kotsuRate: 0.5,
  kotsuWeight: { common: 4, uncommon: 1, rare: 1, legend: 1 } as Record<WazaRank, number>,
} as const;
/**
 * わざごとの重みのかけ算（段の重みにかける）。条件を満たしやすいわざは小さく、満たしにくいわざは大きくして、
 * 同じ段のわざが同じくらい出るようにした（scripts/waza-odds.ts で、おまかせで引退まで育てて見た。D373 で、14日ぶん2100羽で見なおした）。
 */
const TUNE: Partial<Record<Waza, number>> = {
  amekosha: 0.5,
  uchimawari: 0.5,
  nakadarumi: 0.6,
  kuyashi: 0.8,
  hidamari: 5,
  nigeashi: 2,
  ushirokara: 3,
  kazeyoke: 4,
  dorokko: 3,
  serikachi: 0.7,
  makenki: 0.3,
  nigiyaka: 3,
  highpace: 2,
  tobitachi: 2,
  chakuchi: 2,
  hitoritabi: 4,
  doshaburi: 1.2,
  makuri: 5,
  oobutai: 1.5,
  kuchibashi: 0.25,
  suiriku: 0.5,
  sanbyoshi: 3,
  gyakkyo: 3,
  oomakuri: 4,
  niji: 2,
  noroshi: 0.8,
  muhai: 4,
  norikae: 3,
  kirifuda: 3,
  kawasemi: 3,
  bankuruwase: 2,
};
/** 条件のゆるいわざ（最初・最後の区間がいちばん速い）。 */
const LOOSE: ReadonlySet<Waza> = new Set<Waza>(['suashi', 'dash']);

/** 重みつきのくじで1つ選ぶ（pool が空なら null）。 */
function draw(pool: readonly Waza[], weightOf: (w: Waza) => number, r: () => number): Waza | null {
  const total = pool.reduce((a, w) => a + weightOf(w), 0);
  let x = r() * total;
  for (const w of pool) {
    x -= weightOf(w);
    if (x < 0) return w;
  }
  return pool.at(-1) ?? null;
}

/** わざを50種類にした決まりの版（D372。版10までは前の10種類だけ）。 */
export const WAZA50_RULES = 11;
/** 覚えるわざをばらけさせる決まりの版（D295。持ち主の「おぼえるわざが一辺倒すぎる」。版4までは条件を満たしたわざの並びの先頭を毎回覚えていた）。 */
const WAZA_MIX_RULES = 5;
/** 条件のゆるいわざを選ばれにくくした決まりの版（D305・D306）。 */
const WAZA_COMMON_RULES = 6;
/** 版5〜10の、条件を満たしたときに覚える見込みと、わざごとの選ばれやすさ（条件のゆるいラストスパート・スタートダッシュは小さく）。 */
const WAZA_MIX = {
  // D304: 60% → 30%（早く4つの枠が埋まって、よく出るわざに決まりきっていた。版5は戦数で引退しないので、条件を満たす回数も多い）
  learn: 0.3,
  /** ひらめきで、条件と関係なく1つ覚える見込み（1戦ごと。D304）。 */
  flash: 0.06,
  /** 条件のゆるいわざを、選ばれたあとに覚える見込みと、選ばれやすさ（版6。D305・D306）。 */
  common: 0.6,
  commonWeight: 0.6,
  // D304: よく出る雨巧者・風よみを下げ、競り勝ち・大舞台・おきあがり・名人を上げた。版6（D305・D306）は、条件のゆるいスタートダッシュ・ラストスパートを commonWeight にする
  weight: { amekosha: 1, kazeyomi: 1, suashi: 1, dash: 1, serikachi: 3, idaten: 2, mizukaki: 2, tsubasa: 2, oobutai: 3, okiagari: 3 } as Record<WazaV1, number>,
} as const;

/**
 * このレースで覚えるわざ（1レースに1つまで）。f はレースの事実、have は覚えているわざ、rules は決まりの版、r は乱数。
 * 版11（D372）は50種類から。版10までは前の10種類から、前と同じ選び方（版4までは並びの先頭、版5からはくじ）。
 */
export function pickWaza(f: WazaFacts, have: ReadonlySet<Waza>, rules: number, r: () => number): Waza[] {
  if (have.size >= WAZA_MAX) return [];
  if (rules >= WAZA50_RULES) {
    const w = pickWazaV11(f, have, rules, r);
    return w ? [w] : [];
  }
  const can = WAZA_V1.filter((w) => WAZA_LEARN[w]?.(f) === true && !have.has(w));
  if (rules < WAZA_MIX_RULES) return can.slice(0, 1);
  // ひらめき（D304）: 条件と関係なく、まだ持っていないわざを1つ覚えることがある
  const flash = r() < WAZA_MIX.flash;
  const pool = flash ? WAZA_V1.filter((w) => !have.has(w)) : can;
  if (pool.length === 0) return [];
  if (!flash && r() >= WAZA_MIX.learn) return [];
  const v6 = rules >= WAZA_COMMON_RULES;
  const pick = draw(pool, (w) => (v6 && LOOSE.has(w) ? WAZA_MIX.commonWeight : WAZA_MIX.weight[w as WazaV1]), r);
  // 条件のゆるいわざ（スタートダッシュ・ラストスパート）は、選ばれても common の見込みでしか覚えない（D305）
  if (!pick || (!flash && v6 && LOOSE.has(pick) && r() >= WAZA_MIX.common)) return [];
  return [pick];
}

/** 版11の、このレースで覚えるわざ（覚えなければ null）。 */
function pickWazaV11(f: WazaFacts, have: ReadonlySet<Waza>, rules: number, r: () => number): Waza | null {
  if (r() < WAZA_PICK.flashChance) {
    const pool = WAZA.filter((w) => !have.has(w));
    return draw(pool, (w) => WAZA_PICK.flashWeight[WAZA_RANK[w]], r);
  }
  const can = WAZA.filter((w) => !have.has(w) && wazaLearn(w, rules)?.(f) === true);
  if (can.length === 0 || r() >= WAZA_PICK.learnChance) return null;
  const pick = draw(can, (w) => (LOOSE.has(w) ? WAZA_PICK.looseWeight : WAZA_PICK.weight[WAZA_RANK[w]] * (TUNE[w] ?? 1)), r);
  if (pick && LOOSE.has(pick) && r() >= WAZA_PICK.looseKeep) return null;
  return pick;
}

/**
 * 調教でつかむコツ（つかめなければ null）。手ごたえが ◎ だと8割、○ だと5割半、△ だと3割、ひと休みは4割（版11はその kotsuRate 倍）。
 * まだ覚えていないわざから選び、つかみかけのコツがあればそれを先に。わざが4つそろっていれば、つかまない。
 * 版11（D372）は、ときどき出るわざのコツが出にくい。
 */
export function kotsuPick(
  have: ReadonlySet<Waza>,
  kotsu: Partial<Record<Waza, number>>,
  rules: number,
  t: Drill,
  mark: '◎' | '○' | '△',
  r: () => number,
): Waza | null {
  if (have.size >= WAZA_MAX) return null;
  const p = t === 'rest' ? KOTSU_CHANCE.rest : KOTSU_CHANCE[mark];
  const v11 = rules >= WAZA50_RULES;
  if (r() >= (v11 ? p * WAZA_PICK.kotsuRate : p)) return null;
  const cand = (v11 ? KOTSU_V11 : KOTSU_BY_TRAINING)[t].filter((w) => !have.has(w));
  // つかみかけのコツがあれば、そちらを先に（同じ調教を続けると、わざになる）
  const started = cand.filter((w) => (kotsu[w] ?? 0) > 0);
  const pool = started.length > 0 ? started : cand;
  if (v11) return draw(pool, (w) => WAZA_PICK.kotsuWeight[WAZA_RANK[w]], r);
  return pool.length > 0 ? pool[Math.floor(r() * pool.length)]! : null;
}

/** レースの1 tick の、そのカモのまわりの様子（新しいわざの効く場面。duckrace.ts の simulateRace が作る）。 */
export interface WazaTick {
  weather: Wx;
  /** そのカモの得意な天気。 */
  favWeather: Wx;
  going: Going;
  pace: Pace | null;
  /** いまの区間と、ひとつ前の区間（最初の区間なら null）。 */
  sec: Sec;
  prevSec: Sec | null;
  /** 区間が変わったすぐあとか。 */
  justIn: boolean;
  /** レースのどのあたりか（出だし・前半・中ほど・後半・ゴール前）。 */
  phase: 'start' | 'early' | 'mid' | 'late' | 'final';
  /** 先頭・2番手・後ろの半分か。 */
  lead: boolean;
  second: boolean;
  back: boolean;
  /** ゴール前の競り合い（すぐ近くに走っているカモがいる）か。 */
  duel: boolean;
  /** すぐ前にカモがいて、風よけになっているか。 */
  draft: boolean;
  /** 先頭で、2番手を大きく離しているか。 */
  alone: boolean;
  /** いちばん内側を走っているか。 */
  rail: boolean;
  /** すぐ横に並ばれているか。 */
  side: boolean;
  /** 頭数。 */
  size: number;
  /** 最後の区間か。 */
  lastLeg: boolean;
}

/**
 * 段ごとの、効く場面での速さ（1 tick あたり。まれな段ほど大きい）。D372 は 0.03・0.04・0.055・0.07。D374 で区間の得意がゴールまで効くようになり、
 * わざの小さな速さで着順が動きにくくなった（同じ場面で15〜20%弱く出た）ので、段ごとのめやす（POWER の説明）にもどるように上げた。
 */
const WAZA_SPEED: Record<WazaRank, number> = { common: 0.032, uncommon: 0.056, rare: 0.07, legend: 0.088 };
/** いつも効くわざ・広い場面で効くわざは、この割合だけ（三拍子・水陸両用・にぎやか好き）。 */
const WIDE = 0.4;
/** 後半（中ほどのあと）か。 */
const late = (x: WazaTick): boolean => x.phase === 'late' || x.phase === 'final';

/** 半分だけ効く場面の割合（どしゃぶりの雨でないぬかるみ・伝説の羽ばたきの G1 でない重賞）。 */
const HALF = 0.5;

/**
 * わざごとの強さの倍率（D373。D374 で、区間の得意の重みを変えたあとの場面で合わせなおした）。調子で効くわざ（wazaCondV11）の倍率にも使う。効く場面が少ないわざは大きく、広いわざは小さくして、1戦あたりの効き目（着順の上がり）を段ごとにそろえる。
 * めやすは、よく出る 0.05・ときどき 0.07・めったに出ない 0.10・まぼろし 0.15 着（scripts/waza-power.ts で、おまかせで育てる14日ぶんの場面で測った）。
 * 人が選べる場面で効くわざは、おまかせでは弱く出るので、選んだときも測った: 後ろから行くわざ（後ろから・追い上げ上手・大逆転・不死鳥）は、
 * 先行（おまかせ）と差しで測った平均をめやすに。番狂わせ・伝説の羽ばたきは、格上の札をいつも選ぶ形でもめやすを超えないように。
 */
const POWER: Partial<Record<Waza, number>> = {
  dash: 3,
  hidamari: 0.9,
  dorokko: 3,
  kazeyoke: 0.85,
  nakadarumi: 2.5,
  norikae: 2.3,
  kuyashi: 4,
  ushirokara: 1.2,
  tobitachi: 6.5,
  chakuchi: 1.9,
  nonbiri: 0.6,
  kyakuryoku: 0.8,
  moguri: 1.6,
  meiso: 4,
  hitoritabi: 2.3,
  makuri: 4,
  makenki: 0.45,
  oomakuri: 1.1,
  sanbyoshi: 0.7,
  arashi: 2.8,
  niji: 0.4,
  kirifuda: 1.4,
  muhai: 0.95,
  bankuruwase: 1.5,
  densetsu: 1.7,
  fushicho: 1.2,
  meikyo: 0.45,
  inazuma: 0.85,
  gyakkyo: 2,
  kawasemi: 1.15,
  nigeashi: 1.4,
  highpace: 0.7,
  nigiyaka: 1.4,
  noroshi: 1.5,
  kinkuchi: 1.2,
};
/** わざ w の強さの倍率（表になければ 1）。 */
const powerOf = (w: Waza): number => POWER[w] ?? 1;

/**
 * わざの効く場面（返す数は、段の速さにかける割合。0 は効かない）。前の10種類はスタートダッシュだけ（版11で、前の効き目に少し足す。D373）。
 * 調子で効くわざはない。
 */
const SCENE: Partial<Record<Waza, (x: WazaTick) => number>> = {
  dash: (x) => +(x.phase === 'start'),
  hidamari: (x) => +(x.weather === 'hare'),
  dorokko: (x) => +(x.going !== 'ryo' && x.sec === 'run'),
  kazeyoke: (x) => +x.draft,
  nakadarumi: (x) => +(x.phase === 'mid'),
  uchimawari: (x) => +x.rail,
  norikae: (x) => +x.justIn,
  kuyashi: (x) => +(x.second && x.phase === 'final'),
  ushirokara: (x) => +(x.back && late(x)),
  nigeashi: (x) => +x.lead,
  nigiyaka: (x) => (x.size >= LEARN.crowd ? WIDE : 0),
  tobitachi: (x) => +(x.sec === 'fly' && x.justIn),
  chakuchi: (x) => +((x.prevSec === 'fly' && x.justIn) || (x.sec === 'fly' && x.lastLeg && x.phase === 'final')),
  nonbiri: (x) => +(x.pace === 'slow'),
  highpace: (x) => +(x.pace === 'high'),
  doshaburi: (x) => +(x.going !== 'ryo') * (HALF + HALF * +(x.weather === 'ame')),
  kyakuryoku: (x) => +(x.sec === 'run' && late(x)),
  moguri: (x) => +(x.sec === 'swim' && x.draft),
  kakku: (x) => +(x.sec === 'fly' && late(x)),
  meiso: (x) => +(x.phase === 'start'),
  hitoritabi: (x) => +(x.lead && x.alone),
  makuri: (x) => +(x.back && x.phase === 'mid'),
  makenki: (x) => +x.side,
  oomakuri: (x) => +(x.back && x.lastLeg),
  kuchibashi: (x) => +(x.duel && x.phase === 'final'),
  sanbyoshi: () => WIDE,
  arashi: (x) => +(x.weather === 'kaze' && x.sec === 'fly'),
  niji: (x) => +(x.weather !== x.favWeather),
  kirifuda: (x) => +(x.lead && late(x)),
  kawasemi: (x) => +((x.sec === 'fly' && x.prevSec === 'swim') || (x.sec === 'swim' && x.prevSec === 'fly')),
  suiriku: (x) => (x.sec === 'run' || x.sec === 'swim' ? WIDE : 0),
  fushicho: (x) => +(x.back && late(x)),
  meikyo: (x) => +late(x),
  inazuma: (x) => +(x.phase === 'start' || x.phase === 'final'),
  nagareboshi: (x) => +(x.phase === 'final'),
  kinkuchi: (x) => +(x.duel && x.phase === 'final'),
};

/** わざ w の、この tick の速さ（効く場面でなければ 0）。 */
export function wazaScene(w: Waza, x: WazaTick): number {
  const f = SCENE[w];
  return f ? f(x) * WAZA_SPEED[WAZA_RANK[w]] * powerOf(w) : 0;
}

/** わざの、この tick の速さの合計（版11。前の10種類の効き目は duckrace.ts が前のまま足し、ここはスタートダッシュの上乗せと新しいわざ）。 */
export function wazaSpeedV11(ws: readonly Waza[], x: WazaTick): number {
  let v = 0;
  for (const w of ws) v += wazaScene(w, x);
  return v;
}

/** 前の10種類のわざか。 */
export const isOldWaza = (w: Waza): boolean => (WAZA_V1 as readonly string[]).includes(w);
/** 新しい40種類のわざを持っているか（持っていなければ、出走表の調子の計算を前のままにする）。 */
export const hasNewWaza = (ws: readonly Waza[] | undefined): boolean => !!ws?.some((w) => !isOldWaza(w));

/** 調子で効くわざの場面（走る前に決まる。出走表を作るときに見る）。 */
export interface WazaCondContext {
  /** カモのクラスが重賞より上か（無敗の誇り）。 */
  graded: boolean;
  /** レースの格が重賞（G3）より上か（伝説の羽ばたき。D373）。 */
  gradedRace: boolean;
  /** G1 か KAMO CUP か。 */
  g1: boolean;
  /** 格上のレースか。 */
  up: boolean;
  /** やる気がふつう以下か（逆境の星。D373 で、ふつうのときも入れた。覚え方の WazaFacts.low は「低い」のまま）。 */
  notHigh: boolean;
  /** それまでの着順（古い順）。 */
  prevPlaces: readonly number[];
}
/** 調子で効くわざの、その場面か。 */
const COND: Partial<Record<Waza, (x: WazaCondContext) => number>> = {
  gyakkyo: (x) => +x.notHigh,
  bankuruwase: (x) => +x.up,
  noroshi: (x) => +lossRunOf(x.prevPlaces, LEARN.lossRun),
  muhai: (x) => +x.graded,
  // 伝説の羽ばたき: G1 で効き、重賞でも半分効く（D373。G1 だけでは、ほとんど効く場面がなかった）
  densetsu: (x) => Math.max(+x.g1, HALF * +x.gradedRace),
};
/** わざ w が調子で効くなら、その場面の判定（調子で効かないわざは null）。 */
export function wazaCondOf(w: Waza): ((x: WazaCondContext) => boolean) | null {
  const f = COND[w];
  return f ? (x) => f(x) > 0 : null;
}
/** 段ごとの、調子で効くわざで上がる調子（前の大舞台・おきあがりの 0.04 と同じ考え方で、まれな段ほど大きい）。 */
const WAZA_COND_UP: Record<WazaRank, number> = { common: 0.03, uncommon: 0.04, rare: 0.05, legend: 0.06 };
/** 新しいわざで上がる調子の合計。 */
export function wazaCondV11(ws: readonly Waza[], x: WazaCondContext): number {
  let v = 0;
  for (const w of ws) v += (COND[w]?.(x) ?? 0) * WAZA_COND_UP[WAZA_RANK[w]] * powerOf(w);
  return v;
}

/** めったに出ないわざ・まぼろしのわざ（効いたときに実況で名前を呼ぶ）。 */
export const isRareWaza = (w: Waza): boolean => WAZA_RANK[w] === 'rare' || WAZA_RANK[w] === 'legend';

/**
 * 記録（わざとくせ「kuse:〇〇」を並べた JSON の字。サーバーの引退の記録）から、カードに載せるわざの名前と段を取り出す。
 * 知らない字は飛ばす（外から来た値なので、型を決めつけずに確かめる）。tx は名前を訳す関数。
 */
export function wazaCardOf(json: string | null, tx: (s: string) => string): { waza: string[]; wazaRank: WazaRank[] } {
  const raw: unknown = JSON.parse(json ?? '[]');
  const ws = Array.isArray(raw) ? raw.filter((w): w is Waza => typeof w === 'string' && w in TABLE) : [];
  return { waza: ws.map((w) => tx(WAZA_NAME[w])), wazaRank: ws.map((w) => WAZA_RANK[w]) };
}
