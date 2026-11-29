/**
 * 説明のショート S2「今日生まれて、今日引退」を Remotion で組み立てる（D346。台本は video/s2.ts）。
 * 上に字幕の帯、まん中に録画の切り出し（整数倍・ぼかさない）、下に kamocup.app。最後に「1日の全部は関連動画で」の札。
 * 声は入れない。BGM はゲームと同じ素材（魔王魂）。
 */
import { Audio } from '@remotion/media';
import { loadFont } from '@remotion/google-fonts/DotGothic16';
import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { PALETTES } from '../src/generated/art.ts';
import { BAND_H, DIR, END_SEC, FOOT_H, OUT_PER_CSS, PICTURE_H, S2, SIZE, framesOf, sourceFrames, type Scene } from './s2.ts';

/** ゲームと同じパレット（深夜の実況席）の色を1つ取り出す（なければ止める）。 */
function token(name: string): string {
  const value = PALETTES.jikkyo?.colors[name];
  if (!value) throw new Error(`パレットに ${name} がありません`);
  return value;
}
/** この動画で使う色。 */
const C = { ink: token('ink'), night: token('night'), cream: token('cream'), yellow: token('yellow'), stone: token('stone') };
/** 字幕のドットのフォント（ゲームと同じ DotGothic16。ライセンスは assets/font/DotGothic16-OFL.txt）。 */
const { fontFamily } = loadFont('normal', { weights: ['400'], subsets: ['japanese', 'latin'], ignoreTooManyRequestsWarning: true });

/** 字の大きさ（画素）。DotGothic16 は 16 の格子の字なので、16 の倍数にする（ドットの縁をにじませない。ゲームの D174 と同じ考え）。 */
const CAPTION_PX = 80;
/** 下の kamocup.app の字の大きさ（画素）。 */
const FOOT_PX = FOOT_H / 2;
/** 「1着！」を、絵の場所の上からどれだけ下げて置くか（画素）。 */
const BADGE_TOP = 40;
/** 絵の上に重ねる「1着！」の字の大きさ（画素。16 の倍数）。 */
const BADGE_PX = 192;
/** 終わりの札のロゴの倍率（312×142 のドット絵を整数倍で）。 */
const LOGO_ZOOM = 3;
/** BGM の音量と、終わりで小さくしていく秒。 */
const BGM_VOLUME = 0.5;
const BGM_FADE_SEC = 1;
/** クレジット（BGM だけ。このショートは効果音を使わない）。 */
const CREDIT = '音楽：魔王魂';

/** ドット絵をぼかさずに出す。 */
const PIXEL: CSSProperties = { imageRendering: 'pixelated' };

/** 字の基本（ドットのフォント）。 */
const text = (px: number, color: string): CSSProperties => ({ fontFamily, fontSize: px, color, lineHeight: 1.3, textAlign: 'center', whiteSpace: 'pre-line' });

/** 上の字幕の帯。 */
function Caption({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <div
      style={{
        position: 'absolute',
        top: 0,
        left: 0,
        right: 0,
        height: BAND_H,
        background: C.cream,
        boxShadow: `inset 0 -12px 0 ${C.ink}`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        ...text(CAPTION_PX, C.ink),
      }}
    >
      {children}
    </div>
  );
}

/** 録画の切り出し（コマを1枚ずつ出す。録画のコマ（CSS と同じ 360×640）を OUT_PER_CSS × zoom 倍にして、ぼかさずに出す）。 */
function Footage({ scene }: Readonly<{ scene: Scene }>) {
  const frame = useCurrentFrame();
  const k = Math.min(frame, sourceFrames(scene) - 1);
  const px = OUT_PER_CSS * scene.zoom;
  const { crop } = scene;
  return (
    <div
      style={{
        position: 'absolute',
        left: Math.floor((SIZE.width - crop.w * px) / 2),
        top: BAND_H + Math.floor((PICTURE_H - crop.h * px) / 2),
        width: crop.w * px,
        height: crop.h * px,
        overflow: 'hidden',
        boxShadow: `0 0 0 12px ${C.ink}`,
      }}
    >
      <Img
        src={staticFile(`${DIR}/${scene.id}/${k}.jpg`)}
        style={{ ...PIXEL, position: 'absolute', left: -crop.x * px, top: -crop.y * px, width: SIZE.width * scene.zoom, height: SIZE.height * scene.zoom }}
      />
    </div>
  );
}

/** 1つの場面。 */
function SceneView({ scene }: Readonly<{ scene: Scene }>) {
  return (
    <AbsoluteFill style={{ background: C.night }}>
      <Caption>{scene.caption}</Caption>
      <Footage scene={scene} />
      {scene.badge ? (
        <div style={{ position: 'absolute', top: BAND_H + BADGE_TOP, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
          <div style={{ ...text(BADGE_PX, C.yellow), background: C.ink, padding: '10px 60px', boxShadow: `inset 0 0 0 10px ${C.yellow}` }}>{scene.badge}</div>
        </div>
      ) : null}
      <div style={{ position: 'absolute', bottom: FOOT_PX / 2, left: 0, right: 0, ...text(FOOT_PX, C.yellow) }}>kamocup.app</div>
    </AbsoluteFill>
  );
}

/** 終わりの札（関連動画でロング動画へ）。 */
function EndCard() {
  return (
    <AbsoluteFill style={{ background: C.night, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 60 }}>
      <div style={{ ...text(CAPTION_PX, C.ink), background: C.cream, padding: '24px 40px', boxShadow: `inset 0 0 0 10px ${C.yellow}` }}>
        {'1日の全部は\n関連動画で'}
      </div>
      <Img src={staticFile(`${DIR}/logo.png`)} style={{ ...PIXEL, width: 312 * LOGO_ZOOM, height: 142 * LOGO_ZOOM }} />
      <div style={text(CAPTION_PX, C.yellow)}>kamocup.app</div>
      <div style={text(FOOT_PX / 2, C.stone)}>{CREDIT}</div>
    </AbsoluteFill>
  );
}

/** BGM（終わりで小さくしていく）。 */
function Bgm({ total }: Readonly<{ total: number }>) {
  const { fps } = useVideoConfig();
  return (
    <Audio
      src={staticFile(`${DIR}/bgm.mp3`)}
      volume={(f) => interpolate(f, [total - BGM_FADE_SEC * fps, total], [BGM_VOLUME, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
    />
  );
}

/** S2 のショート全体（場面を順に並べ、終わりの札とBGM）。 */
export function S2Short() {
  const { fps, durationInFrames } = useVideoConfig();
  const starts = S2.map((_, k) => S2.slice(0, k).reduce((sum, s) => sum + framesOf(s), 0));
  const endFrom = durationInFrames - END_SEC * fps;
  return (
    <AbsoluteFill style={{ background: C.night }}>
      {S2.map((scene, k) => (
        <Sequence key={scene.id} name={scene.id} from={starts[k]} durationInFrames={framesOf(scene)}>
          <SceneView scene={scene} />
        </Sequence>
      ))}
      <Sequence name="end" from={endFrom}>
        <EndCard />
      </Sequence>
      <Bgm total={durationInFrames} />
    </AbsoluteFill>
  );
}
