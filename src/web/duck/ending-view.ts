/**
 * 引退のお別れの場面（D212。持ち主の「エンディングがあっさりすぎる」）。main.ts から分けた（D459）。
 * 最後のレースの結果 → デビューからの思い出を1つずつ（景色と、そこまでの戦績のマス）→ 夕日の道で「おつかれさま」と、そのカモだけの肩書きのハンコ → 読み当てへ。「とばす」で、いつでも最後まで。
 * D459（2周目）: 答え合わせを、お別れのあとから前へ移した。あとにあると、×が余韻を切った。
 * D459（4周目）: 前は、どのカモも紺一色の中を歩いてくる同じ式だった（10人中9人が「全勝で優勝したカモと、8着で終わったカモが同じ」）。絵は、結果の画面と同じもの（duck-stage.ts）。
 * D459（8周目）: 「引退式へ」を押すと読み当てが始まり、「お別れのつもりで押したら、テストが始まった」。お別れを先にして、読み当てと答え合わせ（いまは quiz-view.ts。D461）は、そのあとへ。お別れの前の「〇〇 引退」の画面（D238）は、同じ話を2回していたので、戦績をここへ入れてやめた（引退のわけは、すぐ前の結果の画面で言うので、ここではくり返さない。10周目の「お別れなのに、先生の注意みたい」）。
 * D460: 思い出の行を積むのをやめ、1つずつ、その日の景色で見せる（1周目の10人中6人が「別れが箇条書き」「下半分が空っぽ」）。カモは、いつも画面の大きな所にいる。絵をタップすると、次の思い出へ。
 */
import { clockGap } from '../../core/duckclock.ts';
import { byeScenes, type ByeScene } from '../../core/duckbye.ts';
import { farewellHead, type Closing, type Memory, type MemoryLink, type WinShine } from '../../core/duckending.ts';
import { finalName, KUSE_NAME, WAZA_NAME, type Career, type RaceRecord } from '../../core/duckrace.ts';
import { raceTitle } from '../../core/duckracename.ts';
import { careerTitle } from '../../core/ducktitle.ts';
import { esc } from '../ui.ts';
import { lang, t as tr } from './i18n.ts';
import { stageHtml, startStage, type StagePlayer } from './scene-view.ts';
import { playSteps, stepsDock, type Find, type Step } from './scene-steps.ts';
import { ENDING_MS } from './timing.ts';
import { trx } from './trx.ts';
import { placed, singular } from './trx-words.ts';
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
/** お別れの絵と字の下の、ボタンの高さ（px）。 */
const UNDER_PICTURE = 96;
/** 着差を言う、いちばん小さい秒（これより小さければ、差は言わない）。 */
const TOLD_SEC = 0.1;

/** エンディングで鳴らす音。 */
type EndingSound = 'hatch' | 'win' | 'reward' | 'tap' | 'card';
/** 景色ごとの音。 */
const SCENE_SOUND: Record<ByeScene['view'], EndingSound> = {
  debut: 'hatch',
  won: 'reward',
  crown: 'win',
  close: 'tap',
  lost: 'tap',
  cup: 'tap',
  grow: 'tap',
  leave: 'hatch',
};
/** エンディングに渡すもの。 */
export interface EndingParts {
  c: Career;
  /** いまの見た目（着せ替えは、あとから読めることがある）。 */
  look: () => number;
  /** 人気薄での G1・最後の大舞台の勝ち（なければ null）。 */
  upset: Upset | null;
  sound: (name: EndingSound) => void;
}

/** 結びの行の言い方（戦数 n・勝った数 w・いちばんの勝ちのレース r）。 */
const CLOSING: Record<Closing, string> = {
  perfect: '{n}戦{w}勝。一度も負けなかったカモ',
  crown: '{n}戦{w}勝。最後の大舞台を勝って、走り終えた',
  top: '{n}戦{w}勝。頂点の景色を見たカモ',
  near: '{n}戦{w}勝。頂点は、すぐそこだった',
  graded: '{n}戦{w}勝。{r}の勝ちカモとして、名を残した',
  often2nd: '{n}戦{w}勝、2着が{s}回。いつも、あと少しのところにいた',
  all: '{n}戦{w}勝。最後の1戦まで、走りぬいた',
};

