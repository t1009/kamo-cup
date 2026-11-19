/**
 * 読みメモ（KAMO CUP）。プレイヤーが「どうすればうまくいくか」を分かるように、これまでに見えた手がかりから
 * 自分のカモの得意をまとめる。使うのは画面に出た情報だけ（調教の手ごたえ・区間ごとの順位・エサの反応・天気ごとの着順）。
 * 隠れた能力そのものは見ない。
 */
import {
  STATS,
  QUIRKS,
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
  type Weather,
} from './duckrace.ts';

export type Grade = '◎' | '○' | '△' | '？';

/** 1レースで見えた手がかり（RaceRecord に入れて持ち歩く）。 */
export interface Clues {
  /** 調教した区間と手ごたえ。 */
  feel?: { section: Section; mark: '◎' | '○' | '△' } | null;
  /** 好物だったエサが結びつく区間（好物でなければ null）。 */
  loveSection?: Section | null;
  /** 区間の種類ごとの、そのレースの頭数の中での順位（コースにない区間は 0）。 */
  sectionRanks?: number[];
  /** そのレースの頭数（重賞は8羽・G1 は10羽。D126。記録になければ6羽）。 */
  size?: number;
  weather?: Weather;
  place?: number;
  /** 実況や調教のひとことで見えた性格。 */
  traits?: Quirk[];
  /** 実況で見えた気質（-1 は左の端、+1 は右の端）。 */
  stats?: Array<{ stat: Stat; dir: 1 | -1 }>;
}

export interface Memo {
  sections: Record<Section, { grade: Grade; notes: string[] }>;
  weather: Record<Weather, { grade: Grade; places: number[] }>;
  /** 見えた性格と、見えた回数（多い順）。 */
  traits: Array<{ trait: Quirk; count: number }>;
  /** 気質の手がかりの合計（マイナスは左の端寄り、プラスは右の端寄り、0 は分からない）。 */
  stats: Record<Stat, number>;
}

const VALUE: Record<Grade, number> = { '◎': 1, '○': 0.5, '△': -0.5, '？': 0 };

/** これまでの手がかりから、読みメモを作る。 */
export function readMemo(history: readonly Clues[]): Memo {
  const score: Record<Section, number[]> = { run: [], swim: [], fly: [] };
  const notes: Record<Section, string[]> = { run: [], swim: [], fly: [] };
  history.forEach((h, k) => {
    const no = `${k + 1}戦目`;
    if (h.feel) {
      score[h.feel.section].push(h.feel.mark === '◎' ? 1.5 : h.feel.mark === '○' ? 0.3 : -1.2);
      notes[h.feel.section].push(`${no}の調教の手ごたえ ${h.feel.mark}`);
    }
    if (h.loveSection) {
      // 好物と得意な区間は6割しか結びつかないので、弱い手がかりとして数える
      score[h.loveSection].push(0.5);
      notes[h.loveSection].push(`${no}、好物に大喜び（弱い手がかり）`);
    }
    (h.sectionRanks ?? []).forEach((rank, i) => {
      if (!rank) return;
      const s = SECTIONS[i]!;
      // 調教した区間はその日だけ速くなっているので、半分の重みで数える（自分で自分を補強しないように）
      const trained = h.feel?.section === s;
      const n = h.size ?? 6;
      const v = rankGood(rank, n) ? 1.2 : rankBad(rank, n) ? -1.2 : 0;
      score[s].push(trained ? v * 0.5 : v);
      notes[s].push(`${no}、${SECTION_LABEL[s]}の区間は${n}羽中${rank}番目${trained ? '（調教した区間）' : ''}`);
    });
  });
  const grade = (xs: number[]): Grade => {
    if (!xs.length) return '？';
    const avg = xs.reduce((a, b) => a + b, 0) / xs.length;
    return avg >= 0.7 ? '◎' : avg >= -0.2 ? '○' : '△';
  };
  const weather = {} as Memo['weather'];
  for (const w of WEATHERS) {
    // 印は、着順を6羽のレースの物差しにそろえて決める（8羽・10羽のレースの5着は、6羽の5着ほど悪くない。D136）。見せる着順はそのまま
    const runs = history.filter((h) => h.weather === w && h.place);
    const places = runs.map((h) => h.place!);
    const scaled = runs.map((h) => (h.size && h.size > 1 ? 1 + ((h.place! - 1) * 5) / (h.size - 1) : h.place!));
    const avg = scaled.length ? scaled.reduce((a, b) => a + b, 0) / scaled.length : 0;
    // 天気は1戦では決めない（運の1戦で外れると、メモそのものが信用されなくなる）
    weather[w] = { grade: places.length < 2 ? '？' : avg <= 2 ? '◎' : avg <= 4 ? '○' : '△', places };
  }
  const sections = {} as Memo['sections'];
  for (const s of SECTIONS) sections[s] = { grade: grade(score[s]), notes: notes[s].slice(-3) };
  const counts = new Map<Quirk, number>();
  for (const h of history) for (const q of h.traits ?? []) counts.set(q, (counts.get(q) ?? 0) + 1);
  const traits = QUIRKS.filter((q) => counts.has(q))
    .map((q) => ({ trait: q, count: counts.get(q)! }))
    .sort((a, b) => b.count - a.count);
  const stats = Object.fromEntries(STATS.map((s) => [s, 0])) as Record<Stat, number>;
  for (const h of history) for (const x of h.stats ?? []) stats[x.stat] += x.dir;
  return { sections, weather, traits, stats };
}

