/**
 * Remotion で作る動画の一覧（D346・D347）。説明のショート S1「どこが得意？」・S2「今日生まれて、今日引退」・S3「毎時0分の予想レース」。
 */
import { Composition } from 'remotion';
import { FPS, SIZE, totalFrames } from './kit.ts';
import { SHORTS } from './shorts.ts';
import { ShortVideo } from './Short.tsx';

/** Remotion に登録する動画（名前は S1・S2・S3）。 */
export function RemotionRoot() {
  return (
    <>
      {SHORTS.map((short) => (
        <Composition
          key={short.id}
          id={short.id.toUpperCase()}
          component={ShortVideo}
          defaultProps={{ short }}
          durationInFrames={totalFrames(short)}
          fps={FPS}
          width={SIZE.width}
          height={SIZE.height}
        />
      ))}
    </>
  );
}
