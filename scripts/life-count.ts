/**
 * 「競走ガモに生まれたら」の話ごとの数を数える（D430。珍しさ「約〇羽に1羽」のもと。src/core/lifestory.ts の PLOT_COUNTS に写す）。
 * 使い方: npx tsx scripts/life-count.ts <はじめの番号> [秒]（1本55秒。はじめの番号を変えて何本か並べ、足し合わせる）
 */
import { liveOut } from '../src/core/life.ts';
import { plotOf } from '../src/core/lifestory.ts';

const [from = '0', seconds = '55'] = process.argv.slice(2);
const until = Date.now() + Number(seconds) * 1000;
const counts: Record<string, number> = {};
let total = 0;
while (Date.now() < until) {
  const { id } = plotOf(liveOut(`n${String(Number(from) + total)}`, 0));
  counts[id] = (counts[id] ?? 0) + 1;
  total++;
}
process.stdout.write(`${JSON.stringify({ total, counts })}\n`);
