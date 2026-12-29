/**
 * 「競走ガモに生まれたら」（D430）の映像: 卵 → 誕生 → 子どものころ → 初戦 → 日々 → 大一番 → 引退とその後 → 約〇羽に1羽、を約30秒で見せる。
 * 時刻を渡すと、その1コマを画素の板に描く（画面は、これをくり返し呼ぶ）。
 */
import type { RaceRecord } from '../core/duckrace.ts';
import { bigRaceOf, replay, troubleOf, type Life } from '../core/life.ts';
import { lifeRaceName, storyOf, type Story } from '../core/lifestory.ts';
import type { TurnOutcome } from '../core/duckturn.ts';
import { SPRITES } from '../generated/art.ts';
import type { Frame } from '../web/duck/look.ts';
import { drawBird } from './bird.ts';
import { drawBand, drawCells, drawPond, drawTell, FILM_H_MAX, FILM_W, headline, shiftOf, type Mood } from './life-scene.ts';
import { drawRace } from './life-race.ts';
import { Raster } from './raster.ts';
import { textWidth } from './text.ts';

/** ページと映像の題。 */
export const LIFE_TITLE = '競走ガモに生まれたら';

/** 場面の始まり（秒）。end は、映像の終わり。 */
export const FILM_AT = { egg: 0, born: 2.4, child: 5, debut: 8, days: 13, big: 19.6, after: 25, reveal: 28.2, end: 31 } as const;

/** 映像の材料（一生・話・位置の記録つきで走らせ直した2レース）。 */
export interface LifeFilm {
  life: Life;
  story: Story;
  debut: TurnOutcome;
  big: TurnOutcome;
  bigAt: number;
}

/** 一生から、映像の材料をそろえる。 */
export function filmOf(life: Life): LifeFilm {
  const bigAt = bigRaceOf(life);
  return { life, story: storyOf(life), debut: replay(life, 0), big: replay(life, bigAt), bigAt };
}

/** 1つの場面の、いまのようす。 */
interface Moment {
  film: LifeFilm;
  /** 場面が始まってからの秒と、場面全体を 1 としたどこか。 */
  seconds: number;
  part: number;
  /** 足ぶみの拍（0 か 1）。 */
  beat: number;
}

/** 卵がゆれて、ひびが入る。 */
function drawEgg(r: Raster, { seconds }: Moment): void {
  drawPond(r, 0, 'night');
  const egg = SPRITES.tamago!;
  const shake = seconds > 1.2 ? [-4, 4][Math.floor(seconds * 14) % 2]! : 0;
  const drop = shiftOf(r);
  r.sprite(egg, Math.round((r.w - egg.rows[0]!.length * 8) / 2) + shake, 440 + drop - egg.rows.length * 8, 8);
  if (seconds > 1.7) for (let k = 0; k < 5; k++) r.rect(148 + k * 14 + shake, 380 + drop + (k % 2) * 10, 14, 4, 'ink');
  headline(r, LIFE_TITLE, Math.max(20, 60 + Math.round(drop / 2)), 'yellow', [2]);
  drawTell(r, ['ある朝、池のそばに', '卵がひとつ。']);
}

/** 大きな名前と、生まれたカモ。 */
function drawBorn(r: Raster, { film, seconds, beat }: Moment): void {
  const { career } = film.life;
  const drop = shiftOf(r);
  if (seconds < 0.15) {
    r.rect(0, 0, r.w, r.h, 'cream');
    return;
  }
  drawPond(r, 0, 'day');
  drawBird(r, { look: career.look, frame: beat ? 'joy' : 'smile' }, 132, 356 + drop - beat * 6, 6);
  for (let k = 0; k < 12; k++) {
    const angle = k * 0.52;
    r.rect(Math.round(180 + Math.cos(angle) * seconds * 90), Math.round(400 + drop + Math.sin(angle) * seconds * 70), 6, 6, k % 2 ? 'cream' : 'white');
  }
  const top = 110 + Math.round(drop / 2);
  headline(r, career.name, top + 4, 'sea', [5, 4, 3, 2]);
  headline(r, career.name, top, 'white', [5, 4, 3, 2]);
  headline(r, '誕生', top + 98, 'sea', [2]);
  headline(r, '誕生', top + 96, 'white', [2]);
  drawTell(r, [`${career.name}は、`, 'カモに生まれた。']);
}

