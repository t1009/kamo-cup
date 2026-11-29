/**
 * Remotion で組み立てる説明のショート（D346・D347）の材料を用意する（開発用）。
 * 録画（S1・S3 は scripts/remotion-rec.ts、S2 は scripts/duck-video.ts の KEEP_RAW=1 の raw）の session.json から、
 * 台本（video/s1.ts・s2.ts・s3.ts）の場面ごとに 30コマ／秒のコマを選び、video/public/<ショート>/<場面>/<番号>.png に置く。
 * BGM（レースの曲）・効果音・ロゴも同じフォルダに置く。video/public は git に入れない（作りなおせるので）。
 * 使い方: npx tsx scripts/remotion-frames.ts <s1|s2|s3> <録画のフォルダ（session.json のあるところ）>
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { frameAt, markTime, type RecFrame, type RecMark } from './rec-marks.ts';
import { FPS, sourceFrames } from '../video/kit.ts';
import { SHORTS } from '../video/shorts.ts';
import { say } from './shorts-kit.ts';

const short = SHORTS.find((s) => s.id === process.argv[2]);
if (!short) throw new Error(`ショートの名前がちがいます: ${process.argv[2] ?? ''}（${SHORTS.map((s) => s.id).join('・')}）`);
if (!process.argv[3]) throw new Error('録画のフォルダを指定してください（S1・S3 は docs/sample/video/raw/<ショート>、S2 は docs/sample/video/raw）');
const RAW = path.resolve(process.argv[3]);
const OUT = path.resolve('video/public', short.id);
const SOUND = path.resolve('src/web/public/sound');

if (!existsSync(path.join(RAW, 'session.json')))
  throw new Error(`録画がありません: ${RAW}（S1・S3 は npm run video:rec、S2 は KEEP_RAW=1 で scripts/duck-video.ts を動かす）`);
const session = JSON.parse(readFileSync(path.join(RAW, 'session.json'), 'utf8')) as { frames: RecFrame[]; marks: RecMark[] };
if (session.frames.length === 0) throw new Error(`録画のコマがありません: ${RAW}`);
if (!session.frames[0]!.file.endsWith('.png')) throw new Error(`古い JPEG の録画です（D350 で PNG にした）。撮りなおしてください: ${RAW}`);
rmSync(OUT, { recursive: true, force: true });
for (const scene of short.scenes) {
  const folder = path.join(OUT, scene.id);
  mkdirSync(folder, { recursive: true });
  const start = markTime(session.frames, session.marks, scene.mark, scene.markAt ?? 0, scene.plus);
  const count = sourceFrames(scene);
  for (let k = 0; k < count; k++) copyFileSync(frameAt(session.frames, start + k / FPS), path.join(folder, `${k}.png`));
  for (const cue of scene.se ?? []) copyFileSync(path.join(SOUND, 'se', `${cue.file}.mp3`), path.join(OUT, `se-${cue.file}.mp3`));
  say(`${scene.id}: ${count}コマ`);
}
copyFileSync(path.join(SOUND, 'bgm/race.mp3'), path.join(OUT, 'bgm.mp3'));
copyFileSync(path.resolve('src/web/public/kamo-cup-title.png'), path.join(OUT, 'logo.png'));
say(`材料: ${OUT}`);
