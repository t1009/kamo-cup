/**
 * 英語の画面の、名前の案（D454。英語のレビューの「初期名が日本語で、読めない」）。鳥・水辺・食べ物・ようすの、ふつうの言葉だけ。
 */

/** 名前の案（名前は8文字まで）。 */
export const ENGLISH_NAMES: readonly string[] = [
  'Waddles',
  'Puddle',
  'Biscuit',
  'Pebble',
  'Mallow',
  'Dash',
  'Noodle',
  'Pickle',
  'Bubbles',
  'Sprout',
  'Clover',
  'Marble',
  'Splash',
  'Nugget',
  'Ripple',
  'Acorn',
  'Muffin',
  'Breeze',
  'Paddle',
  'Button',
  'Maple',
  'Zoomer',
  'Pepper',
  'Feather',
  'Dumpling',
  'Lagoon',
  'Peanut',
  'Willow',
  'Rocket',
  'Drizzle',
];

/** 名前の案を1つ、数 seed で選ぶ。avoid（もう見せた名前）は、まだ見せていない名前があるかぎり避ける。 */
export function englishName(seed: number, avoid: ReadonlySet<string> = new Set()): string {
  const fresh = ENGLISH_NAMES.filter((name) => !avoid.has(name));
  const list = fresh.length > 0 ? fresh : ENGLISH_NAMES;
  return list[seed % list.length]!;
}