/** 親とひなの列と、列からはずれた自分。 */
function drawChild(r: Raster, { film, seconds, beat }: Moment): void {
  const drop = shiftOf(r);
  drawPond(r, Math.round(seconds * 40), 'day');
  drawBand(r, '子どものころ');
  const swim = (k: number): Frame => ((beat + k) % 2 ? 'swim1' : 'swim2');
  drawBird(r, { look: 0, frame: swim(0) }, 250 - seconds * 12, 300 + drop, 5);
  for (let k = 0; k < 3; k++) drawBird(r, { look: 0, frame: swim(k) }, 200 - k * 40 - seconds * 12, 340 + drop, 2);
  drawBird(r, { look: film.life.career.look, frame: beat ? 'run1' : 'run2' }, 40 + seconds * 60, 420 + drop, 5);
  drawTell(r, film.story.child);
}

/** 初戦（本物の位置で）。 */
function drawDebut(r: Raster, { film, part }: Moment): void {
  const [first] = film.life.career.races;
  drawRace(r, { turn: film.debut, from: 0.35, head: '1戦目', name: lifeRaceName(first!), tell: ['はじめてのレース。', 'もちろん、本気。'] }, part);
}

/** 走りつづける日々に流れる、時間と季節。 */
const DAY_MOODS: readonly Mood[] = ['day', 'dusk', 'snow', 'day', 'night', 'day'];

/** 走りつづける日々（季節が流れ、着順のマスがたまる。大一番だけは伏せる）。 */
function drawDays(r: Raster, { film, part }: Moment): void {
  const { career } = film.life;
  const at = Math.min(career.races.length - 1, Math.floor(part * career.races.length));
  drawPond(r, Math.round(part * 2600), DAY_MOODS[Math.min(DAY_MOODS.length - 1, Math.floor(part * DAY_MOODS.length))]!);
  drawBand(r, `${career.name}の日々`);
  drawCells(r, career.races.slice(0, at + 1), { x: 14, y: 48, width: 44, height: 44, perRow: 7, hidden: film.bigAt });
  const step = Math.floor(part * 60) % 2;
  drawBird(r, { look: career.look, frame: step ? 'run1' : 'run2' }, 116, 372 + shiftOf(r) - step * 4, 8);
  const race = career.races[at]!;
  if (at === film.bigAt) {
    drawTell(r, [lifeRaceName(race), 'この日のことは、あとで。'], 'rose');
    return;
  }
  const trouble = troubleOf(film.life, at);
  drawTell(
    r,
    [lifeRaceName(race), ...(trouble === undefined ? [] : [`${trouble}。`]), `${String(at + 1)}戦目 ${String(race.place)}着`],
    race.place === 1 ? 'yellow' : 'cream',
  );
}

/** 大一番の語り（初戦のほうがよい着順だったときは、「いちばん」と言わない）。 */
export function bigTell(races: readonly RaceRecord[], bigAt: number): readonly string[] {
  const { place } = races[bigAt]!;
  if (races[0]!.place < place) return ['あの初戦の走りを、', 'もう一度。'];
  return place === 1 ? ['一生でいちばんの、', '大一番。'] : ['一生でいちばん、', 'がんばった日。'];
}

/** 一生でいちばんの見せ場（本物の位置で）。 */
function drawBig(r: Raster, { film, part }: Moment): void {
  const { races } = film.life.career;
  const race = races[film.bigAt]!;
  drawRace(r, { turn: film.big, from: 0.4, head: `${String(film.bigAt + 1)}戦目`, name: lifeRaceName(race), tell: bigTell(races, film.bigAt) }, part);
}

