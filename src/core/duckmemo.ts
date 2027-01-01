/**
 * 読みメモ（KAMO CUP）。プレイヤーが「どうすればうまくいくか」を分かるように、これまでに見えた手がかりから
 * 自分のカモの得意をまとめる。使うのは画面に出た情報だけ（調教の手ごたえ・区間ごとの順位・エサの反応・天気ごとの着順）。
 * 隠れた能力そのものは見ない。
 */
import {
  TACTIC_LABEL,
  isFront,
  STATS,
  QUIRKS,
  courseLength,
  SECTIONS,
  SECTION_LABEL,
  WEATHERS,
  WEATHER_LABEL,
  type Course,
  type Entrant,
  type Quirk,
  type RaceOption,
  type Stat,
  type Tactic,
  type RaceResult,
  type Section,
  type Training,
  type Weather,
  TRAINING_LABEL,
  trainedSection,
} from './duckrace.ts';
import { RACES_PER_TRUST, type Plan } from './duckplanrules.ts';
import type { SideClue } from './ducklean.ts';
import { SIX_TACTICS_RULES } from './ducktactic.ts';
import { WAZA50_RULES } from './duckwaza.ts';

export type Grade = '◎' | '○' | '△' | '？';

/** 1レースで見えた手がかり（RaceRecord に入れて持ち歩く）。 */
export interface Clues {
  /** 調教した区間と手ごたえ。 */
  feel?: { section: Section; mark: '◎' | '○' | '△' } | null;
  /** 好物だったエサが結びつく区間（好物でなければ null）。 */
  loveSection?: Section | null;
  /** そのエサが好物だった・きらいだった（版5。D277。エサの札に「好物」「きらい」と出す）。 */
  liked?: 'love' | 'dislike';
  /** 区間の種類ごとの、そのレースの頭数の中での順位（コースにない区間は 0）。 */
  sectionRanks?: number[];
  /** 結果の表のタイムでつけた、区間ごとの順位（画面に出すほう。D460。見立てとわざの覚え方は、前から sectionRanks で決めているので、そのまま）。前の記録にはない。 */
  tableRanks?: number[];
  /** そのレースの頭数（duckfield.ts の raceSize。記録になければ6羽）。 */
  size?: number;
  weather?: Weather;
  place?: number;
  /** 実況が、天気を楽しんでいると言った（その日の天気が得意。D460）。 */
  happy?: true;
  /** このレースの前に、コツの日で「苦手」と教わった区間（D393）。 */
  weak?: Section;
  /** 前か後ろを走ってみて、性格に合ったか（版31。D435）。 */
  ran?: SideClue;
  /** 実況や調教のひとことで見えた性格。 */
  traits?: Quirk[];
  /** 実況で見えた気質（-1 は左の端、+1 は右の端）。 */
  stats?: { stat: Stat; dir: 1 | -1 }[];
}

export interface Memo {
  /** average は、手がかりの点の平均（印より細かい。札どうしをくらべるのに使う。D434）。sure は、手がかりがたまって、◎を言い切ってよいか（△は見ない。D417）。ranks は、最近の区間の順位（古い順。D453）。 */
  sections: Record<Section, { grade: Grade; notes: string[]; ranks: number[]; sure: boolean; average?: number }>;
  weather: Record<Weather, { grade: Grade; places: number[] }>;
  /** 得意かもしれない天気（よい着順の天気のうち、いちばんよい1つ。当たるのは半分ほど。D450）。 */
  likelyWeather?: Weather;
  /** 天気を楽しんでいると実況に言われた日の、天気ごとの数（D460。得意な天気のときだけ言われる）。 */
  happy: Record<Weather, number>;
  /** 見えた性格と、見えた回数（多い順）。 */
  traits: { trait: Quirk; count: number }[];
  /** 気質の手がかりの合計（マイナスは左の端寄り、プラスは右の端寄り、0 は分からない）。 */
  stats: Record<Stat, number>;
  /** 信頼が足りず、区間の印をまだ出せない（D363。合いそうかの代わりに、ふれあうことを知らせる）。 */
  sectionsLocked?: true;
}