/** ふつうの成績の結び（カモごとに変える。D459。「どのカモも『よく走りきった』」）。 */
const PLAIN_CLOSING = ['{n}戦{w}勝。よく走りきった', '{n}戦{w}勝。胸をはって、走り終えた', '{n}戦{w}勝。いい走りを、たくさん見せてくれた'] as const;

/** 結びの行（race は、いちばんの勝ちのレースの名前。名前のないレースなら null）。 */
function closingText({ n = 0, wins: w = 0, closing, seconds: s = 0 }: Memory, race: string | null): string {
  // 名前のない古い重賞なら、ふつうの結び
  if (closing && (closing !== 'graded' || race)) return singular(tr(CLOSING[closing], { n, w, s, r: race ?? '' }));
  if (w === 0) return tr('ぜんぶで{n}戦。勝てなかったけれど、最後まで走った', { n });
  if (w === 1) return tr('ぜんぶで{n}戦1勝。その1勝が宝もの', { n });
  return race ? tr('{n}戦{w}勝。{r}の1着は、ずっと忘れない', { n, w, r: race }) : tr(PLAIN_CLOSING[(n + w) % PLAIN_CLOSING.length]!, { n, w });
}

/** いちばんの勝ちの行。 */
function bestWinText(race: string, m: Memory): string {
  const sec = clockGap(m) ?? 0;
  return sec >= TOLD_SEC ? tr('{r}を、{m}秒差で勝った。いちばんの勝ち', { r: race, m: sec.toFixed(1) }) : tr('{r}を勝った。いちばんの勝ち', { r: race });
}

/** 勝てなかった G1 の行。 */
function g1Text(race: string, m: Memory): string {
  const behind = clockGap(m) ?? 0;
  const said = { r: race, p: placed(m.place ?? 0), m: behind.toFixed(1) };
  return behind > 0 ? tr('{r}（G1）は{p}着。1着まで、あと{m}秒だった', said) : tr('{r}（G1）は{p}着。1着と、同じタイムだった', said);
}

/** 「1着まで、あと〇秒」と言う、いちばん大きな差（秒。これより離れていたら、惜しいと言わない。closer-view.ts と同じ）。 */
const CLOSE_SEC = 3;
/** 勝てなかった重賞（G3・G2）の行。 */
function gradedText(race: string, m: Memory): string {
  const behind = clockGap(m) ?? 0;
  const said = { r: race, g: m.stage === 'g2' ? 'G2' : 'G3', p: placed(m.place ?? 0), m: behind.toFixed(1) };
  if (behind > CLOSE_SEC) return tr('{r}（{g}）は{p}着。表彰台にのぼった', said);
  return behind > 0 ? tr('{r}（{g}）は{p}着。1着まで、あと{m}秒だった', said) : tr('{r}（{g}）は{p}着。1着と、同じタイムだった', said);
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
/** 勝ちの着差の秒（結果の表と同じ数）。 */
const wonBy = (m: Memory): string => (clockGap(m) ?? 0).toFixed(1);
/** 勝ちの行に入れるもの。 */
const wonWith = (race: string, m: Memory): { r: string; m: string } => ({ r: race, m: wonBy(m) });

/** 勝ちに遠かった、最後の1戦の言い方: いちばん後ろ・G1 と最後の大舞台・ほかのレース（D460。「ビリだ。きれいごとで流さないで」）。 */
function farFinal({ isTail, cup, stage }: Memory): string {
  if (isTail) return '最後の {r} は{p}着。いちばん後ろで、走り終えた';
  return cup !== undefined || stage === 'kessho' ? '最後の {r} は{p}着。強い相手と走りきった' : '最後の {r} は{p}着。最後まで走りきった';
}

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
  if (place > CLOSE_FINAL_PLACE) return tr(farFinal(m), { r: race, p: placed(place) });
  const said = { r: race, p: placed(place), m: gap.toFixed(1) };
  return gap > 0 ? tr('最後の {r} は{p}着。1着まで、あと{m}秒だった', said) : tr('最後の {r} は{p}着。1着と、同じタイムだった', said);
}

