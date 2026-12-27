/**
 * 障害物（陸の石・水の流木。D198）で転ぶ見込みと、転んだときの重さ。
 * 版27（D421）で、起こりにくく・重くした（持ち主の「コケたりしたときのペナルティが少ない気がする」「可能性と、うまいこと調整したら」）。
 * D307 の軽くする倍率は、もともと出遅れとパンくずのためのもので、転ぶ分まで軽くなり、転んでも半分以上のレースで着順が変わらなかった。
 */
import { TRIP_RULES } from './duckrules.ts';

/** 転ぶ見込み: 障害物のレーンを通ったとき chance − 賢さ×wits（賢さは -2〜+2）。版27からは、これに rateV27 をかける。 */
const TRIP = { chance: 0.45, wits: 0.1, rateV27: 0.5 } as const;
/** 版27の、転んで止まる分にかける倍率（1 で、ほとんど止まる）。 */
const TRIP_SOFT_V27 = 0.35;

/** 障害物のレーンを通ったカモが転ぶ見込み（0〜1）。 */
export const tripChance = (rules: number, wits: number): number => (TRIP.chance - TRIP.wits * wits) * (rules >= TRIP_RULES ? TRIP.rateV27 : 1);

/** 転んで止まる分にかける倍率。soft は、ほかのハプニングの倍率（版26までは、それと同じ）。 */
export const tripSoft = (rules: number, soft: number): number => (rules >= TRIP_RULES ? TRIP_SOFT_V27 : soft);