const VALUE: Record<Grade, number> = { '◎': 1, '○': 0.5, '△': -0.5, '？': 0 };

/** 調教の手ごたえ（◎・○・△）を、区間の点に直す値。 */
const FEEL_SCORE = { good: 1.5, ok: 0.3, bad: -1.2 } as const;
/** コツの日に「苦手」と教わった区間の点（本当のことなので、手ごたえの△より少し強い）。 */
const TOLD_WEAK_SCORE = -1.5;
/** 好物に大喜びした区間の点（弱い手がかり）。 */
const LOVE_SCORE = 0.5;
/** 区間の順位が上の3分の1なら足し、下の3分の1なら引く点。 */
const RANK_SCORE = 1.2;
/** 調教した区間の順位にかける重み（その日だけ速くなっているので半分）。 */
const TRAINED_WEIGHT = 0.5;
/** 区間の点の平均が、これ以上なら◎、その次の値以上なら○（下は△）。 */
const SECTION_GRADE = { good: 0.7, ok: -0.2 } as const;
/** 着順をそろえる物差しの頭数（羽。頭数の記録がない手がかりもこの頭数とみる）。 */
const BASE_FIELD = 6;
/** 天気ごとの平均の着順（物差しにそろえたもの）が、これ以内なら◎、その次の値以内なら○（下は△）。 */
const WEATHER_GRADE = { good: 2, ok: 4 } as const;
/** 区間の得意・苦手の印をつけるのに要る、手がかりのあったレースの数（1戦では決めない。D194: ネタばれが早すぎた）。 */
const SECTION_MIN_RACES = 2;
/**
 * 区間の◎を「得意」と言い切るのに要る、手がかりのあったレースの数（D417）。
 * ◎の区間が本当にいちばん得意な割合は、7戦分までは 56〜73%、8戦分からは 71〜84%（900羽ずつ）。△は少なくても 8〜9割当たる。
 */
export const SURE_RACES = 8;
/** 区間ごとに見せる手がかりの数（新しいほうから）。 */
const NOTES_MAX = 3;
/** 区間ごとに見せる順位の数（新しいほうから。D453）。 */
export const RANKS_SHOWN = 3;
/** 合いそう度で、天気のメモにかける重み。 */
const WEATHER_WEIGHT = 0.4;
/** 合いそう度で、手がかりのある区間の長さがこれより短く天気も分からなければ「まだ分からない」（m）。 */
const FIT_KNOWN_MIN = 100;
/** 合いそう度がこれ以上なら「合いそう」。 */
const FIT_GOOD = 0.35;
/** 区間の順位で「得意かも」「苦手かも」とする幅（頭数の何分の1か）。 */
const RANK_PART = 3;
/** ふりかえりのひとことの最大の数。 */
const REVIEW_MAX = 4;

/** 信頼のいちばん上（ふれあうを3回で、読みメモが全部読める。D196）。 */
export const TRUST_MAX = 3;
/** 読みメモの中身ごとに、見えるようになる信頼（区間の印 → 天気の印 → 性格と気質）。手がかりの文は信頼 0 から見える。 */
export const TRUST_FOR = { sections: 1, weather: 2, traits: 3 } as const;

/** カモとの信頼（調教「ふれあう」をした数。TRUST_MAX まで。D196）。 */
export function trustOf(races: readonly { training: Training; plan?: Plan }[]): number {
  // 版19（D397）: いっしょに走った数で上がる
  if (races.some((r) => r.plan)) return Math.min(TRUST_MAX, Math.floor(races.length / RACES_PER_TRUST));
  return Math.min(TRUST_MAX, races.filter((r) => r.training === 'fureai').length);
}

/** その区間の、最近の順位（古い順。走らなかったレースは入れない）。 */
const ranksOf = (history: readonly Clues[], s: Section): number[] =>
  history
    .map((h) => (h.tableRanks ?? h.sectionRanks)?.[SECTIONS.indexOf(s)] ?? 0)
    .filter((rank) => rank > 0)
    .slice(-RANKS_SHOWN);