/** 勝てなかった G1 の挑戦の行（着順のならび）。 */
function triesText(places: readonly number[]): string {
  if (places.length === 1) return tr('G1 に挑んで{p}着。大きな舞台だった', { p: placed(places[0]!) });
  const all = places.map((place) => (lang === 'en' ? placed(place) : `${String(place)}着`)).join(lang === 'en' ? ', ' : '・');
  return tr('G1 に{n}回挑んだ。{p}', { n: places.length, p: all });
}

/** 思い出の行の言葉（key ごと。upset は、人気薄での勝ち）。 */
const MEMORY_TEXT: Record<Memory['key'], (m: Memory, race: string, upset: Upset | null) => string> = {
  debutWin: (m) => tr(DEBUT_WON[m.how ?? 'plain'], { m: wonBy(m) }),
  debut: ({ n = 0 }) => tr(n <= GOOD_DEBUT_PLACE ? 'デビュー戦は{n}着。まずまずの出だし' : 'デビュー戦は{n}着。ほろにがいスタート', { n: placed(n) }),
  firstWin: (m) => {
    const { n = 0, losses = 0, how } = m;
    const first = tr(losses >= LONG_WAIT_LOSSES ? '{l}戦勝てずに、{n}戦目でついに1着' : '{n}戦目で、はじめての1着', { l: losses, n });
    return how ? `${first}${tr(FIRST_HOW[how], { m: wonBy(m) })}` : first;
  },
  reach: ({ n = 0, label = '' }) => tr('{n}戦目から{c}へ', { n, c: tr(label) }),
  climb: ({ n = 0, labels = [] }) => tr('{n}戦で、{c}のクラスへ上がった', { n, c: labels.map((x) => tr(x)).join(lang === 'en' ? ', ' : '・') }),
  awake: ({ place = 0 }, race) => tr(place === 1 ? '{r}で覚醒して、まとめて抜き去った' : '{r}で覚醒した。その日は{p}着', { r: race, p: placed(place) }),
  comeback: (_, race) => tr('{r}は、出だしでおくれながら差し切った', { r: race }),
  bigWin: (m, race) => tr('{r}で、{m}秒ちぎって圧勝', wonWith(race, m)),
  photoWin: (_, race) => tr('{r}は、くちばし差で勝ちきった', { r: race }),
  streak: ({ wins = 0 }) => tr(wins >= HOT_STREAK ? '{w}連勝。止まらない勢いだった' : '{w}連勝もした', { w: wins }),
  photoLoss: (_, race) => tr('{r}は、くちばし差の2着。くやしい', { r: race }),
  waza: ({ waza }, race) => tr('{r}で、わざ「{w}」を覚えた', { r: race, w: waza ? tr(WAZA_NAME[waza]) : '' }),
  cured: ({ kuse }, race) => tr('{r}で、{k}が直った', { r: race, k: kuse ? tr(KUSE_NAME[kuse]) : '' }),
  bestWin: (m, race) => bestWinText(race, m),
  g1close: (m, race) => g1Text(race, m),
  gradedClose: (m, race) => gradedText(race, m),
  g1tries: ({ places = [] }) => triesText(places),
  g1win: (m, race, upset) => upsetWhen(upset, 'G1')?.replace('G1', tr('{r}（G1）', { r: race })) ?? tr(G1_WON[m.how ?? 'plain'], wonWith(race, m)),
  final: (m, _, upset) => finalText(m, upset),
  notYet: () => tr('いちばん強くなるのは、まだこれからだった'),
  races: (m, race) => closingText(m, m.stage && raceTitle(m.stage, m.title) ? race : null),
};

/** その文を、画面に出しておく時間（ミリ秒。D460。「0.8秒に出た字が、1.6秒にはもう次の文」）。英語の1字は、日本語の半分に数える。待てない人は、絵をタップして進める。 */
export function readMs(text: string): number {
  const letters = lang === 'en' ? text.length / 2 : text.length;
  return Math.round(Math.min(ENDING_MS.longest, Math.max(ENDING_MS.shortest, ENDING_MS.read + ENDING_MS.letter * letters)));
}

