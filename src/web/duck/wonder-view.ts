/**
 * うれしい裏切り（決まりの版26。D418。決まりは src/core/duckwonder.ts）の見せ方: 大化けのメーター・びっくり卵の知らせ・結果のふりかえり。
 * 起きるまでは何も知らせない（知らせると、裏切りにならない）。覚醒の絵は awake-view.ts。
 */
import { SECTIONS, type Section } from '../../core/duckcourse.ts';
import type { Plan } from '../../core/duckplanrules.ts';
import { SECTION_LABEL, type Career, type Training } from '../../core/duckrace.ts';
import { bakesIn, isSurprise, SURPRISE, type WonderMarks } from '../../core/duckwonder.ts';
import { px } from '../ui.ts';
import { growMeter, levelOfGrowth } from './goal-view.ts';
import { t as tr } from './i18n.ts';

/** 大化けのメーターの、順に出すコマ（5段の伸びのメーターと、それを突き抜けた絵）と、その倍率。 */
const BAKE_FRAMES = ['nobi-1', 'nobi-3', 'nobi-5', 'nobi-over'] as const;
const BAKE_SCALE = 4;
/** 覚醒で伸びた区間のメーターの倍率。 */
const AWAKE_SCALE = 2;

/** どれだけ伸びたか（「水が、ふつうの何倍も伸びた」。上限に近づくと4倍ちょうどではないので、数は言わない）。 */
const bakeText = (s: Section): string => tr('{s}が、ふつうの何倍も伸びた', { s: tr(SECTION_LABEL[s]) });

/** 調教のあとの、大化けの知らせ（起きなければ空）。s はきたえた区間（区間の調教でなければ null）。 */
export function bakeHtml(c: Career, plan: Plan | undefined, s: Section | null): string {
  if (s === null || !bakesIn(c, { plan, training: s })) return '';
  return bakeBox(bakeText(s));
}

/** 大化けの絵（メーターが5段を突き抜ける）と、そのわけの枠。 */
export function bakeBox(text: string): string {
  const frames = BAKE_FRAMES.map((x) => px(x, BAKE_SCALE)).join('');
  return `<div class="bake-box" data-bake><span class="bake-meter" aria-hidden="true">${frames}</span><b class="dot">${tr('大化け！')}</b><span class="small">${text}</span></div>`;
}

/** 知らせの枠（金色）。 */
const wonderBox = (key: string, title: string, text: string): string =>
  `<div class="waza-new wonder" data-wonder="${key}"><span class="dot">${title}</span><div class="small">${text}</div></div>`;

/** 生まれた画面の、びっくり卵の知らせ（ちがえば空）。 */
export function surpriseHtml(c: Career): string {
  if (!isSurprise(c.lineage?.nest, c.date, c.eggNo)) return '';
  return wonderBox('egg', tr('びっくり！ とんでもない子が生まれた'), tr('星のない卵なのに、星{n}つぶん強い', { n: SURPRISE.stars }));
}

/** 1戦の前と後で、区間ごとに上がった分（衰えた分もふくむ。D448）。 */
export function sectionGrowth(before: Career, after: Career): Record<Section, number> {
  const grew = (s: Section): number => after.ability[s] - before.ability[s];
  return { run: grew('run'), swim: grew('swim'), fly: grew('fly') };
}

/** 覚醒した1戦で伸びた区間と、その大きさのメーター（「きたえる」のメーターと同じめもり。1段に届く区間がなければ空。D448）。 */
function awakeMeters(grown: Record<Section, number>): string {
  const rows = SECTIONS.map((s) => ({ s, level: levelOfGrowth(grown[s]) })).filter((x) => x.level > 0);
  return rows.map(({ s, level }) => `<span class="nobr" data-awake-grow="${s}">${tr(SECTION_LABEL[s])} ${growMeter(level, AWAKE_SCALE)}</span>`).join('');
}
/** 覚醒の知らせの文（HTML）。引退したレースと、どの区間も伸びなかったときは、力を見せたことだけを言う。 */
function awakeText(retired: boolean, grown: Record<Section, number>): string {
  if (retired) return tr('さいごに、すごい力を見せてくれた');
  const meters = awakeMeters(grown);
  return meters ? `<span class="awake-grown dot">${meters}</span>${tr('この1戦で、これだけ伸びた')}` : tr('すごい力を見せてくれた');
}

/** 結果の画面の、覚醒と大化けのふりかえり（どちらもなければ空）。grown は、区間ごとに上がった分。このレースで引退したなら、これからの話はしない。 */
export function wonderNews(last: WonderMarks & { training: Training }, retired: boolean, grown: Record<Section, number>): string {
  const awoke = last.awake ? wonderBox('awake', tr('覚醒した！'), awakeText(retired, grown)) : '';
  return awoke + (last.bake ? wonderBox('bake', tr('大化け！'), bakeText(last.training as Section)) : '');
}