/** 読めた区間だけに、点の平均をつける。 */
const averagePart = (mark: Grade, average: number | null): { average?: number } => (mark === '？' || average === null ? {} : { average });
/** 得意かもしれない天気: 平均の着順 averages がいちばんよい1つ（同じよさで並んだら、まだ決めない）。 */
function likelyOf(averages: ReadonlyMap<Weather, number>): Pick<Memo, 'likelyWeather'> {
  const top = Math.min(...averages.values());
  const [first, second] = WEATHERS.filter((w) => averages.get(w) === top);
  return first && !second ? { likelyWeather: first } : {};
}

/** その天気で、走りながら楽しそうだった日の数（読みメモと、読み当ての手がかり duckclues.ts で使う）。 */
export const happyDays = (days: readonly Clues[], weather: Weather): number => days.filter((day) => day.happy && day.weather === weather).length;

/** 見えた性格と、見えた日の数（よく見えた順。読みメモと、読み当ての手がかりで使う）。 */
export const traitCounts = (days: readonly Clues[]): { trait: Quirk; count: number }[] =>
  QUIRKS.map((trait) => ({ trait, count: days.filter(({ traits }) => traits?.includes(trait)).length }))
    .filter(({ count }) => count > 0)
    .toSorted((a, b) => b.count - a.count);

/**
 * これまでの手がかりから、読みメモを作る。trust（信頼）が低いうちは、印や性格をまだ出さない（手がかりの文は出す。D196）。
 * コツの日に「苦手」と教わった区間（weakNow は、いまから走るレースの前に教わった分）は、信頼がなくても「苦手」と書く（D393。画面で言い切ったことが、メモで「？」のままだった）。
 */