/** 思い出の1行（文）。 */
export function memoryText(m: Memory, upset: Upset | null): string {
  // 見せ場のレースの呼び名（名前があれば名前、なければ「〇戦目」）
  const title = m.stage ? raceTitle(m.stage, m.title, lang === 'en') : null;
  const named = title !== null && lang === 'en' ? `the ${title}` : title;
  const race = named ?? tr('{n}戦目', { n: m.n ?? 0 });
  return MEMORY_TEXT[m.key](m, race, upset);
}

/** つなげる前の話ごとの言葉。 */
const LINKS: Record<MemoryLink['kind'], string> = { revenge: '{n}戦目に負けた、あのレースだった', brink: '{n}着以下なら、引退の日だった' };
/** 勝ちの行の下に足す、前の話（なければ空。D460）。 */
export const linkText = ({ link }: Memory): string => (link ? tr(LINKS[link.kind], { n: link.kind === 'brink' ? placed(link.n) : link.n }) : '');

/** お別れの絵に重ねる字（いちばん最後の場面で出す）: いちばん大きな勝ち・「〇〇、おつかれさま」・肩書きのハンコ。 */
function byeText(c: Career): string {
  const head = farewellHead(c);
  const line = head ? `<div class="dot hero-line">${trx(head)}</div>` : '';
  // 肩書きは、前半と後半のあいだだけで折る（「く／ちばし差の勝者」と、言葉の途中で折れていた）
  const title = careerTitle(c);
  const words = lang === 'en' ? [title.en] : [title.prefix, title.noun];
  return `<div class="end-bye">
      <div data-e-thanks hidden>${line}<div role="heading" aria-level="1" class="end-thanks dot"><span>${esc(c.name)}${lang === 'en' ? ',' : '、'}</span> <span>${tr('おつかれさま')}</span></div></div>
      <div class="end-stamp" data-e-stamp hidden><span class="small dot">${tr('肩書き')}</span><b class="dot">${words.map((word) => `<span class="nobr">${esc(word)}</span>`).join(' ')}</b></div>
    </div>`;
}

/** 戦績のマス（はじめは見えない。場所だけ先にとって、絵の大きさが途中で変わらないようにする）。 */
const cellHtml = ({ place }: RaceRecord): string => `<span class="cell wait p${String(Math.min(place, CELL_CLASSES))} dot">${String(place)}</span>`;

/** 1段に入るマスの数（いちばん狭い画面で）。 */
const ROW_CELLS = 9;
/** 戦績のマスの列の数: 1段に入らないときは、どの段もほぼ同じ数にそろえる（11個と2個に分かれ、いちばんの勝ちが2段目に落ちていた。D460）。 */
const columnsOf = (races: number): number => Math.ceil(races / Math.ceil(races / ROW_CELLS));

/** お別れの画面（HTML）。 */
export function endingHtml({ c }: EndingParts): string {
  return `<section class="ending" data-ending>
      ${stageHtml(tr('{name}のようす', { name: c.name }), byeText(c))}
      <div class="small end-strip-name"><span class="muted">${tr('1戦ごとの着順')}</span><button class="tap-hint dot" data-tap-hint>${tr('絵をタップで次へ')}</button></div>
      <div class="strip end-strip" data-e-strip style="--cols:${String(columnsOf(c.races.length))}">${c.races.map((race) => cellHtml(race)).join('')}</div>
      <div class="end-line" data-e-line role="log"></div>
    </section>
    ${stepsDock(tr('読み当てへ'))}`;
}

/** 「〇戦目」の見出しをつけない行: 自分で言う行（デビュー・初勝利・昇級）と、1つの日の話でない行。 */
const SELF_TOLD: ReadonlySet<Memory['key']> = new Set<Memory['key']>(['debut', 'debutWin', 'firstWin', 'reach', 'climb', 'g1tries', 'notYet', 'races']);
/** 何戦目の話かの、小さな見出し（text の中で、もう言っていれば空）。 */
export function whenText({ key, n }: Memory, text: string): string {
  const when = tr('{n}戦目', { n: n ?? 0 });
  return n === undefined || SELF_TOLD.has(key) || text.includes(when) ? '' : when;
}

