/**
 * 引退のお別れの場面（D212。持ち主の「エンディングがあっさりすぎる」）。main.ts から分けた（D459）。
 * 最後のレースの結果 → お別れの絵（勝って終わったカモは表彰台と紙ふぶき、ほかは夕焼けの牧場）と「おつかれさま」 → 戦績のマスが1つずつ → そのカモだけの肩書きのハンコ → 走った順の思い出 → 読み当てへ。「とばす」で、いつでも最後まで。
 * D459（2周目）: 答え合わせを、お別れのあとから前へ移した。あとにあると、×が余韻を切った。
 * D459（4周目）: 前は、どのカモも紺一色の中を歩いてくる同じ式だった（10人中9人が「全勝で優勝したカモと、8着で終わったカモが同じ」）。絵は、結果の画面と同じもの（duck-stage.ts）。
 * D459（8周目）: 「引退式へ」を押すと読み当てが始まり、「お別れのつもりで押したら、テストが始まった」。お別れを先にして、読み当てと答え合わせ（answer-view.ts）は、そのあとへ。お別れの前の「〇〇 引退」の画面（D238）は、同じ話を2回していたので、戦績をここへ入れてやめた（引退のわけは、すぐ前の結果の画面で言うので、ここではくり返さない。10周目の「お別れなのに、先生の注意みたい」）。
 */
import { clockGap, clockSec } from '../../core/duckclock.ts';
import { brightest, careerMemories, farewellHead, farewellSky, type Closing, type Memory, type WinShine } from '../../core/duckending.ts';
import { finalName, KUSE_NAME, WAZA_NAME, type Career } from '../../core/duckrace.ts';
import { raceTitle } from '../../core/duckracename.ts';
import { careerTitle } from '../../core/ducktitle.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { stageHtml, startStage } from './scene-view.ts';
import { playSteps, stepsDock, type Find, type Step } from './scene-steps.ts';
import { ENDING_MS } from './timing.ts';
import { trx } from './trx.ts';
import { ordinal } from './trx-words.ts';
import { upsetWhen, type Upset } from './upset-view.ts';

/** まずまずの出だしとするデビュー戦の着（これ以内）。 */
const GOOD_DEBUT_PLACE = 3;
/** 初勝利の行を「〇戦勝てずに、ついに」にする、負けた数（これ以上）。 */
const LONG_WAIT_LOSSES = 3;
/** 「止まらない勢い」と言う、連勝の数（D454。2連勝で言うと、大げさに見えた）。 */
const HOT_STREAK = 3;
/** 戦績のマスの色の段の数（1着・2着・3着・ほか）。 */
const CELL_CLASSES = 4;
/** 最後の大舞台で、1着との差を言う、いちばん下の着順。 */
const CLOSE_FINAL_PLACE = 3;
/** お別れの絵の下に、戦績・肩書き・思い出が入る高さ（px。下のボタンの分もふくむ）。 */
const UNDER_PICTURE = 470;
/** 着差を言う、いちばん小さい秒（これより小さければ、差は言わない）。 */
const TOLD_SEC = 0.1;

/** エンディングで鳴らす音。 */
type EndingSound = 'hatch' | 'win' | 'reward' | 'tap' | 'card';
/** エンディングに渡すもの。 */
export interface EndingParts {
  c: Career;
  /** いまの見た目（着せ替えは、あとから読めることがある）。 */
  look: () => number;
  /** 人気薄での G1・最後の大舞台の勝ち（なければ null）。 */
  upset: Upset | null;
  sound: (name: EndingSound) => void;
}

/** お別れの場面に渡すもの（cheer は、カモを跳ねさせるか）。 */
type Farewell = EndingParts & { cheer: (joy: boolean) => void };

/** 着順の数（英語は序数。「finished 2.」と出ていた）。 */
const placed = (place: number): string | number => (lang === 'en' ? ordinal(place) : place);

/** 結びの行の言い方（戦数 n・勝った数 w）。 */
const CLOSING: Record<Closing, string> = {
  perfect: '{n}戦{w}勝。一度も負けなかったカモ',
  crown: '{n}戦{w}勝。最後の大舞台を勝って、走り終えた',
  top: '{n}戦{w}勝。頂点の景色を見たカモ',
  near: '{n}戦{w}勝。頂点は、すぐそこだった',
  graded: '{n}戦{w}勝。大きな勝ちを、のこしていった',
  all: '{n}戦{w}勝。最後の1戦まで、走りぬいた',
};

/** ふつうの成績の結び（カモごとに変える。D459。「どのカモも『よく走りきった』」）。 */
const PLAIN_CLOSING = ['{n}戦{w}勝。よく走りきった', '{n}戦{w}勝。胸をはって、走り終えた', '{n}戦{w}勝。いい走りを、たくさん見せてくれた'] as const;