export function readMemo(history: readonly Clues[], trust: number, weakNow?: Section): Memo {
  const score: Record<Section, number[]> = { run: [], swim: [], fly: [] };
  const notes: Record<Section, string[]> = { run: [], swim: [], fly: [] };
  /** 区間ごとの、手がかりのあったレース（何戦目か）。 */
  const races: Record<Section, Set<number>> = { run: new Set(), swim: new Set(), fly: new Set() };
  const told = new Set<Section>();
  const clues = weakNow ? [...history, { weak: weakNow }] : history;
  clues.forEach((h: Clues, k) => {
    const no = `${k + 1}戦目`;
    if (h.weak) {
      // その日に鍛えたら、大きく伸びて苦手ではなくなることが多い（34%は、いちばん得意な区間になる）ので、苦手と言い切らない
      const drilled = h.feel?.section === h.weak;
      if (drilled) told.delete(h.weak);
      else told.add(h.weak);
      notes[h.weak].push(`${no}の前、${SECTION_LABEL[h.weak]}が苦手と${drilled ? '分かり、鍛えた' : '分かった'}`);
    }
    if (h.feel) {
      score[h.feel.section].push(h.feel.mark === '◎' ? FEEL_SCORE.good : h.feel.mark === '○' ? FEEL_SCORE.ok : FEEL_SCORE.bad);
      races[h.feel.section].add(k);
      notes[h.feel.section].push(`${no}の調教の手ごたえ ${h.feel.mark}`);
    }
    if (h.loveSection) {
      // 好物と得意な区間は6割しか結びつかないので、弱い手がかりとして数える
      score[h.loveSection].push(LOVE_SCORE);
      races[h.loveSection].add(k);
      notes[h.loveSection].push(`${no}、好物に大喜び（弱い手がかり）`);
    }
    (h.sectionRanks ?? []).forEach((rank, i) => {
      if (!rank) return;
      const s = SECTIONS[i]!;
      // 調教した区間はその日だけ速くなっているので、半分の重みで数える（自分で自分を補強しないように）
      const trained = h.feel?.section === s;
      const n = h.size ?? BASE_FIELD;
      const v = rankGood(rank, n) ? RANK_SCORE : rankBad(rank, n) ? -RANK_SCORE : 0;
      score[s].push(trained ? v * TRAINED_WEIGHT : v);
      races[s].add(k);
      notes[s].push(`${no}、${SECTION_LABEL[s]}の区間は${n}羽中${h.tableRanks?.[i] ?? rank}番目${trained ? '（調教した区間）' : ''}`);
    });
  });
  /** 区間の点の平均（手がかりがなければ null）。 */
  const averageOf = (s: Section): number | null => {
    const xs = told.has(s) ? [...score[s], TOLD_WEAK_SCORE] : score[s];
    return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null;
  };
  const grade = (s: Section): Grade => {
    const avg = averageOf(s);
    if (avg === null || races[s].size < SECTION_MIN_RACES || trust < TRUST_FOR.sections) return told.has(s) ? '△' : '？';
    return avg >= SECTION_GRADE.good ? '◎' : avg >= SECTION_GRADE.ok ? '○' : '△';
  };
  const weather = {} as Memo['weather'];
  const averages = new Map<Weather, number>();
  for (const w of WEATHERS) {
    // 印は、着順を6羽のレースの物差しにそろえて決める（8羽・10羽のレースの5着は、6羽の5着ほど悪くない。D136）。見せる着順はそのまま
    const runs = history.filter((h) => h.weather === w && h.place);
    const places = runs.map((h) => h.place!);
    const scaled = runs.map((h) => (h.size && h.size > 1 ? 1 + ((h.place! - 1) * (BASE_FIELD - 1)) / (h.size - 1) : h.place!));
    const avg = scaled.length ? scaled.reduce((a, b) => a + b, 0) / scaled.length : 0;
    // 天気は1戦では決めない（運の1戦で外れると、メモそのものが信用されなくなる）
    weather[w] = {
      grade: places.length < 2 || trust < TRUST_FOR.weather ? '？' : avg <= WEATHER_GRADE.good ? '◎' : avg <= WEATHER_GRADE.ok ? '○' : '△',
      places,
    };
    if (weather[w].grade === '◎') averages.set(w, avg);
  }
  const sections = {} as Memo['sections'];
  for (const s of SECTIONS) {
    const [mark, average] = [grade(s), averageOf(s)];
    sections[s] = {
      grade: mark,
      notes: notes[s].slice(-NOTES_MAX),
      ranks: ranksOf(history, s),
      sure: races[s].size >= SURE_RACES,
      ...averagePart(mark, average),
    };
  }
  const deep = trust >= TRUST_FOR.traits;
  const traits = deep ? traitCounts(history) : [];
  const stats = Object.fromEntries(STATS.map((s) => [s, 0])) as Record<Stat, number>;
  if (deep) for (const h of history) for (const x of h.stats ?? []) stats[x.stat] += x.dir;
  return {
    sections,
    weather,
    ...likelyOf(averages),
    happy: Object.fromEntries(WEATHERS.map((w) => [w, happyDays(history, w)])) as Memo['happy'],
    traits,
    stats,
    ...(trust < TRUST_FOR.sections ? { sectionsLocked: true as const } : {}),
  };
}

export interface Fit {
  label: '合いそう' | 'ふつう' | '合わなさそう' | 'まだ分からない';
  mark: '◎' | '○' | '△' | '？';
  why: string;
}

/** 追い込みをすすめる前に行くカモの数。 */
const FAST_PACE_FRONT = 3;
/** 最後の区間が陸なら差しをすすめる決まりの版（D375。版11）。 */
const LAND_ADVICE_RULES = WAZA50_RULES;

/**
 * 作戦の目安（トーナメント）。出走表のほかのカモの先行の数と、読みメモで見えた性格から。
 * 先行が多いと競り合ってばてるので差し、先行がいなければ先行、1羽なら性格しだい。
 * 版3（D234）は、前に行くカモ（大逃げ・逃げ・先行）の数で: 3羽以上は追い込み、2羽は差し、1羽は先行（好位差し）、いなければ逃げ。
 * 版11（D375）は、最後の区間 lastKind が陸なら、3羽未満でも差し。
 */
