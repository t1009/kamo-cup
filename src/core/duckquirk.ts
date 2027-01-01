/**
 * カモの性格（12種類。1羽に2つ）の名前と説明（duckrace.ts が長くなったので分けた。ほかのモジュールを読み込まない。D375）。
 */

/** 性格（12種類。1羽に2つ）。レースの走り・実況・調教のひとことに出る。 */
export type Quirk =
  'kuishinbo' | 'nebosuke' | 'oikomi' | 'maigo' | 'majime' | 'makezugirai' | 'ochoshi' | 'sabishigari' | 'medachi' | 'kowagari' | 'nonbiri' | 'kimagure';
export const QUIRKS: readonly Quirk[] = [
  'kuishinbo',
  'nebosuke',
  'oikomi',
  'maigo',
  'majime',
  'makezugirai',
  'ochoshi',
  'sabishigari',
  'medachi',
  'kowagari',
  'nonbiri',
  'kimagure',
];
/** 性格の名前。 */
export const QUIRK_NAME: Record<Quirk, string> = {
  kuishinbo: 'くいしんぼう',
  nebosuke: 'ねぼすけ',
  oikomi: '追いこみ',
  maigo: 'まいご',
  majime: 'まじめ',
  makezugirai: '負けずぎらい',
  ochoshi: 'お調子者',
  sabishigari: '寂しがり',
  medachi: '目立ちたがり',
  kowagari: 'こわがり',
  nonbiri: 'のんびり屋',
  kimagure: '気まぐれ',
};
/** 見えた場面の言葉（D461。読み当てで、性格の名前を出さずに手がかりを見せる。レースの実況と、練習のようすの、どちらで見えても合う言い方）。 */
export const QUIRK_SCENE: Record<Quirk, string> = {
  kuishinbo: 'すきあらば、何か食べていた',
  nebosuke: 'はじめは、まだ眠そうだった',
  oikomi: '終わりほど、元気になった',
  maigo: 'くるくる回って、迷っていた',
  majime: 'いつもどおり、きっちり走った',
  makezugirai: '競り合うと、目の色が変わった',
  ochoshi: '調子がいいと、ノリノリだった',
  sabishigari: 'ひとりだと、元気がなかった',
  medachi: '見物人に、張り切っていた',
  kowagari: 'びくびく、足がすくんでいた',
  nonbiri: '出だしは、いつもマイペース',
  kimagure: '日によって、気分がちがった',
};
/** 性格の説明（名前のうしろのかっこに、中身）。 */
export const QUIRK_LABEL: Record<Quirk, string> = {
  kuishinbo: 'くいしんぼう（水でパンくずに寄り道する。エサは何でも喜ぶ）',
  nebosuke: 'ねぼすけ（スタートで出遅れる。晴れの日は特に）',
  oikomi: '追いこみ（最後の区間で後ろから伸びる）',
  maigo: 'まいご（空で迷うことがある）',
  majime: 'まじめ（ムラが少ない）',
  makezugirai: '負けずぎらい（抜かれると火がついて伸びる）',
  ochoshi: 'お調子者（先頭だと速いが、後ろだとしょげる）',
  sabishigari: '寂しがり（群れの中だと速いが、ひとりだと元気がない）',
  medachi: '目立ちたがり（観客のいる陸で張り切る）',
  kowagari: 'こわがり（風の日と、空へ飛び立つときに足がすくむ）',
  nonbiri: 'のんびり屋（出だしは遅いが、最後に伸びる）',
  kimagure: '気まぐれ（日によって、ごきげんだったり、むっつりだったり）',
};