export type Fit = { label: '合いそう' | 'ふつう' | '合わなさそう' | 'まだ分からない'; mark: '◎' | '○' | '△' | '？'; why: string };

/**
 * 作戦の目安（トーナメント）。出走表のほかのカモの先行の数と、読みメモで見えた性格から。
 * 先行が多いと競り合ってばてるので差し、先行がいなければ先行、1羽なら性格しだい。
 */
export function tacticAdvice(field: Entrant[], memo: Memo): { pick: Tactic; text: string } {
  const others = field.filter((e) => !e.isPlayer && e.tactic === 'senko').length;
  const seen = new Set(memo.traits.map((t) => t.trait));
  if (others >= 2) return { pick: 'sashi', text: `ほかに先行が${others}羽。前で競り合ってばてそうなので、「差し」が届きそう` };
  if (others === 0) {
    if (seen.has('nonbiri')) return { pick: 'jizai', text: '先行がいないが、のんびり屋はスタートが遅い。「自在」が無難' };
    return { pick: 'senko', text: 'ほかに先行がいない。「先行」で前に出れば、競り合わずに押し切れそう' };
  }
  if (seen.has('oikomi')) return { pick: 'sashi', text: '先行は1羽。追いこみの性格が見えているので「差し」が合いそう' };
  return { pick: 'senko', text: '先行は1羽だけ。差しが届くほどペースは上がらないので、並んで「先行」が合いそう' };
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
  const weatherBonus = w === '？' ? 0 : VALUE[w] * 0.4;
  if (known < 100 && w === '？') return { label: 'まだ分からない', mark: '？', why: 'まだ手がかりが少ない' };
  const v = (known ? sum / known : 0) * (known / 300) + weatherBonus;
  const longest = recommendedTraining(o.course);
  const why = `${longest ? `いちばん長いのは${SECTION_LABEL[longest]}（メモ ${memo.sections[longest].grade}）` : '3つの区間が同じ長さ'}、${WEATHER_LABEL[o.weather]}（メモ ${w}）`;
  if (v >= 0.35) return { label: '合いそう', mark: '◎', why };
  if (v >= 0) return { label: 'ふつう', mark: '○', why };
  return { label: '合わなさそう', mark: '△', why };
}

/** コースでいちばん長い区間（調教のおすすめ。当日の効果は区間の長さに比例して効く）。同じ長さで並ぶときは null。 */
export function recommendedTraining(course: Course): Section | null {
  const max = Math.max(...course.segments.map((g) => g.len));
  const top = course.segments.filter((g) => g.len === max);
  return top.length === 1 ? top[0]!.kind : null;
}

/** 区間の順位が「得意かも」の側か（上から3分の1。6羽なら2番目まで）。 */
export const rankGood = (rank: number, n: number): boolean => rank <= Math.ceil(n / 3);
/** 区間の順位が「苦手かも」の側か（下から3分の1。6羽なら5番目から）。 */
export const rankBad = (rank: number, n: number): boolean => rank > n - Math.ceil(n / 3);

/** 区間の種類ごとの、そのカモの順位（そのレースの頭数の中で。コースにない区間は 0）。 */
export function sectionRanks(result: RaceResult, me: number, course: Course): number[] {
  return SECTIONS.map((s, i) => {
    if (!course.segments.some((g) => g.kind === s)) return 0;
    const mine = result.splits[me]![i]!;
    return 1 + result.splits.filter((x, j) => j !== me && x[i]! < mine).length;
  });
}

/** レースのふりかえり（クマとキツネのひとこと）。結果から読めることを言葉にする。 */
export function raceReview(
  field: readonly Entrant[],
  result: RaceResult,
  me: number,
  course: Course,
  weather: Weather,
  trained: Section | 'rest' | null,
): string[] {
  const ranks = sectionRanks(result, me, course);
  const lines: string[] = [];
  const place = result.order.indexOf(me) + 1;
  SECTIONS.forEach((s, i) => {
    const r = ranks[i]!;
    if (!r) return;
    const n = field.length;
    if (rankGood(r, n)) lines.push(`${SECTION_LABEL[s]}の区間は${n}羽中${r}番目の速さ。${SECTION_LABEL[s]}が得意かも`);
    else if (rankBad(r, n)) lines.push(`${SECTION_LABEL[s]}の区間は${n}羽中${r}番目。${SECTION_LABEL[s]}は苦手かも`);
  });
  if (trained && trained !== 'rest') {
    const len = course.segments.filter((g) => g.kind === trained).reduce((a, g) => a + g.len, 0);
    const longest = recommendedTraining(course);
    if (longest && trained !== longest)
      lines.push(`調教した${SECTION_LABEL[trained]}は${len}m。いちばん長い${SECTION_LABEL[longest]}を調教すると、もっと効いたかも`);
  }
  if (place <= 2) lines.push(`${WEATHER_LABEL[weather]}の日に${place}着。${WEATHER_LABEL[weather]}の日は得意かも`);
  void field;
  return lines.slice(0, 4);
}