export function tacticAdvice(field: Entrant[], memo: Memo, rules = 2, lastKind?: Section): { pick: Tactic; text: string } {
  const seen = new Set(memo.traits.map((t) => t.trait));
  if (rules >= SIX_TACTICS_RULES) {
    const front = field.filter((e) => !e.isPlayer && isFront(e.tactic)).length;
    if (front >= FAST_PACE_FRONT) return { pick: 'oikomi', text: `前に行くカモが${front}羽。ペースが速くなって前がばてそうなので、「追い込み」が届きそう` };
    // 版11（D375）: 最後が陸のコースは、前に行くカモが少なくても差しが届く（D327。陸は脚を使って差せる。前に行く作戦の勝ちは差しの半分ほど）
    if (rules >= LAND_ADVICE_RULES && lastKind === 'run') return { pick: 'sashi', text: '最後が陸。前に行くカモはばてやすく、後ろから「差し」が届きそう' };
    if (front === 2) return { pick: 'sashi', text: '前に行くカモが2羽。前で競り合いそうなので、「差し」が届きそう' };
    if (front === 0) {
      if (seen.has('nonbiri')) return { pick: 'jizai', text: '前に行くカモはいないが、のんびり屋はスタートが遅い。「自在」が無難' };
      return { pick: 'nige', text: '前に行くカモがいない。「逃げ」で先頭に立てば、だれにも競られずに残れそう' };
    }
    if (seen.has('oikomi')) return { pick: 'sashi', text: '前に行くカモは1羽。追いこみの性格が見えているので「差し」が合いそう' };
    return { pick: 'senko', text: '前に行くカモは1羽。そのすぐ後ろにつける「先行」なら、直線で抜け出せそう' };
  }
  const others = field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
  if (others >= 2) return { pick: 'sashi', text: `ほかに先行が${others}羽。前で競り合ってばてそうなので、「差し」が届きそう` };
  if (others === 0) {
    if (seen.has('nonbiri')) return { pick: 'jizai', text: '先行がいないが、のんびり屋はスタートが遅い。「自在」が無難' };
    return { pick: 'senko', text: 'ほかに先行がいない。「先行」で前に出れば、競り合わずに押し切れそう' };
  }
  if (seen.has('oikomi')) return { pick: 'sashi', text: '先行は1羽。追いこみの性格が見えているので「差し」が合いそう' };
  return { pick: 'senko', text: '先行は1羽だけ。差しが届くほどペースは上がらないので、並んで「先行」が合いそう' };
}

/** 合いそう度の理由のうち、区間の長さの話（いちばん長い区間と、そのメモ。2つ並べば両方。D390）。 */
function lengthWhy(memo: Memo, course: Course): string {
  const top = [...new Set(longestSections(course))]; // 陸・水・陸・水のように、同じ区間が2度出るコースもある
  if (top.length === SECTIONS.length) return '3つの区間が同じ長さ';
  const named = top.map((kind) => `${SECTION_LABEL[kind]}（メモ ${memo.sections[kind].grade}）`).join('と');
  return top.length === 1 ? `いちばん長いのは${named}` : `${named}が同じ長さ`;
}

/** 天気のメモの分の、合いそう度（まだ分からなければ 0）。 */
export function weatherFit(memo: Memo, weather: Weather): number {
  const { grade } = memo.weather[weather];
  return grade === '？' ? 0 : VALUE[grade] * WEATHER_WEIGHT;
}

/** 読みメモから見た、レースの合いそう度（区間の長さで重みをつける）。 */
export function optionFit(memo: Memo, o: RaceOption): Fit {
  let known = 0;
  let sum = 0;
  for (const g of o.course.segments) {
    const gr = memo.sections[g.kind].grade;
    if (gr === '？') continue;
    known += g.len;
    sum += VALUE[gr] * g.len;
  }
  const w = memo.weather[o.weather].grade;
  if (known < FIT_KNOWN_MIN && w === '？')
    return { label: 'まだ分からない', mark: '？', why: memo.sectionsLocked ? 'ふれあうで信頼を1にすると出る' : 'まだ手がかりが少ない' };
  const v = (known ? sum / known : 0) * (known / courseLength(o.course)) + weatherFit(memo, o.weather);
  const why = `${lengthWhy(memo, o.course)}、${WEATHER_LABEL[o.weather]}（メモ ${w}）`;
  if (v >= FIT_GOOD) return { label: '合いそう', mark: '◎', why };
  if (v >= 0) return { label: 'ふつう', mark: '○', why };
  return { label: '合わなさそう', mark: '△', why };
}