/** 結びの行。 */
function closingText({ n = 0, wins: w = 0, closing }: Memory): string {
  if (closing) return tr(CLOSING[closing], { n, w }).replace(/\b1 wins/, '1 win');
  if (w === 0) return tr('ぜんぶで{n}戦。勝てなかったけれど、最後まで走った', { n });
  return w === 1 ? tr('ぜんぶで{n}戦1勝。その1勝が宝もの', { n }) : tr(PLAIN_CLOSING[(n + w) % PLAIN_CLOSING.length]!, { n, w });
}

/** いちばんの勝ちの行。 */
function bestWinText(race: string, margin: number): string {
  const sec = clockSec(margin);
  return sec >= TOLD_SEC ? tr('{r}を、{m}秒差で勝った。いちばんの勝ち', { r: race, m: sec.toFixed(1) }) : tr('{r}を勝った。いちばんの勝ち', { r: race });
}

/** 勝てなかった G1 の行。 */
function g1Text(race: string, m: Memory): string {
  const behind = clockGap(m) ?? 0;
  const said = { r: race, p: placed(m.place ?? 0), m: behind.toFixed(1) };
  return behind > 0 ? tr('{r}（G1）は{p}着。1着まで、あと{m}秒だった', said) : tr('{r}（G1）は{p}着。1着と、同じタイムだった', said);
}

/** G1 の勝ちの行（勝ち方ごと）。 */
const G1_WON: Record<WinShine | 'plain', string> = {
  plain: '{r}（G1）で1着！ 頂点に立った',
  awake: '{r}（G1）で覚醒して1着！ 頂点に立った',
  comeback: '{r}（G1）を、出だしでおくれながら差し切った！ 頂点に立った',
  bigWin: '{r}（G1）を、{m}秒ちぎって勝った！ 頂点に立った',
  photoWin: '{r}（G1）を、くちばし差で勝った！ 頂点に立った',
};
/** 最後の大舞台の勝ちの行（勝ち方ごと）。 */
const FINAL_WON: Record<WinShine | 'plain', string> = {
  plain: '最後の {r} を勝って、優勝！',
  awake: '最後の {r} は、覚醒して優勝！',
  comeback: '最後の {r} は、出だしでおくれながら差し切って優勝！',
  bigWin: '最後の {r} は、{m}秒ちぎって優勝！',
  photoWin: '最後の {r} は、くちばし差で優勝！',
};
/** デビュー戦の勝ちの行（勝ち方ごと）。 */
const DEBUT_WON: Record<WinShine | 'plain', string> = {
  plain: 'デビュー戦で、いきなり1着！',
  awake: 'デビュー戦で、いきなり覚醒して1着！',
  comeback: 'デビュー戦を、出だしでおくれながら差し切った！',
  bigWin: 'デビュー戦を、{m}秒ちぎって勝った！',
  photoWin: 'デビュー戦を、くちばし差で勝った！',
};
/** はじめての勝ちの行に足す、勝ち方。 */
const FIRST_HOW: Record<WinShine, string> = {
  awake: '。覚醒した日だった',
  comeback: '。出だしでおくれて、差し切った',
  bigWin: '。{m}秒もちぎった',
  photoWin: '。くちばし差だった',
};
/** 勝ちの行に入れるもの。 */
const wonWith = (race: string, { margin = 0 }: Memory): { r: string; m: string } => ({ r: race, m: clockSec(margin).toFixed(1) });

/** 最後の大舞台の行（D459。「最後の一戦を語らない引退式があるか」）。 */
function finalText(m: Memory, upset: Upset | null): string {
  const place = m.place ?? 0;
  const gap = clockGap(m) ?? 0;
  // ふつうのレースで終わったカモの、惜しかった最後の1戦（名前のないレースもある）
  const race = m.cup === undefined ? m.stage && raceTitle(m.stage, m.title, lang === 'en') : finalName(m.cup);
  if (!race)
    return gap > 0
      ? tr('最後の1戦は{p}着。1着まで、あと{m}秒だった', { p: placed(place), m: gap.toFixed(1) })
      : tr('最後の1戦は{p}着。1着と、同じタイムだった', { p: placed(place) });
  if (place === 1) return upsetWhen(upset, race) ?? tr(FINAL_WON[m.how ?? 'plain'], wonWith(race, m));
  if (place > CLOSE_FINAL_PLACE) return tr('最後の {r} は{p}着。強い相手と走りきった', { r: race, p: placed(place) });
  const said = { r: race, p: placed(place), m: gap.toFixed(1) };
  return gap > 0 ? tr('最後の {r} は{p}着。1着まで、あと{m}秒だった', said) : tr('最後の {r} は{p}着。1着と、同じタイムだった', said);
}

