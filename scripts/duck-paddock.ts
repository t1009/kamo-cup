/**
 * パドックの気配（D157）が、どれだけ当たるかを測る（開発用）。
 * いろいろなクラス・コースの出走表を作って走らせ、気配ごとの1羽あたりの勝率と、新聞の印の ◎（本命）が気配いまひとつのときに負ける割合を出す。
 * 使い方: tsx scripts/duck-paddock.ts（N=レースの数）
 */
import { newCareer, newspaperMarks, nextField, raceOptions, simulateRace, type Career, type Stage } from '../src/core/duckrace.ts';
import { demeanor, paddockSign } from '../src/core/duckpaddock.ts';
import { log } from '../src/server/log.ts';

const N = Number(process.env.N ?? 4000);
const stages: Stage[] = ['maiden', 'yosen', 'junkessho', 'kessho'];
const by: Record<string, { win: number; n: number }> = {};
/** 気配ごとに、走った数と勝った数を数える。 */
const add = (k: string, won: boolean) => {
  by[k] ??= { win: 0, n: 0 };
  by[k]!.n++;
  if (won) by[k]!.win++;
};
const fav = { lose: 0, n: 0, loseBad: 0, nBad: 0, loseGood: 0, nGood: 0 };
/** 出走前の見かけ（D164）: 顔・仕草ごとの勝率（パドックの札より弱い手がかりになっているか）。 */
const look: Record<string, { win: number; n: number }> = {};
for (let i = 0; i < N; i++) {
  const c: Career = { ...newCareer('2026-11-13', `pd${i}`), stage: stages[i % stages.length]! };
  const opt = raceOptions(c, `pd${i}`)[0]!;
  const { field } = nextField(c, `pd${i}`, 'run', opt);
  const res = simulateRace(field, opt.seed, opt.course, opt.weather);
  const marks = newspaperMarks(field, opt.seed + 7, opt.course);
  field.forEach((e, j) => {
    if (e.isPlayer) return;
    const s = paddockSign(e, opt.seed);
    const k = s.nerves ? '入れ込み' : s.grade > 0 ? '好気配' : s.grade < 0 ? '気配いまひとつ' : 'ふつう';
    add(k, res.order[0] === j);
    const d = demeanor(e, opt.seed, field.length);
    const lk = d ? (d.tell ? `${d.face}+${d.tell}` : d.face) : '顔に出ない';
    look[lk] ??= { win: 0, n: 0 };
    look[lk]!.n++;
    if (res.order[0] === j) look[lk]!.win++;
    if (marks[j] === '◎') {
      const lost = res.order[0] !== j;
      fav.n++;
      if (lost) fav.lose++;
      if (s.grade < 0 || s.nerves) {
        fav.nBad++;
        if (lost) fav.loseBad++;
      }
      if (s.grade > 0) {
        fav.nGood++;
        if (lost) fav.loseGood++;
      }
    }
  });
}
/** a を b で割った割合の文字（b が 0 でも割れるように）。 */
const pc = (a: number, b: number) => `${((a / Math.max(1, b)) * 100).toFixed(1)}%`;
const total = Object.values(by).reduce((a, x) => a + x.n, 0);
log.info(
  `パドックの気配（${N}レース、CPU のカモ）\n` +
    Object.entries(by)
      .map(([k, x]) => `${k.padEnd(8, '　')} ${pc(x.n, total)} のカモ　1羽あたりの勝率 ${pc(x.win, x.n)}`)
      .join('\n') +
    `\n見かけ（D164）: ${Object.entries(look)
      .sort((x, y) => y[1].n - x[1].n)
      .map(([k, x]) => `${k} ${pc(x.n, total)}・勝率 ${pc(x.win, x.n)}`)
      .join('　')}` +
    `\n◎（本命）が負ける: ぜんぶ ${pc(fav.lose, fav.n)}　好気配のとき ${pc(fav.loseGood, fav.nGood)}　気配いまひとつ・入れ込みのとき ${pc(fav.loseBad, fav.nBad)}`,
);