/** いちばん長い区間（同じ長さで並べば、並ぶ区間を全部。コースの順）。 */
function longestSections(course: Course): Section[] {
  const max = Math.max(...course.segments.map((g) => g.len));
  return course.segments.filter((g) => g.len === max).map((g) => g.kind);
}

/** コースでいちばん長い区間（調教のおすすめ。当日の効果は区間の長さに比例して効く）。同じ長さで並ぶときは null。 */
export function recommendedTraining(course: Course): Section | null {
  const top = longestSections(course);
  return top.length === 1 ? top[0]! : null;
}

/** 区間の順位が「得意かも」の側か（上から3分の1。6羽なら2番目まで）。 */
export const rankGood = (rank: number, n: number): boolean => rank <= Math.ceil(n / RANK_PART);
/** 区間の順位が「苦手かも」の側か（下から3分の1。6羽なら5番目から）。 */
export const rankBad = (rank: number, n: number): boolean => rank > n - Math.ceil(n / RANK_PART);

/** 区間の種類ごとの、そのカモの順位（そのレースの頭数の中で。コースにない区間は 0）。 */
export function sectionRanks(result: Pick<RaceResult, 'splits'>, me: number, course: Pick<Course, 'segments'>): number[] {
  return SECTIONS.map((s, i) => {
    if (!course.segments.some((g) => g.kind === s)) return 0;
    const mine = result.splits[me]![i]!;
    return 1 + result.splits.filter((x, j) => j !== me && x[i]! < mine).length;
  });
}

/** 画面に出す、区間ごとの順位: 結果の表のタイムでつける（表がない古いレースは、丸めたタイムで。D460。「メモの順位が、表と合わない」）。 */
export function shownRanks({ splits, table }: Partial<Pick<RaceResult, 'splits' | 'table'>>, me: number, course: Pick<Course, 'segments'>): number[] {
  return sectionRanks({ splits: table?.[me] ? table : splits! }, me, course);
}

/** 決め手とみなす区間の順位（この順位まで）。 */
export const KEY_GOOD_RANK = 3;

/**
 * 決め手の区間: 区間の順位（陸・水・空の順。コースにない区間は 0）で、いちばんよかった区間（同じ順位なら前の区間）。KEY_GOOD_RANK 位より下ならなし。
 * 結果の画面の行（raceKeyLine）と、動画のカモを探す道具（scripts/story-plan.ts の1戦目の手がかり）が同じものを使う（前は道具に書き写していた。6回目のレビュー）。
 */
export function keySection(ranks: readonly number[]): Section | undefined {
  let best: Section | undefined;
  let bestRank = KEY_GOOD_RANK + 1;
  for (const [i, s] of SECTIONS.entries()) {
    const r = ranks[i] ?? 0;
    if (r > 0 && r < bestRank) [best, bestRank] = [s, r];
  }
  return best;
}

/** 区間の順位（コースにない区間は 0）から、いちばん遅かった区間（同じ順位なら前の区間。どの区間もなければ undefined）。 */
export function worstSection(ranks: readonly number[]): Section | undefined {
  const rank = Math.max(...ranks);
  return rank > 0 ? SECTIONS[ranks.indexOf(rank)] : undefined;
}

/**
 * 結果の画面の「決め手」の1行（D315。辛口レビューの「選んだことが効いたのか、負けた理由が見えない」）。
 * いちばん良かった区間（KEY_GOOD_RANK 位まで）を決め手、いちばん悪かった区間（頭数の半分より下）を足りなかった区間として書く。
 * 調教した区間が決め手なら「〇〇が効いた」。どちらもなければ空（中くらいばかりのときに文を足さない）。
 * @param size 出走した頭数
 * @param place 着順（1着が 1）。1着でなければ「決め手」と言わず「よかったのは」（D330。負けたのに「決め手」は、うそに聞こえる）
 */
