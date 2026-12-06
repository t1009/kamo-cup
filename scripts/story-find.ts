/**
 * 動画のカモ（video/s4.ts の S4_STORY）を探しなおす入口（開発用。6回目のレビューの「探しなおす道具が git にない」）。
 * プレイヤーの番号を sha256(story:番号) の頭32字で作り、録画と同じ塩の鍵で scripts/story-plan.ts の findStoryPlan を走らせ、
 * 物語になるカモを1行ずつ JSON で出す（レースごとのクラス・着順・区間の順位と、そのレースの決め手の区間）。
 * まれなので、日と番号の範囲を分けて、いくつか並べて流す（1羽 6ミリ秒ほど）。
 * 使い方: npx tsx scripts/story-find.ts <日 YYYY-MM-DD> <はじめの番号> <数>
 */
import { createHash } from 'node:crypto';
import { keySection } from '../src/core/duckmemo.ts';
import { newCareer, type Career } from '../src/core/duckrace.ts';
import { playTurn } from '../src/core/duckturn.ts';
import { kamoKey } from '../src/server/kamo.ts';
import { REC_SALT } from '../video/kit.ts';
import { S4_STORY } from '../video/s4.ts';
import { say } from './shorts-kit.ts';
import { findStoryPlan } from './story-plan.ts';

/** プレイヤーの番号の長さ（16進の字数。サーバーが作る番号と同じ長さ）。 */
const PID_LEN = 32;
const day = process.argv[2] ?? S4_STORY.day;
const from = Number(process.argv[3] ?? 0);
const count = Number(process.argv[4] ?? 1000);
if (!Number.isInteger(from) || !Number.isInteger(count)) throw new Error('使い方: npx tsx scripts/story-find.ts <日> <はじめの番号> <数>（番号と数は整数）');

for (let i = from; i < from + count; i++) {
  const pid = createHash('sha256')
    .update(`story:${String(i)}`)
    .digest('hex')
    .slice(0, PID_LEN);
  const key = await kamoKey(REC_SALT, pid);
  const plan = findStoryPlan(day, S4_STORY.name, [pid], () => key, S4_STORY.maxTurns);
  if (!plan) continue;
  // 手順をもう一度走らせて、レースごとの区間の順位と決め手の区間を出す（G1 でも得意の区間で前に出るかを見て選ぶ）
  let c: Career = { ...newCareer(day, key, 0), name: S4_STORY.name };
  const races: string[] = [];
  for (const t of [...plan.turns, plan.cup]) {
    c = playTurn(c, key, t).career;
    const r = c.races.at(-1);
    const ranks = r?.clues?.sectionRanks ?? [];
    races.push(`${String(r?.stage)}${String(r?.place)}[${ranks.join('')}:${keySection(ranks) ?? '-'}]`);
  }
  say(JSON.stringify({ day, i, pid, answer: plan.quiz, debut: plan.debutRanks, races: races.join(' ') }));
}
