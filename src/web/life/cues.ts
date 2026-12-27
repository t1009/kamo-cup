/** 「競走ガモに生まれたら」（D430）の映像に合わせた、効果音の並び。 */
import { FILM_AT, REVEAL_CARD_SEC, type LifeFilm } from '../../pixel/life-film.ts';
import { PLACE_PART, RUN_PART } from '../../pixel/life-race.ts';
import type { SfxName } from '../duck/sound-data.ts';

/** 1つの効果音（映像の何秒めに鳴らすか）。 */
export interface Cue {
  at: number;
  name: SfxName;
}

/** 卵が割れる音を、誕生の場面のどれだけ前に鳴らすか（秒）。 */
const HATCH_LEAD_SEC = 0.3;
/** 3着まではうれしい音。 */
const GOOD_PLACE = 3;
/** ゴールの音を、走り終わるどれだけ前に鳴らすか（場面全体を 1 として）。 */
const FINISH_LEAD = 0.04;

/** 着順の札の音。 */
function placeSound(place: number): SfxName {
  if (place === 1) return 'win';
  return place <= GOOD_PLACE ? 'reward' : 'sulk';
}

/** 1つのレースの場面の音（スタート・ゴール・着順）。 */
function raceCues(from: number, to: number, place: number): Cue[] {
  const span = to - from;
  return [
    { at: from, name: 'start' },
    { at: from + span * (RUN_PART - FINISH_LEAD), name: 'finish' },
    { at: from + span * PLACE_PART, name: placeSound(place) },
  ];
}

/** 映像の効果音を、時刻の順に並べる。 */
export function cuesOf(film: LifeFilm): Cue[] {
  const { races } = film.life.career;
  const each = (FILM_AT.big - FILM_AT.days) / races.length;
  return [
    { at: FILM_AT.born - HATCH_LEAD_SEC, name: 'hatch' },
    { at: FILM_AT.child, name: 'talk' },
    ...raceCues(FILM_AT.debut, FILM_AT.days, races[0]!.place),
    // 大一番だけは、勝ったかどうかを音でも先に知らせない
    ...races.map((race, k): Cue => ({ at: FILM_AT.days + each * k, name: race.place === 1 && k !== film.bigAt ? 'select' : 'tap' })),
    ...raceCues(FILM_AT.big, FILM_AT.after, races[film.bigAt]!.place),
    { at: FILM_AT.after, name: 'talk' },
    { at: FILM_AT.reveal + REVEAL_CARD_SEC, name: 'card' },
  ];
}
