/**
 * Remotion で作る動画の一覧（D346）。いまは説明のショート S2 だけ。
 */
import { Composition } from 'remotion';
import { FPS, S2_FRAMES, SIZE } from './s2.ts';
import { S2Short } from './S2.tsx';

/** Remotion に登録する動画。 */
export function RemotionRoot() {
  return <Composition id="S2" component={S2Short} durationInFrames={S2_FRAMES} fps={FPS} width={SIZE.width} height={SIZE.height} />;
}