/** 勝てなかった G1 の挑戦の行（着順のならび）。 */
function triesText(places: readonly number[]): string {
  if (places.length === 1) return tr('G1 に挑んで{p}着。大きな舞台だった', { p: placed(places[0]!) });
  const all = places.map((place) => (lang === 'en' ? ordinal(place) : `${String(place)}着`)).join(lang === 'en' ? ', ' : '・');
  return tr('G1 に{n}回挑んだ。{p}', { n: places.length, p: all });
}

/** 思い出の行の言葉（key ごと。upset は、人気薄での勝ち）。 */
const MEMORY_TEXT: Record<Memory['key'], (m: Memory, race: string, upset: Upset | null) => string> = {
  debutWin: ({ how, margin = 0 }) => tr(DEBUT_WON[how ?? 'plain'], { m: clockSec(margin).toFixed(1) }),
  debut: ({ n = 0 }) => tr(n <= GOOD_DEBUT_PLACE ? 'デビュー戦は{n}着。まずまずの出だし' : 'デビュー戦は{n}着。ほろにがいスタート', { n: placed(n) }),
  firstWin: ({ n = 0, losses = 0, how, margin = 0 }) => {
    const first = tr(losses >= LONG_WAIT_LOSSES ? '{l}戦勝てずに、{n}戦目でついに1着' : '{n}戦目で、はじめての1着', { l: losses, n });
    return how ? `${first}${tr(FIRST_HOW[how], { m: clockSec(margin).toFixed(1) })}` : first;
  },
  reach: ({ n = 0, label = '' }) => tr('{n}戦目から{c}へ', { n, c: tr(label) }),
  climb: ({ n = 0, labels = [] }) => tr('{n}戦で、{c}のクラスへ上がった', { n, c: labels.map((x) => tr(x)).join(lang === 'en' ? ', ' : '・') }),
  awake: ({ place = 0 }, race) => tr(place === 1 ? '{r}で覚醒して、まとめて抜き去った' : '{r}で覚醒した。その日は{p}着', { r: race, p: placed(place) }),
  comeback: (_, race) => tr('{r}は、出だしでおくれながら差し切った', { r: race }),
  bigWin: ({ margin = 0 }, race) => tr('{r}で、{m}秒ちぎって圧勝', { r: race, m: clockSec(margin).toFixed(1) }),
  photoWin: (_, race) => tr('{r}は、くちばし差で勝ちきった', { r: race }),
  streak: ({ wins = 0 }) => tr(wins >= HOT_STREAK ? '{w}連勝。止まらない勢いだった' : '{w}連勝もした', { w: wins }),
  photoLoss: (_, race) => tr('{r}は、くちばし差の2着。くやしい', { r: race }),
  waza: ({ waza }, race) => tr('{r}で、わざ「{w}」を覚えた', { r: race, w: waza ? tr(WAZA_NAME[waza]) : '' }),
  cured: ({ kuse }, race) => tr('{r}で、{k}が直った', { r: race, k: kuse ? tr(KUSE_NAME[kuse]) : '' }),
  bestWin: ({ margin = 0 }, race) => bestWinText(race, margin),
  g1close: (m, race) => g1Text(race, m),
  g1tries: ({ places = [] }) => triesText(places),
  g1win: (m, race, upset) => upsetWhen(upset, 'G1') ?? tr(G1_WON[m.how ?? 'plain'], wonWith(race, m)),
  final: (m, _, upset) => finalText(m, upset),
  notYet: () => tr('いちばん強くなるのは、まだこれからだった'),
  races: (m) => closingText(m),
};

/** 思い出の1行（文）。 */
export function memoryText(m: Memory, upset: Upset | null): string {
  // 見せ場のレースの呼び名（名前があれば名前、なければ「〇戦目」）
  const title = m.stage ? raceTitle(m.stage, m.title, lang === 'en') : null;
  const named = title !== null && lang === 'en' ? `the ${title}` : title;
  const race = named ?? tr('{n}戦目', { n: m.n ?? 0 });
  return MEMORY_TEXT[m.key](m, race, upset);
}

/** お別れの絵に重ねる字: いちばん大きな勝ちと「〇〇、おつかれさま」。 */
function byeText(c: Career): string {
  const head = farewellHead(c);
  const line = head ? `<div class="dot hero-line">${trx(head)}</div>` : '';
  return `<div class="end-text end-bye ${farewellSky(c)}">${line}
      <div role="heading" aria-level="1" class="end-thanks dot" data-e-thanks hidden><span>${esc(c.name)}${lang === 'en' ? ',' : '、'}</span> <span>${tr('おつかれさま')}</span></div></div>`;
}

