/**
 * KAMO CUP の効果音の譜面（音の素材ファイルは使わず、ブラウザで合成する。ドット絵と同じく「自分で置いた」データ）。
 * 1音 = [音の高さ（"C5" のような書き方。"-" は休み）, 長さ（秒）]。波の形はファミコン風の矩形波・三角波・ノイズ。
 * 音を直すときは、この表だけを書き換える。
 */

export type Wave = 'square' | 'triangle' | 'noise';

export interface Sfx {
  wave: Wave;
  /** 音量（0〜1。全体の音量に掛ける）。 */
  vol: number;
  notes: [string, number][];
}

export const SFX = {
  /** ボタンを押した。 */
  select: { wave: 'square', vol: 0.25, notes: [['E6', 0.03]] },
  /** 卵をタップした（コツン）。 */
  tap: { wave: 'noise', vol: 0.5, notes: [['C4', 0.05]] },
  /** 卵がかえった。 */
  hatch: {
    wave: 'square',
    vol: 0.35,
    notes: [
      ['C5', 0.07],
      ['E5', 0.07],
      ['G5', 0.07],
      ['C6', 0.18],
    ],
  },
  /** 調教・エサのごほうび。 */
  reward: {
    wave: 'triangle',
    vol: 0.5,
    notes: [
      ['G5', 0.06],
      ['C6', 0.12],
    ],
  },
  /** すねた。 */
  sulk: {
    wave: 'triangle',
    vol: 0.45,
    notes: [
      ['E4', 0.1],
      ['C4', 0.2],
    ],
  },
  /** スタートの合図。 */
  start: {
    wave: 'square',
    vol: 0.3,
    notes: [
      ['C5', 0.12],
      ['-', 0.1],
      ['C5', 0.12],
      ['-', 0.1],
      ['C6', 0.3],
    ],
  },
  /** 実況のひとこと。 */
  talk: {
    wave: 'square',
    vol: 0.12,
    notes: [
      ['A5', 0.025],
      ['D6', 0.025],
    ],
  },
  /** 1着でゴール。 */
  win: {
    wave: 'square',
    vol: 0.3,
    notes: [
      ['G5', 0.1],
      ['G5', 0.1],
      ['G5', 0.1],
      ['E6', 0.35],
      ['-', 0.05],
      ['D6', 0.1],
      ['E6', 0.4],
    ],
  },
  /** 1着以外でゴール。 */
  finish: {
    wave: 'triangle',
    vol: 0.45,
    notes: [
      ['E5', 0.1],
      ['C5', 0.1],
      ['G4', 0.25],
    ],
  },
  /** 勝ち上がり・連続日数が増えた。 */
  levelup: {
    wave: 'square',
    vol: 0.3,
    notes: [
      ['C5', 0.06],
      ['E5', 0.06],
      ['G5', 0.06],
      ['C6', 0.06],
      ['E6', 0.06],
      ['G6', 0.2],
    ],
  },
  /** 自分のカモが障害物で転んだ（D198）。 */
  trip: {
    wave: 'square',
    vol: 0.3,
    notes: [
      ['G4', 0.06],
      ['D4', 0.06],
      ['G3', 0.15],
    ],
  },
  /** エサを食べた（すねたとき以外。D199）。 */
  eat: {
    wave: 'square',
    vol: 0.25,
    notes: [
      ['C5', 0.05],
      ['-', 0.04],
      ['C5', 0.05],
      ['-', 0.04],
      ['E5', 0.08],
    ],
  },
  /** 引退カードができた。 */
  card: {
    wave: 'triangle',
    vol: 0.5,
    notes: [
      ['C6', 0.08],
      ['G5', 0.08],
      ['E6', 0.25],
    ],
  },
} satisfies Record<string, Sfx>;

export type SfxName = keyof typeof SFX;

const NOTE: Record<string, number> = { C: -9, D: -7, E: -5, F: -4, G: -2, A: 0, B: 2 };

/** 音の名前（"A4"、"C#5"）を周波数（Hz）にする。休み・読めないときは 0。A4 = 440Hz。 */
export function noteFreq(name: string): number {
  const m = /^([A-G])(#?)(\d)$/.exec(name);
  if (!m) return 0;
  const semi = NOTE[m[1]!]! + (m[2] ? 1 : 0) + (Number(m[3]) - 4) * 12;
  return 440 * 2 ** (semi / 12);
}

/** 効果音の長さ（秒）。 */
export function sfxLength(s: Sfx): number {
  return s.notes.reduce((a, [, d]) => a + d, 0);
}

// ---------------------------------------------------------------- BGM（音楽）

/**
 * BGM の楽譜。1つの曲は、旋律（矩形波）とベース（三角波）の2つの声。
 * 書き方は「音:長さ」をすき間で並べる（長さは8分音符を1とする。「-」は休み。「|」は小節の区切りで、読みとばす）。
 * どちらの声も、長さの合計を同じにする（ループの長さがそろうように。テストで確かめる）。曲はオリジナル。
 */
export interface Bgm {
  /** 1分あたりの4分音符の数。 */
  tempo: number;
  /** 音量（効果音より小さく）。 */
  vol: number;
  melody: string;
  bass: string;
}

export const BGM = {
  /** 卵・出走前・結果・図鑑（のんびり、ハ長調）。 */
  home: {
    tempo: 104,
    vol: 0.5,
    melody: 'E5:2 G5:2 A5:2 G5:2 | E5:2 D5:2 C5:4 | D5:2 E5:2 G5:2 E5:2 | D5:6 -:2 | E5:2 G5:2 A5:2 C6:2 | B5:2 A5:2 G5:4 | A5:2 G5:2 E5:2 D5:2 | C5:6 -:2',
    bass: 'C3:4 G3:4 | A2:4 E3:4 | F2:4 C3:4 | G2:4 D3:4 | C3:4 G3:4 | E3:4 B2:4 | F2:4 G2:4 | C3:4 G2:4',
  },
  /** レース（速く、はずむ）。 */
  race: {
    tempo: 152,
    vol: 0.45,
    melody:
      'C5:1 C5:1 G5:2 E5:1 G5:1 C6:2 | B5:1 A5:1 G5:2 E5:2 G5:2 | A5:1 A5:1 F5:2 A5:1 C6:1 F5:2 | G5:2 D5:2 G5:2 B5:2 | C6:1 B5:1 A5:2 G5:1 A5:1 G5:2 | E5:2 F5:2 G5:4 | A5:1 G5:1 F5:2 E5:1 F5:1 D5:2 | C5:4 G4:2 C5:2',
    bass: 'C3:1 C4:1 C3:1 C4:1 C3:1 C4:1 C3:1 C4:1 | G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 | F2:1 F3:1 F2:1 F3:1 F2:1 F3:1 F2:1 F3:1 | G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 G2:1 G3:1 | A2:1 A3:1 A2:1 A3:1 A2:1 A3:1 A2:1 A3:1 | C3:1 C4:1 C3:1 C4:1 C3:1 C4:1 C3:1 C4:1 | F2:1 F3:1 F2:1 F3:1 G2:1 G3:1 G2:1 G3:1 | C3:1 C4:1 C3:1 C4:1 C3:2 -:2',
  },
} satisfies Record<string, Bgm>;

export type BgmName = keyof typeof BGM;

/** 楽譜の文字を [音, 長さ] の並びにする。 */
export function parseScore(score: string): [string, number][] {
  return score
    .split(/\s+/)
    .filter((x) => x && x !== '|')
    .map((tok) => {
      const [n, d] = tok.split(':');
      return [n ?? '-', Number(d ?? 1)];
    });
}