/** レースの名前の中と、名前のすぐあとの「は」の前で折らない（「KAMO CUP／は8着」と折れていた）。 */
const together = (text: string): string => (lang === 'en' ? text : text.replaceAll('KAMO ', 'KAMO\u00A0').replaceAll(/ (?=[はをで])/g, '\u00A0'));

/** 場面を1つ出す: 景色・そこまでの戦績のマス・言葉。 */
function showScene(parts: EndingParts, stage: StagePlayer, find: Find, scene: ByeScene): void {
  const { memory, n, view, isRainy, isPeak } = scene;
  stage.show({ kind: 'bye', view, isRainy, joy: isPeak });
  const cells = [...find('[data-e-strip]').children];
  for (const [k, cell] of cells.entries()) {
    cell.classList.toggle('wait', k >= n);
    // いちばんの勝ちの日は、さいごまで光らせておく
    if (view === 'leave') cell.classList.toggle('now', cell.classList.contains('lit'));
    else cell.classList.toggle('now', k === n - 1);
  }
  if (isPeak) cells[n - 1]?.classList.add('lit');
  const text = memoryText(memory, parts.upset);
  const when = whenText(memory, text);
  const head = when && `<span class="end-when small dot">${when}</span>`;
  const kinds = [isPeak && 'end-peak', view === 'leave' && 'end-last'].filter(Boolean).join(' ');
  const link = linkText(memory);
  const more = link ? `<span class="end-link">${esc(link)}</span>` : '';
  find('[data-e-line]').innerHTML = `<p class="pop ${kinds}">${head}${esc(together(text))}${more}</p>`;
  parts.sound(isPeak ? 'win' : SCENE_SOUND[view]);
}

/** その場面を見せておく長さ（ミリ秒）。 */
const showMs = ({ memory, isPeak }: ByeScene, upset: Upset | null): number =>
  readMs(memoryText(memory, upset) + linkText(memory)) + (isPeak ? ENDING_MS.peak : 0);

/** お別れの場面: 思い出を1つずつ → おつかれさま → 肩書き。 */
function byeSteps(parts: EndingParts, stage: StagePlayer, find: Find): Step[] {
  const scenes = byeScenes(parts.c);
  return [
    ...scenes.map((scene, k): Step => {
      const wait = k === 0 ? ENDING_MS.first : showMs(scenes[k - 1]!, parts.upset);
      return [
        wait,
        () => {
          showScene(parts, stage, find, scene);
        },
      ];
    }),
    [
      ENDING_MS.thanks,
      () => {
        const hint = find('[data-tap-hint]');
        // キーボードで進めてきた人の場所を、下のボタンへうつす
        if (document.activeElement === hint) find('[data-end-skip]').focus();
        hint.hidden = true;
        find('[data-e-thanks]').hidden = false;
      },
    ],
    [
      ENDING_MS.stamp,
      () => {
        find('[data-e-stamp]').hidden = false;
        parts.sound('card');
      },
    ],
  ];
}

/** お別れの場面を始める（画面は endingHtml で出しておく）。返すのは、止める関数（画面を離れたとき）。 */
export function playEnding(root: HTMLElement, parts: EndingParts, done: () => void): () => void {
  let loud = true;
  const stage = startStage(root, parts.look, { kind: 'bye', view: 'debut', isRainy: false, joy: false });
  const heard: EndingParts = {
    ...parts,
    sound: (name) => {
      if (loud) parts.sound(name);
    },
  };
  const find: Find = (selector) => root.querySelector<HTMLElement>(selector)!;
  stage.fit(find('[data-e-line]'), UNDER_PICTURE);
  const halt = playSteps(root, {
    steps: byeSteps(heard, stage, find),
    done,
    quiet: () => {
      loud = false;
    },
    taps: [find('[data-stage]'), find('[data-tap-hint]')],
    // 夕日へ歩いていくのを見送ってから、次へのボタンを出す
    last: ENDING_MS.leave,
  });
  return () => {
    halt();
    stage.stop();
  };
}
