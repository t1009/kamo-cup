/**
 * Remotion で組み立てるショート（D346）の材料を用意する（開発用）。
 * scripts/duck-video.ts の録画（KEEP_RAW=1 の raw/session.json）から、台本（video/s2.ts）の場面ごとに 30コマ／秒のコマを選び、
 * video/public/s2/<場面>/<番号>.jpg に置く。BGM（レースの曲）とロゴも同じフォルダに置く。video/public は git に入れない（作りなおせるので）。
 * 使い方: npx tsx scripts/remotion-frames.ts <録画のフォルダ>/raw
 */
import { copyFileSync, existsSync, mkdirSync, readFileSync, rmSync } from 'node:fs';
import path from 'node:path';
import { frameAt, markTime, type RecFrame, type RecMark } from './rec-marks.ts';
import { DIR, FPS, S2, sourceFrames } from '../video/s2.ts';
import { say } from './shorts-kit.ts';

const RAW = path.resolve(process.argv[2] ?? 'docs/sample/video/raw');
const OUT = path.resolve('video/public', DIR);

if (!existsSync(path.join(RAW, 'session.json'))) throw new Error(`録画がありません: ${RAW}（KEEP_RAW=1 で scripts/duck-video.ts を動かす）`);
const session = JSON.parse(readFileSync(path.join(RAW, 'session.json'), 'utf8')) as { frames: RecFrame[]; marks: RecMark[] };
if (session.frames.length === 0) throw new Error(`録画のコマがありません: ${RAW}`);
rmSync(OUT, { recursive: true, force: true });
for (const scene of S2) {
  const folder = path.join(OUT, scene.id);
  mkdirSync(folder, { recursive: true });
  const start = markTime(session.frames, session.marks, scene.mark, scene.markAt ?? 0, scene.plus);
  const count = sourceFrames(scene);
  for (let k = 0; k < count; k++) copyFileSync(frameAt(session.frames, start + k / FPS), path.join(folder, `${k}.jpg`));
  say(`${scene.id}: ${count}コマ`);
}
copyFileSync(path.resolve('src/web/public/sound/bgm/race.mp3'), path.join(OUT, 'bgm.mp3'));
copyFileSync(path.resolve('src/web/public/kamo-cup-title.png'), path.join(OUT, 'logo.png'));
say(`材料: ${OUT}`);