/** 引退と、その後。 */
function drawAfter(r: Raster, { film, seconds, beat }: Moment): void {
  const { career } = film.life;
  drawPond(r, 0, 'dusk');
  drawBand(r, `${String(career.races.length)}戦${String(film.story.wins)}勝で引退。その後──`);
  drawBird(r, { look: career.look, frame: beat ? 'smile' : 'joy' }, 124, 384 + shiftOf(r), 7);
  drawTell(r, seconds < 0.3 ? [] : film.story.after);
}

/** 題名のうしろに「一生」をつける（入らなければ、次の行に）。 */
function titleLines(story: Story): string[] {
  const [first, last] = story.title;
  return textWidth(`${last}一生`) * 2 <= FILM_W - 40 ? [first, `${last}一生`] : [first, last, '一生'];
}

/** 「約〇羽に1羽」の札が出るまで（最後の場面のはじめから。秒）。 */
export const REVEAL_CARD_SEC = 0.7;

/** どんな一生だったかと、約〇羽に1羽。 */
function drawReveal(r: Raster, { film, seconds, beat }: Moment): void {
  const { career } = film.life;
  r.rect(0, 0, r.w, r.h, 'ink');
  const confetti = ['yellow', 'rose', 'sky', 'leaf', 'white'] as const;
  for (let k = 0; k < 40; k++) r.rect((k * 71) % r.w, (k * 131 + Math.floor(seconds * 160)) % r.h, 6, k % 3 ? 6 : 12, confetti[k % confetti.length]!);
  const top = 84 + Math.round(shiftOf(r) / 2);
  r.rect(12, top, r.w - 24, 472, 'night');
  r.frame(12, top, r.w - 24, 472, 4, 'cream');
  headline(r, career.name, top + 23, 'sea', [4, 3, 2], r.w - 48);
  headline(r, career.name, top + 20, 'white', [4, 3, 2], r.w - 48);
  drawBird(r, { look: career.look, frame: beat ? 'joy' : 'smile' }, 124, top + 80 - beat * 6, 7);
  const lines = titleLines(film.story);
  for (const [k, line] of lines.entries()) headline(r, line, top + 254 + Math.round((k - (lines.length - 1) / 2) * 42), 'cream', [2, 1], r.w - 32);
  if (seconds < REVEAL_CARD_SEC) return;
  r.rect(20, top + 340, r.w - 40, 116, 'yellow');
  headline(r, `約${film.story.oneIn.toLocaleString('ja-JP')}羽に1羽`, top + 354, 'ink', [3, 2], r.w - 48);
  headline(r, 'の一生でした', top + 412, 'ink', [2]);
}

/** 場面の並び（始まりと終わり・描き方）。 */
const SCENES: readonly { from: number; to: number; draw: (r: Raster, moment: Moment) => void }[] = [
  { from: FILM_AT.egg, to: FILM_AT.born, draw: drawEgg },
  { from: FILM_AT.born, to: FILM_AT.child, draw: drawBorn },
  { from: FILM_AT.child, to: FILM_AT.debut, draw: drawChild },
  { from: FILM_AT.debut, to: FILM_AT.days, draw: drawDebut },
  { from: FILM_AT.days, to: FILM_AT.big, draw: drawDays },
  { from: FILM_AT.big, to: FILM_AT.after, draw: drawBig },
  { from: FILM_AT.after, to: FILM_AT.reveal, draw: drawAfter },
  { from: FILM_AT.reveal, to: FILM_AT.end, draw: drawReveal },
];

/** 時刻 time（秒）の1コマを描く。height は、縦の大きさ（ドット。FILM_H_MIN〜FILM_H_MAX）。 */
export function drawFilm(film: LifeFilm, time: number, height = FILM_H_MAX): Raster {
  const r = new Raster(FILM_W, height, 'night');
  const scene = SCENES.find((x) => time < x.to) ?? SCENES.at(-1)!;
  const seconds = Math.max(0, time - scene.from);
  scene.draw(r, { film, seconds, part: Math.min(1, seconds / (scene.to - scene.from)), beat: Math.floor(time * 4) % 2 });
  return r;
}
