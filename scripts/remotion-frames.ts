/**
 * Remotion で組み立てる説明のショート（D346・D347）の材料を用意する（開発用）。
 * 録画（S1・S3・S4 は scripts/remotion-rec.ts、S2 は scripts/duck-video.ts の KEEP_RAW=1 の raw）の session.json から、
 * 台本（video/s1.ts・s2.ts・s3.ts）の場面ごとに 30コマ／秒のコマを選び、video/public/<ショート>/<場面>/<番号>.png に置く。
 * BGM（レースの曲）・効果音・ロゴも同じフォルダに置く。video/public は git に入れない（作りなおせるので）。
 * 使い方: npx tsx scripts/remotion-frames.ts <s1|s2|s3> <録画のフォルダ（session.json のあるところ）>
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { frameAt, localTimes, markTime, raceRectFor, REC_FRAME, REC_SCALE, type RecSession } from './rec-marks.ts';
import { followPositions } from './rec-follow.ts';
import { sourceFps, sourceFrames, type Scene } from '../video/kit.ts';
import { SHORTS } from '../video/shorts.ts';
import { say } from './shorts-kit.ts';

const short = SHORTS.find((s) => s.id === process.argv[2]);
if (!short) throw new Error(`ショートの名前がちがいます: ${process.argv[2] ?? ''}（${SHORTS.map((s) => s.id).join('・')}）`);
if (!process.argv[3]) throw new Error('録画のフォルダを指定してください（S1・S3・S4 は docs/sample/video/raw/<ショート>、S2 は docs/sample/video/raw）');
const RAW = path.resolve(process.argv[3]);
const OUT = path.resolve('video/public', short.id);
const SOUND = path.resolve('src/web/public/sound');

if (!existsSync(path.join(RAW, 'session.json')))
  throw new Error(`録画がありません: ${RAW}（S1・S3・S4 は npm run video:rec、S2 は KEEP_RAW=1 で scripts/duck-video.ts を動かす）`);
const session = JSON.parse(readFileSync(path.join(RAW, 'session.json'), 'utf8')) as RecSession;
if (session.frames.length === 0) throw new Error(`録画のコマがありません: ${RAW}`);
if (!session.frames[0]!.file.endsWith('.png')) throw new Error(`古い JPEG の録画です（D350 で PNG にした）。撮りなおしてください: ${RAW}`);
const FFMPEG = process.env.FFMPEG ?? 'ffmpeg';

/**
 * 自分のカモを追う場面（D359）: コマごとに、自分のカモのまわり（crop の w・h）を切り出し、材料のコマの (crop.x, crop.y) に置いた絵にする
 * （Remotion の組み立て（video/Short.tsx）は、ほかの場面と同じく、そこを切り出して出す）。
 */
function followFrames(scene: Scene, start: number, count: number, folder: string): void {
  const rect = raceRectFor(session, scene.mark, scene.markAt ?? 0);
  if (!rect) throw new Error(`この録画には、レースの絵の場所がありません（自分のカモを追う場面 ${scene.id} は、scripts/remotion-rec.ts の s4 の録画で）`);
  if (scene.crop.w > rect.width || scene.crop.h > Math.floor(rect.height))
    throw new Error(`自分のカモを追う切り出し（${scene.id}）が、レースの絵より大きい（${String(scene.crop.w)}×${String(scene.crop.h)}）`);
  const pos = followPositions(
    localTimes(session.frames, start, count, sourceFps(scene)),
    rect,
    session.mine ?? [],
    { w: scene.crop.w, h: scene.crop.h },
    sourceFps(scene),
  );
  for (const [k, p] of pos.entries()) {
    const c = scene.crop;
    const vf = `crop=${String(c.w * REC_SCALE)}:${String(c.h * REC_SCALE)}:${String(p.x * REC_SCALE)}:${String(p.y * REC_SCALE)},pad=${String(REC_FRAME.w)}:${String(REC_FRAME.h)}:${String(c.x * REC_SCALE)}:${String(c.y * REC_SCALE)}`;
    const r = spawnSync(FFMPEG, [
      '-loglevel',
      'error',
      '-y',
      '-i',
      frameAt(session.frames, start + k / sourceFps(scene)),
      '-vf',
      vf,
      path.join(folder, `${String(k)}.png`),
    ]);
    if (r.status !== 0) throw new Error(`自分のカモを追う絵を作れません: ${scene.id} ${String(k)}`);
  }
}

rmSync(OUT, { recursive: true, force: true });
for (const scene of short.scenes) {
  const folder = path.join(OUT, scene.id);
  mkdirSync(folder, { recursive: true });
  const start = markTime(session.frames, session.marks, scene.mark, scene.markAt ?? 0, scene.plus);
  const count = sourceFrames(scene);
  if (scene.follow) followFrames(scene, start, count, folder);
  else for (let k = 0; k < count; k++) copyFileSync(frameAt(session.frames, start + k / sourceFps(scene)), path.join(folder, `${k}.png`));
  for (const cue of scene.se ?? []) copyFileSync(path.join(SOUND, 'se', `${cue.file}.mp3`), path.join(OUT, `se-${cue.file}.mp3`));
  say(`${scene.id}: ${count}コマ`);
}
copyFileSync(path.join(SOUND, 'bgm/race.mp3'), path.join(OUT, 'bgm.mp3'));
copyFileSync(path.resolve('src/web/public/kamo-cup-title.png'), path.join(OUT, 'logo.png'));
say(`材料: ${OUT}`);
