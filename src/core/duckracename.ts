/**
 * レース名。格ごとに「〇〇」の名前を分けて、名前だけで格が分かり、クラスをまたいで同じ「〇〇」が出ないようにする（決まりの版21。D401）。
 * 版20までの24個の名前（どの格でも同じものを使い回す。D116）は、前の卵と前に残した記録を読むために残す。どれも独自の名前で、実在のレース名は使わない。
 */

import { DERBY_CUP, DERBY_NAME, DERBY_TITLE } from './duckyoung.ts';

/** 名前のある格（L = yosen・G3 = junkessho・G2 = g2・G1 = kessho）。 */
type NamedGrade = 'yosen' | 'junkessho' | 'g2' | 'kessho';
/** レースの格（duckrace.ts の Stage と同じ。読み込むと循環するので、ここに書く）。 */
type Grade = NamedGrade | 'maiden' | 'retired';
/** 名前と後ろの言葉（日本語の名前・英語の名前・後ろの言葉）。 */
type RaceName = readonly [ja: string, en: string, suffix: keyof typeof SUFFIX];

/** 名前の後ろの言葉（日本語・英語）。 */
const SUFFIX = {
  stakes: ['ステークス', 'Stakes'],
  sho: ['賞', 'Prize'],
  kinen: ['記念', 'Memorial'],
  shoten: ['大賞典', 'Classic'],
  taisho: ['大賞', 'Grand Prix'],
} as const;

/** 同じ後ろの言葉をつける名前のまとまり。 */
const named = (suffix: keyof typeof SUFFIX, names: readonly (readonly [string, string])[]): RaceName[] => names.map(([ja, en]) => [ja, en, suffix]);

/** 格ごとのレース名（版21から）。上の格ほど、水辺の小さなものから、空や海の大きなものへ。 */
export const GRADE_RACES: Record<NamedGrade, readonly RaceName[]> = {
  yosen: named('stakes', [
    ['せせらぎ', 'Brook'],
    ['朝もや', 'Morning Mist'],
    ['ひだまり', 'Sunny Spot'],
    ['どんぐり', 'Acorn'],
    ['川べり', 'Riverside'],
    ['つゆ草', 'Dayflower'],
    ['水たまり', 'Puddle'],
    ['あめんぼ', 'Water Strider'],
    ['めだか', 'Minnow'],
    ['水草', 'Pondweed'],
    ['かえる', 'Frog'],
    ['石ころ', 'Pebble'],
  ]),
  junkessho: named('sho', [
    ['さざなみ', 'Ripple'],
    ['はす池', 'Lotus Pond'],
    ['たにし', 'Pond Snail'],
    ['ほたる', 'Firefly'],
    ['風車', 'Windmill'],
    ['いわし雲', 'Mackerel Sky'],
    ['かもめ', 'Seagull'],
    ['かわせみ', 'Kingfisher'],
    ['とんぼ', 'Dragonfly'],
    ['わた雲', 'Fluffy Cloud'],
    ['水車', 'Waterwheel'],
    ['木もれ日', 'Dappled Light'],
  ]),
  g2: [
    ...named('kinen', [
      ['ねぎ畑', 'Leek Field'],
      ['灯台', 'Lighthouse'],
      ['夕やけ', 'Sunset'],
      ['ぼたん雪', 'Snowflake'],
      ['水門', 'Floodgate'],
      ['つり橋', 'Rope Bridge'],
    ]),
    ...named('shoten', [
      ['満月', 'Full Moon'],
      ['花火', 'Fireworks'],
      ['流れ星', 'Shooting Star'],
      ['雪どけ', 'Snowmelt'],
      ['入道雲', 'Thunderhead'],
      ['夜明け', 'Daybreak'],
    ]),
  ],
  kessho: named('taisho', [
    ['天の川', 'Milky Way'],
    ['虹', 'Rainbow'],
    ['大海原', 'Open Sea'],
    ['いなずま', 'Lightning'],
    ['銀世界', 'Silver World'],
    ['黄金', 'Golden'],
    ['オーロラ', 'Aurora'],
    ['日の出', 'Sunrise'],
    ['滝のぼり', 'Waterfall'],
    ['北極星', 'North Star'],
    ['一番星', 'First Star'],
    ['雲海', 'Sea of Clouds'],
  ]),
};

