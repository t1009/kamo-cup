/**
 * 説明のショート（S1・S2・S3）を Remotion で組み立てる（D346・D347。台本は video/s1.ts・s2.ts・s3.ts、決まりは video/kit.ts）。
 * 上に字幕の帯、まん中に録画の切り出し（整数倍・ぼかさない）、下に kamocup.app。最後に関連動画（ロング動画）へ誘う札。
 * 声は入れない。BGM と効果音はゲームと同じ素材（魔王魂・こんとどぅふぇ・イワシロ音楽素材）。
 */
import { Audio } from '@remotion/media';
import { loadFont } from '@remotion/google-fonts/DotGothic16';
import type { CSSProperties, ReactNode } from 'react';
import { AbsoluteFill, Img, Sequence, interpolate, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { PALETTES } from '../src/generated/art.ts';
import { BAND_H, CREDIT, CREDIT_BGM, FOOT_H, OUT_PER_CSS, PICTURE_H, SIZE, endFrames, framesOf, sourceFrames, type Scene, type Short } from './kit.ts';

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
/** 終わりの札のロゴの大きさ（ドット絵の画素）と倍率（整数倍で）。 */
const LOGO = { width: 312, height: 142 } as const;
const LOGO_ZOOM = 3;
/** BGM と効果音の音量と、BGM を終わりで小さくしていく秒。 */
const BGM_VOLUME = 0.5;
const SE_VOLUME = 0.9;
const BGM_FADE_SEC = 1;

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

/** 録画の切り出し（コマを1枚ずつ出す。録画のコマ（1080×1920。CSS の3倍）を、CSS の1画素が OUT_PER_CSS × zoom 画素になる大きさで、ぼかさずに出す）。 */
function Footage({ dir, scene }: Readonly<{ dir: string; scene: Scene }>) {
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
        src={staticFile(`${dir}/${scene.id}/${k}.png`)}
        style={{ ...PIXEL, position: 'absolute', left: -crop.x * px, top: -crop.y * px, width: SIZE.width * scene.zoom, height: SIZE.height * scene.zoom }}
      />
    </div>
  );
}

/** 1つの場面。 */
function SceneView({ dir, scene }: Readonly<{ dir: string; scene: Scene }>) {
  return (
    <AbsoluteFill style={{ background: C.night }}>
      <Caption>{scene.caption}</Caption>
      <Footage dir={dir} scene={scene} />
      {scene.badge ? (
        <div style={{ position: 'absolute', top: BAND_H + BADGE_TOP, left: 0, right: 0, display: 'flex', justifyContent: 'center' }}>
          <div style={{ ...text(scene.badgePx ?? BADGE_PX, C.yellow), background: C.ink, padding: '10px 60px', boxShadow: `inset 0 0 0 10px ${C.yellow}` }}>
            {scene.badge}
          </div>
        </div>
      ) : null}
      <div style={{ position: 'absolute', bottom: FOOT_PX / 2, left: 0, right: 0, ...text(FOOT_PX, C.yellow) }}>kamocup.app</div>
    </AbsoluteFill>
  );
}

/** 終わりの札（関連動画でロング動画へ）。 */
function EndCard({ dir, label, credit }: Readonly<{ dir: string; label: string; credit: string }>) {
  return (
    <AbsoluteFill style={{ background: C.night, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 60 }}>
      <div style={{ ...text(CAPTION_PX, C.ink), background: C.cream, padding: '24px 40px', boxShadow: `inset 0 0 0 10px ${C.yellow}` }}>{label}</div>
      <Img src={staticFile(`${dir}/logo.png`)} style={{ ...PIXEL, width: LOGO.width * LOGO_ZOOM, height: LOGO.height * LOGO_ZOOM }} />
      <div style={text(CAPTION_PX, C.yellow)}>kamocup.app</div>
      <div style={text(FOOT_PX / 2, C.stone)}>{credit}</div>
    </AbsoluteFill>
  );
}

/** BGM（終わりで小さくしていく）。 */
function Bgm({ dir, total }: Readonly<{ dir: string; total: number }>) {
  const { fps } = useVideoConfig();
  return (
    <Audio
      src={staticFile(`${dir}/bgm.mp3`)}
      volume={(f) => interpolate(f, [total - BGM_FADE_SEC * fps, total], [BGM_VOLUME, 0], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp' })}
    />
  );
}

/** ショート全体（場面を順に並べ、終わりの札と BGM）。 */
export function ShortVideo({ short }: Readonly<{ short: Short }>) {
  const { fps, durationInFrames } = useVideoConfig();
  const { id, scenes } = short;
  const starts = scenes.map((_, k) => scenes.slice(0, k).reduce((sum, s) => sum + framesOf(s), 0));
  const credit = scenes.some((s) => (s.se ?? []).length > 0) ? CREDIT : CREDIT_BGM;
  return (
    <AbsoluteFill style={{ background: C.night }}>
      {scenes.map((scene, k) => (
        <Sequence key={scene.id} name={scene.id} from={starts[k]} durationInFrames={framesOf(scene)}>
          <SceneView dir={id} scene={scene} />
        </Sequence>
      ))}
      {/* 効果音は場面の外の層で鳴らす（場面が終わっても、音を最後まで鳴らす） */}
      {scenes.flatMap((scene, k) =>
        (scene.se ?? []).map((cue) => (
          <Sequence key={`${scene.id}-${cue.file}-${String(cue.at)}`} from={(starts[k] ?? 0) + Math.round(cue.at * fps)} layout="none">
            <Audio src={staticFile(`${id}/se-${cue.file}.mp3`)} volume={SE_VOLUME} />
          </Sequence>
        )),
      )}
      <Sequence name="end" from={durationInFrames - endFrames(short)}>
        <EndCard dir={id} label={short.end} credit={credit} />
      </Sequence>
      <Bgm dir={id} total={durationInFrames} />
    </AbsoluteFill>
  );
}