export function raceKeyLine(
  result: Pick<RaceResult, 'splits'> & Partial<Pick<RaceResult, 'table'>>,
  me: number,
  course: Pick<Course, 'segments'>,
  training: Training | null,
  size: number,
  place?: number,
): string {
  const ranks = shownRanks(result, me, course);
  const worst = worstSection(ranks);
  if (!worst) return '';
  const key = keySection(ranks);
  const worstRank = ranks[SECTIONS.indexOf(worst)] ?? 0;
  const parts: string[] = [];
  if (key) {
    parts.push(`${place === undefined || place === 1 ? '決め手は' : 'よかったのは'}${SECTION_LABEL[key]}の区間（${ranks[SECTIONS.indexOf(key)]}位）`);
    if (training && trainedSection(training) === key) parts.push(`${TRAINING_LABEL[training]}が効いた`);
  }
  // 区間が1つだけのコースで、決め手と同じ区間なら書かない（頭数が少ないとき）
  if (worstRank > size / 2 && (worst !== key || !parts.length)) parts.push(`足りなかったのは${SECTION_LABEL[worst]}の区間（${worstRank}位）`);
  return parts.join('。');
}

/**
 * 区間の順位の1行（例: 「陸 3位・水 2位」。コースにない区間の 0 は書かない）。gap は区間の名前と順位のあいだ
 * （ふりかえりは空白、動画の札（video/s4.ts）は空白なし。同じものを使う。6回目のレビュー）。
 */
export const ranksText = (ranks: readonly number[], gap = ' '): string =>
  SECTIONS.flatMap((s, i) => (ranks[i] ? [`${SECTION_LABEL[s]}${gap}${String(ranks[i])}位`] : [])).join('・');

/** 作戦を忘れたカモが、かわりに走った作戦（忘れていなければ undefined。版10までは自在。D231・D375）。 */
export function ranInstead(result: Pick<RaceResult, 'forgot' | 'forgotAs'>, me: number): Tactic | undefined {
  const at = result.forgot?.indexOf(me) ?? -1;
  return at === -1 ? undefined : (result.forgotAs?.[at] ?? 'jizai');
}

/**
 * レースのふりかえり（クマとキツネのひとこと）。見えた事実だけを短く書く（D201: 「得意かも」「苦手かも」の読みはプレイヤーにまかせる）。
 * 区間の順位は1行にまとめる。調教のヒント（いちばん長い区間）は残す。天気は結果の画面の札で分かるので書かない。
 */
export function raceReview(field: readonly Entrant[], result: RaceResult, me: number, course: Course, _weather: Weather, training: Training | null): string[] {
  const trained = training ? trainedSection(training) : null;
  const ranks = shownRanks(result, me, course);
  const lines: string[] = [];
  const parts = ranksText(ranks);
  if (parts) lines.push(`区間の順位：${parts}（${field.length}羽中）`);
  // 作戦を忘れて自在で走った（D231。賢さを読む手がかり）。版11からは、性格に合う作戦で走る（D375。性格の手がかりにもなる）
  const plan = field[me]?.tactic;
  const instead = ranInstead(result, me);
  if (instead && plan && plan !== 'jizai')
    lines.push(`作戦（${TACTIC_LABEL[plan]}）を忘れて、${TACTIC_LABEL[instead]}で走った（${result.forgotAs?.length ? '賢さと性格' : '賢さ'}の手がかり）`);
  if (trained) {
    const len = course.segments.filter((g) => g.kind === trained).reduce((a, g) => a + g.len, 0);
    const longest = recommendedTraining(course);
    if (longest && trained !== longest)
      lines.push(`調教した${SECTION_LABEL[trained]}は${len}m。いちばん長い${SECTION_LABEL[longest]}を調教すると、もっと効いたかも`);
  }
  return lines.slice(0, REVIEW_MAX);
}