/** お別れの画面（HTML）。 */
export function endingHtml({ c }: EndingParts): string {
  // 肩書きは、前半と後半のあいだだけで折る（「く／ちばし差の勝者」と、言葉の途中で折れていた）
  const title = careerTitle(c);
  const words = lang === 'en' ? [title.en] : [title.prefix, title.noun];
  return `<section class="ending" data-ending>
      ${stageHtml(tr('{name}のようす', { name: c.name }), byeText(c))}
      <div class="strip end-strip" data-e-strip></div>
      <div class="end-stamp" data-e-stamp hidden><span class="small dot">${tr('肩書き')}</span><b class="dot">${words.map((word) => `<span class="nobr">${esc(word)}</span>`).join(' ')}</b></div>
      <ul class="end-mem" data-e-mem></ul>
    </section>
    ${stepsDock(tr('読み当てへ'))}`;
}

/**
 * 思い出の行を1つずつ出す。いちばんの勝ちの行 best だけは、ためてから大きく出し、戦績のマスのその日を光らせて、カモが跳ねる（D459 の10周目。10人中7人が「G1 の勝ちも、デビューの5着も、同じ大きさの白い字」）。
 */
function memorySteps({ c, upset, sound, cheer }: Farewell, find: Find): Step[] {
  const best = brightest(c);
  const memories = careerMemories(c);
  const peak = memories.findIndex((m) => m.key === best?.key && (m.n ?? 1) === best.n);
  return memories.map((m, k): Step => {
    const last = m.key === 'races' ? ' end-last' : '';
    // いちばんの勝ちの前と後ろは、長くあける
    const wait = k === peak || (peak !== -1 && k === peak + 1) ? ENDING_MS.peak : ENDING_MS.memory;
    return [
      wait,
      () => {
        const list = find('[data-e-mem]');
        list.insertAdjacentHTML('beforeend', `<li class="pop${k === peak ? ' end-peak' : last}">${esc(memoryText(m, upset))}</li>`);
        // 出した行が、下のボタンに隠れないように（低い画面で、いちばん読みたい結びの行が切れていた）
        list.lastElementChild!.scrollIntoView({ block: 'nearest' });
        cheer(k === peak);
        if (k !== peak) return;
        find('[data-e-strip]').children[best!.n! - 1]?.classList.add('lit');
        sound('win');
      },
    ];
  });
}

/** お別れの場面: おつかれさま → 戦績 → 肩書き → 思い出。 */
function byeSteps(parts: Farewell, find: Find): Step[] {
  const { c, sound } = parts;
  const cell = Math.min(ENDING_MS.cell, ENDING_MS.cells / c.races.length);
  return [
    [
      ENDING_MS.thanks,
      () => {
        find('[data-e-thanks]').hidden = false;
        sound(farewellSky(c) === 'won' ? 'win' : 'hatch');
      },
    ],
    ...c.races.map(({ place }, k): Step => [
      k === 0 ? ENDING_MS.firstCell : cell,
      () => {
        find('[data-e-strip]').insertAdjacentHTML('beforeend', `<span class="cell p${String(Math.min(place, CELL_CLASSES))} dot pop">${String(place)}</span>`);
        sound(place === 1 ? 'reward' : 'tap');
      },
    ]),
    // 肩書きは、いちばん見せたいので、下の大きなボタンに隠れない上のほうで先に（D454）
    [
      ENDING_MS.stamp,
      () => {
        find('[data-e-stamp]').hidden = false;
        sound('card');
      },
    ],
    ...memorySteps(parts, find),
  ];
}

/** お別れの場面を始める（画面は endingHtml で出しておく）。返すのは、止める関数（画面を離れたとき）。 */
export function playEnding(root: HTMLElement, parts: EndingParts, done: () => void): () => void {
  let loud = true;
  const sky = farewellSky(parts.c);
  const stage = startStage(root, parts.look, { kind: 'end', sky });
  const heard: Farewell = {
    ...parts,
    cheer: (joy) => {
      stage.show({ kind: 'end', sky, joy });
    },
    sound: (name) => {
      if (loud) parts.sound(name);
    },
  };
  stage.fit(root.querySelector<HTMLElement>('[data-stage]'), UNDER_PICTURE);
  const find: Find = (selector) => root.querySelector<HTMLElement>(selector)!;
  const halt = playSteps(root, {
    steps: byeSteps(heard, find),
    // 結びの行が、下のボタンに隠れないように
    end: () => root.querySelector('.end-last')?.scrollIntoView({ block: 'nearest' }),
    done,
    quiet: () => {
      loud = false;
    },
  });
  return () => {
    halt();
    stage.stop();
  };
}
