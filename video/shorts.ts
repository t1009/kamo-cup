/**
 * 説明のショートの一覧（D347）。Remotion の動画の登録と、材料の選び出し（scripts/remotion-frames.ts）が使う。
 */
import type { Short } from './kit.ts';
import { S1 } from './s1.ts';
import { S2 } from './s2.ts';
import { S3 } from './s3.ts';
import { S4 } from './s4.ts';

/** 説明のショート（S1・S2・S3・S4）。 */
export const SHORTS: readonly Short[] = [S1, S2, S3, S4];