/** 版20までの、レース名の前半（どの格でも同じ24個。D116。日本語・英語）。 */
export const OLD_RACE_PREFIX: readonly (readonly [string, string])[] = [
  ['さざなみ', 'Ripple'],
  ['せせらぎ', 'Brook'],
  ['水辺', 'Waterside'],
  ['青葉', 'Green Leaf'],
  ['朝もや', 'Morning Mist'],
  ['ひだまり', 'Sunny Spot'],
  ['白さぎ', 'Egret'],
  ['かもめ', 'Seagull'],
  ['はす池', 'Lotus Pond'],
  ['どんぐり', 'Acorn'],
  ['夕やけ', 'Sunset'],
  ['川べり', 'Riverside'],
  ['つゆ草', 'Dayflower'],
  ['ねぎ畑', 'Leek Field'],
  ['ぼたん雪', 'Snowflake'],
  ['春風', 'Spring Breeze'],
  ['いわし雲', 'Mackerel Sky'],
  ['水たまり', 'Puddle'],
  ['あめんぼ', 'Water Strider'],
  ['風車', 'Windmill'],
  ['灯台', 'Lighthouse'],
  ['かえで', 'Maple'],
  ['すいれん', 'Water Lily'],
  ['ほたる', 'Firefly'],
];
/** 版20までの、格ごとの後ろの言葉。 */
const OLD_SUFFIX: Record<NamedGrade, keyof typeof SUFFIX> = { yosen: 'stakes', junkessho: 'sho', g2: 'kinen', kessho: 'taisho' };

/** 版21からの名前の番号は、ここから数える（記録に残る番号で、どちらの名前かを見分ける。前の番号は 0〜99）。 */
const GRADE_TITLE_FROM = 1000;
/** 版21の、格の中の k 番目の名前の番号（記録に残す数）。 */
export const gradeTitle = (k: number): number => GRADE_TITLE_FROM + k;

/** KAMO CUP（SG）のレース名（夜21時の組と、10羽そろうたびの組。D215）。 */
const CUP_NAME = 'KAMO CUP';
/** 最後の1戦のレースの名前（記録の cup の番号から。D402）。 */
export const finalName = (cup: number): string => (cup === DERBY_CUP ? DERBY_NAME : CUP_NAME);
/** ファイナルレース（D130。D207 で外した）の記録のレース名の番号。古い記録を読むために残す。 */
export const LAST_RACE_TITLE = -2;

/** 名前のある格か。 */
const isNamed = (stage: Grade): stage is NamedGrade => stage !== 'maiden' && stage !== 'retired';

/** 番号が 0 より小さい、特別なレースの名前（番号がなければ KAMO CUP）。 */
function specialTitle(title: number | undefined, en: boolean): string {
  // 毎晩21時15分のファイナルレース（title が -2。D130。D207 で外したが、古い記録の名前に使う）
  if (title === LAST_RACE_TITLE) return en ? 'Final Race' : 'ファイナルレース';
  if (title === DERBY_TITLE) return DERBY_NAME;
  // 人が足りない夜のメインレース（title が -1。src/core/duckcup.ts の MAIN_TITLE）
  if (title === -1) return en ? 'Main Race' : 'メインレース';
  return CUP_NAME;
}

/**
 * レース名（未勝利戦は名前なし。D116）。
 * @param stage そのレースの格（L = yosen・G3 = junkessho・G2 = g2・G1 = kessho）
 */
export function raceTitle(stage: Grade, title: number | undefined, en = false): string | null {
  if (title === LAST_RACE_TITLE || title === DERBY_TITLE) return specialTitle(title, en);
  if (!isNamed(stage)) return null;
  if (title === undefined || title < 0) return stage === 'kessho' ? specialTitle(title, en) : null;
  const lang = en ? 1 : 0;
  const races = GRADE_RACES[stage];
  const [ja, english, suffix] =
    title >= GRADE_TITLE_FROM ? races[(title - GRADE_TITLE_FROM) % races.length]! : [...OLD_RACE_PREFIX[title % OLD_RACE_PREFIX.length]!, OLD_SUFFIX[stage]];
  return en ? `${english} ${SUFFIX[suffix][lang]}` : `${ja}${SUFFIX[suffix][lang]}`;
}

/** 札の grades（そのレースの格。名前のない未勝利戦は null）に、名前の番号をつける。同じ名前は2度使わない。graded は版21からか。 */
export function pickTitles(grades: readonly (Grade | null)[], next: () => number, graded: boolean): (number | null)[] {
  const used = new Set<string>();
  return grades.map((grade) => {
    if (grade === null) return null;
    const list = graded && isNamed(grade) ? GRADE_RACES[grade] : OLD_RACE_PREFIX;
    // 版20までは、格がちがっても同じ番号を使わない
    const key = (k: number): string => (graded ? `${grade}:${String(k)}` : String(k));
    let k = Math.floor(next() * list.length);
    while (used.has(key(k))) k = (k + 1) % list.length;
    used.add(key(k));
    return graded ? gradeTitle(k) : k;
  });
}
