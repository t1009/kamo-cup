/**
 * KAMO CUP（カモカップ）の試作。カモのレース（サーバーなしで動く）。1ゲーム約3分。
 * 今日の卵 → かえる（名前をつける）→ レースを選ぶ（未勝利戦は3つから）→ 調教（アニメと手ごたえ）→ エサ（アニメと反応）→ 出走
 * → 未勝利戦は5戦まで → 勝てばトーナメント（上位2着が勝ち上がり）→ 決勝は予想して賭ける → 引退カード（答え合わせ）。
 */
import '../style.css';
import './duck.css';
import { COLORS, applyPalette, esc, px } from '../ui.ts';
import {
  advance, crowdBets, feed, newCareer, newspaperMarks, nextField, parimutuelOdds, raceOptions, rarityAmong, rarityPoints, revealLines,
  simulateRace, trainingFeel, DUCK_NAMES, FOOD_LABEL, MAIDEN_LIMIT, QUIRK_LABEL, SECTION_LABEL, SECTIONS, STAGE_LABEL, TRAINING_LABEL, WEATHER_LABEL,
  type Career, type Course, type Entrant, type Food, type RaceOption, type RaceResult, type Training, type Weather,
} from '../../core/duckrace.ts';
import { checkDuckName, DUCK_NAME_MAX } from '../../core/duckname.ts';
import wordsJson from '../../../content/words.json';
import { duckSvg, lookName } from './look.ts';
import { VIEW_W, VIEW_H, playRace } from './race-view.ts';
import { MINI_H, MINI_W, playMini } from './mini.ts';
import { HATCH_H, HATCH_W, startHatch } from './hatch.ts';

applyPalette();
const app = document.getElementById('app')!;

/** 試作で使う「あなた」の鍵（端末に保存。消えてもよい）。 */
function playerKey(): string {
  try {
    let k = localStorage.getItem('duck_key');
    if (!k) {
      k = Math.random().toString(36).slice(2, 10);
      localStorage.setItem('duck_key', k);
    }
    return k;
  } catch {
    return 'guest';
  }
}
const KEY = playerKey();
let date = new URLSearchParams(location.search).get('date') ?? '2026-11-12';
let career: Career | null = null;
let fast = false;
let stop: (() => void) | null = null;

const laneChip = (lane: number) => `<span class="lane l${lane} dot">${lane}</span>`;
const duck = (look: number, lane: number, scale: number, frame: 'run1' | 'swim1' | 'fly1' = 'run1') => `<span class="px">${duckSvg(look, lane, frame, COLORS, scale)}</span>`;
const jpDay = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
const WEATHER_ICON: Record<Weather, string> = { hare: 'taiyou', ame: 'kumo', kaze: 'kumo' };
const weatherTag = (w: Weather) => `<span class="wtag ${w} dot">${px(WEATHER_ICON[w], 1)}${WEATHER_LABEL[w]}</span>`;
/** コースの区間の帯（長さに比例）。 */
const courseBar = (c: Course, marker = false) =>
  `<div class="secbar">${c.segments.map((s) => `<span class="sec ${s.kind} dot" style="flex:${s.len}">${SECTION_LABEL[s.kind]}</span>`).join('')}${marker ? '<i class="marker" data-marker></i>' : ''}</div>`;

function scaleFor(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth, 480) / VIEW_W));
}
function mount(html: string): void {
  stop?.();
  stop = null;
  app.innerHTML = `<header class="top"><img class="kc-logo" src="/kamo-cup-header.png" alt="KAMO CUP" width="164" height="42"><span class="pt dot">試作</span></header>${html}`;
  window.scrollTo(0, 0);
}
function nextDay(d: string): string {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, 10);
}

// ---------------------------------------------------------------- 今日の卵

function eggScreen(): void {
  mount(`
    <div class="kc-title"><img src="/kamo-cup-title.png" alt="KAMO CUP カモカップ"></div>
    <div class="res-head dot">${jpDay(date)}の卵</div>
    <div class="egg-box"><canvas data-egg style="width:${HATCH_W * 6}px;height:${HATCH_H * 6}px"></canvas></div>
    <div class="center dot hatch-hint" data-hint>卵をタップして割ろう</div>
    <section class="frame small">今日の卵は、<b>全員に同じもの</b>が配られます。かえったカモの能力は見えません。
      調教の手ごたえ・エサの好み・区間タイム・実況から読んで、得意なコースと天気で未勝利脱出をねらってください。引退するときに答え合わせがあります。</section>
    <div class="btns"><button class="btn dot" data-demo>レースだけ見る</button><button class="btn dot" data-next-day>別の日の卵</button></div>
    <section class="frame small">流れ：未勝利戦（5戦まで。勝てなければ引退）→ トーナメント予選 → 準決勝（上位2着が勝ち上がり）→ 決勝（全員が予想して賭ける）→ 引退カード。
      1ゲームは約3分。順位と pt に入るのは、その日の1つ目の卵だけです（2つ目からは「おかわり」。本番では広告を見て遊べ、順位には入りません）。</section>`);
  // 何回で割れるかは、その日の卵で決まる（4〜6回）
  const next = newCareer(date, KEY);
  const taps = 4 + (next.look % 3);
  const hint = app.querySelector<HTMLElement>('[data-hint]')!;
  const say = ['コツン', 'ピシッ', 'ゆらゆら', 'パキッ', 'もうすこし'];
  stop = startHatch(app.querySelector('[data-egg]') as HTMLCanvasElement, COLORS, next.look, taps, (left) => {
    hint.textContent = left === 0 ? 'かえった！' : say[(taps - left - 1) % say.length]!;
  }, () => {
    career = next;
    introScreen();
  });
  app.querySelector('[data-demo]')!.addEventListener('click', () => demoRace());
  app.querySelector('[data-next-day]')!.addEventListener('click', () => {
    date = nextDay(date);
    eggScreen();
  });
}

function introScreen(): void {
  const c = career!;
  mount(`
    <div class="res-head dot">かえった！</div>
    <div class="intro">${duck(c.look, 0, 8)}</div>
    <section class="frame"><h2>名前をつける</h2>
      <div class="name-row"><input class="f dot" data-name maxlength="${DUCK_NAME_MAX}" value="${esc(c.name)}" aria-label="カモの名前"><button class="btn mini" data-suggest>ほかの案</button></div>
      <div class="small muted">ひらがな・カタカナ・漢字で${DUCK_NAME_MAX}文字まで。出走表・決勝・シェアカードに出ます。そのままでもかまいません。</div>
      <div class="err" data-err></div></section>
    <div class="center">
      <div class="small">見た目 #${String(c.look).padStart(3, '0')}　${esc(lookName(c.look) || 'ふつう')}</div>
      <div class="small muted">見た目は1000種類。人ごとに違い、強さとは関係しません。</div></div>
    <button class="go dot" data-go>未勝利戦へ</button>`);
  const input = app.querySelector<HTMLInputElement>('[data-name]')!;
  let k = DUCK_NAMES.indexOf(c.name);
  app.querySelector('[data-suggest]')!.addEventListener('click', () => {
    k = (k + 1) % DUCK_NAMES.length;
    input.value = DUCK_NAMES[k]!;
  });
  app.querySelector('[data-go]')!.addEventListener('click', async () => {
    const { missingChars } = await import('../../pixel/text.ts');
    const res = checkDuckName(input.value, (wordsJson as { ng: string[] }).ng, missingChars);
    if (!res.ok) {
      app.querySelector('[data-err]')!.textContent = res.reason;
      return;
    }
    career = { ...c, name: res.name };
    paddock();
  });
}

// ---------------------------------------------------------------- 出走前（レースを選ぶ → 調教 → エサ → 出走表）

function stripHtml(c: Career): string {
  const cells = c.races.map((r) => `<span class="cell p${Math.min(r.place, 4)} dot" title="${STAGE_LABEL[r.stage]}">${r.place}</span>`);
  return `<div class="strip">${cells.join('') || '<span class="muted small">まだ走っていません</span>'}</div>`;
}

function stageTitle(c: Career): string {
  const no = c.races.filter((r) => r.stage === 'maiden').length + 1;
  return c.stage === 'maiden' ? `未勝利戦 ${no}戦目（${MAIDEN_LIMIT}戦まで）` : STAGE_LABEL[c.stage];
}

function paddock(): void {
  const c = career!;
  const opts = raceOptions(c, KEY);
  const foodHistory = c.races.map((r) => r.food).filter((f): f is Food => !!f);
  let option: RaceOption | null = opts.length === 1 ? opts[0]! : null;
  let training: Training | null = null;
  let food: Food | null = null;
  let extraCond = 0;
  mount(`
    <div class="res-head dot">${esc(stageTitle(c))}</div>
    <section class="frame"><h2>${duck(c.look, 0, 2)}${esc(c.name)} のこれまで</h2>${stripHtml(c)}
      <div class="small muted">${c.races.length + 1}レース目　賞金 ${c.prize} pt${foodHistory.length ? `　これまでのエサ：${foodHistory.map((f) => FOOD_LABEL[f]).join('・')}` : ''}</div></section>
    <section class="frame step-box"><h2><span class="stepno dot">1</span>${opts.length > 1 ? '出るレースを選ぶ' : 'このレースに出ます'}</h2>
      <div class="opts-list">${opts.map((o, i) => `<button class="race-opt" data-o="${i}" aria-pressed="${opts.length === 1}">
        <span class="ro-head"><b>${esc(o.course.name)}</b>${weatherTag(o.weather)}</span>${courseBar(o.course)}<span class="small muted">${esc(o.course.note)}</span></button>`).join('')}</div></section>
    <section class="frame step-box"><h2><span class="stepno dot">2</span>調教（1つ選ぶ）</h2>
      <div class="train">${(['run', 'swim', 'fly', 'rest'] as Training[]).map((t) => `<button class="chip big" data-t="${t}" aria-pressed="false">${TRAINING_LABEL[t]}</button>`).join('')}</div>
      <div class="mini-box hide" data-mini-train><canvas data-c-train style="width:${MINI_W * 3}px;height:${MINI_H * 3}px"></canvas></div>
      <div class="feel" data-feel-train></div></section>
    <section class="frame step-box"><h2><span class="stepno dot">3</span>エサをあげる</h2>
      <div class="train">${(['pan', 'sakana', 'aona'] as Food[]).map((f) => `<button class="chip big" data-f="${f}" aria-pressed="false">${FOOD_LABEL[f]}</button>`).join('')}</div>
      <div class="mini-box hide" data-mini-food><canvas data-c-food style="width:${MINI_W * 3}px;height:${MINI_H * 3}px"></canvas></div>
      <div class="feel" data-feel-food></div></section>
    <div data-field></div>
    <button class="go dot" data-start disabled>レース・調教・エサを選ぶと出走できます</button>`);
  const goBtn = app.querySelector<HTMLButtonElement>('[data-start]')!;
  let fieldInfo: { field: Entrant[]; option: RaceOption; marks: string[]; odds: number[] | null; crowd: number[] | null } | null = null;
  let betLane: number | null = null;
  let trained = false;
  let fed = false;

  const refresh = () => {
    const ready = option && training && food && trained && fed;
    goBtn.disabled = !ready;
    goBtn.textContent = ready ? '出走！' : 'レース・調教・エサを選ぶと出走できます';
    if (!option || !training) {
      app.querySelector('[data-field]')!.innerHTML = '';
      return;
    }
    const { field } = nextField(c, KEY, training, option, extraCond);
    const marks = newspaperMarks(field, option.seed + 7, option.course);
    const final = c.stage === 'kessho';
    const bets = final ? crowdBets(marks, option.seed + 11) : null;
    const odds = bets ? parimutuelOdds(bets.stakes) : null;
    fieldInfo = { field, option, marks, odds, crowd: bets?.counts ?? null };
    app.querySelector('[data-field]')!.innerHTML = `
      <section class="frame"><h2><span class="stepno dot">4</span>出走表　${esc(option.course.name)} ${weatherTag(option.weather)}</h2>
        <table class="entries">${field.map((e, i) => `<tr class="${e.isPlayer ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td>
          <td>${esc(e.name)}${e.isPlayer ? '<span class="tag yellow">あなた</span>' : ''}</td><td class="mark dot">${marks[i] || ''}</td>${odds ? `<td class="r dot">${odds[i]!.toFixed(1)}倍</td>` : ''}</tr>`).join('')}</table>
        <div class="small muted">印は新聞の記者の予想（くせと得意な天気までは知らない）。${final ? '倍率は見物人300人（試作の仮の人たち）の賭けから。' : ''}</div></section>
      ${final ? `<section class="frame bet"><h2>決勝を予想する</h2>
        <div class="train">${field.map((e) => `<button class="chip big" data-b="${e.lane}" aria-pressed="${betLane === e.lane}">${e.lane} ${esc(e.name)}</button>`).join('')}</div>
        <div class="small muted">当てた人が少ないほど高配当（100pt を賭ける）。</div></section>` : ''}`;
    app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
      b.addEventListener('click', () => {
        betLane = Number(b.dataset.b);
        app.querySelectorAll('[data-b]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }));
  };

  app.querySelectorAll<HTMLButtonElement>('[data-o]').forEach((b) =>
    b.addEventListener('click', () => {
      option = opts[Number(b.dataset.o)]!;
      app.querySelectorAll('[data-o]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      refresh();
    }));
  // 調教は1回だけ（選び直しで手ごたえを何度も見られないようにする）
  app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) =>
    b.addEventListener('click', () => {
      if (training) return;
      const t = b.dataset.t as Training;
      training = t;
      app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((x) => {
        x.setAttribute('aria-pressed', String(x === b));
        x.disabled = x !== b;
      });
      const feelEl = app.querySelector<HTMLElement>('[data-feel-train]')!;
      app.querySelector<HTMLElement>('[data-mini-train]')!.classList.remove('hide');
      playMini(app.querySelector('[data-c-train]') as HTMLCanvasElement, { type: 'train', t }, c.look, COLORS, () => {
        const f = trainingFeel(c.ability, t, hashFor(c, 'train'));
        feelEl.innerHTML = `<span class="feel-mark dot m${f.mark === '◎' ? 1 : f.mark === '○' ? 2 : 3}">${f.mark}</span><span>${esc(f.text)}${t === 'rest' ? '' : `<br><span class="spark dot">＋ ${SECTION_LABEL[t]}が少し身についた</span>`}</span>`;
        trained = true;
        refresh();
      });
      refresh();
    }));
  app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) =>
    b.addEventListener('click', () => {
      if (food) return;
      const f = b.dataset.f as Food;
      food = f;
      app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((x) => {
        x.setAttribute('aria-pressed', String(x === b));
        x.disabled = x !== b;
      });
      const r = feed(c.ability, f, foodHistory, hashFor(c, 'food'));
      extraCond = r.cond;
      const feelEl = app.querySelector<HTMLElement>('[data-feel-food]')!;
      app.querySelector<HTMLElement>('[data-mini-food]')!.classList.remove('hide');
      playMini(app.querySelector('[data-c-food]') as HTMLCanvasElement, { type: 'food', f, mood: r.mood }, c.look, COLORS, () => {
        const mark = r.mood === 'love' ? '♥' : r.mood === 'sulk' ? '×' : '○';
        const effect = r.mood === 'love' ? '＋ 調子がぐんと上がった' : r.mood === 'sulk' ? '－ 調子が少し下がった' : '＋ 調子が少し上がった';
        feelEl.innerHTML = `<span class="feel-mark dot m${r.mood === 'love' ? 1 : r.mood === 'sulk' ? 3 : 2}">${mark}</span><span>${esc(r.text)}<br><span class="spark dot ${r.mood === 'sulk' ? 'down' : ''}">${effect}</span></span>`;
        fed = true;
        refresh();
      });
      refresh();
    }));
  goBtn.addEventListener('click', () => {
    if (!fieldInfo || !training || !food) return;
    const o = fieldInfo.option;
    const result = simulateRace(fieldInfo.field, o.seed, o.course, o.weather, true);
    raceScreen(fieldInfo.field, result, { title: stageTitle(c), course: o.course, weather: o.weather, training, food, marks: fieldInfo.marks, bet: betLane, odds: fieldInfo.odds, crowd: fieldInfo.crowd });
  });
  refresh();
}

/** その日のそのレースの、調教・エサのくじの種。 */
function hashFor(c: Career, what: string): number {
  let h = 0;
  for (const ch of `${KEY}:${c.date}:${c.races.length}:${what}`) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h;
}

// ---------------------------------------------------------------- レース

interface RaceCtx { title: string; course: Course; weather: Weather; training: Training | null; food: Food | null; marks: string[]; bet: number | null; odds: number[] | null; crowd: number[] | null }

function raceScreen(field: Entrant[], result: RaceResult, rc: RaceCtx): void {
  const scale = scaleFor();
  mount(`
    <div class="hud">
      <div class="hud-title dot">${esc(rc.title)}　${esc(rc.course.name)} ${weatherTag(rc.weather)}</div>
      ${courseBar(rc.course, true)}
      <div class="order" data-order></div>
    </div>
    <div class="race-wrap"><canvas data-canvas style="width:${VIEW_W * scale}px;height:${VIEW_H * scale}px"></canvas>
      <div class="photo dot hide" data-photo>写真判定</div></div>
    <div class="talk" data-talk></div>
    <div class="btns"><button class="btn dot" data-speed>${fast ? 'ふつうの速さ' : '2倍で見る'}</button><button class="btn dot" data-skip>結果へ</button></div>`);
  const talk = app.querySelector<HTMLElement>('[data-talk]')!;
  const orderEl = app.querySelector<HTMLElement>('[data-order]')!;
  const marker = app.querySelector<HTMLElement>('[data-marker]')!;
  const lines: string[] = [];
  let left = false;
  const done = () => {
    if (left) return;
    left = true;
    resultScreen(field, result, rc);
  };
  const play = playRace({
    canvas: app.querySelector('[data-canvas]') as HTMLCanvasElement,
    field, result, course: rc.course, weather: rc.weather, colors: COLORS, speed: () => (fast ? 2 : 1),
    onOrder: (order, leaderPos) => {
      orderEl.innerHTML = order.map((i) => `<span class="ochip">${laneChip(field[i]!.lane)}${field[i]!.isPlayer ? '<span class="you dot">▲</span>' : ''}</span>`).join('');
      marker.style.left = `${Math.min(100, (leaderPos / 300) * 100)}%`;
    },
    onEvent: (e) => {
      lines.unshift(`<div class="line">${px(e.who, 2, { flip: e.who === 'kitsune' })}<span>${esc(e.text)}</span></div>`);
      talk.innerHTML = lines.slice(0, 3).join('');
    },
    onPhoto: (on) => app.querySelector('[data-photo]')?.classList.toggle('hide', !on),
    onEnd: () => setTimeout(done, 1200),
  });
  stop = play.stop;
  app.querySelector('[data-speed]')!.addEventListener('click', (ev) => {
    fast = !fast;
    (ev.target as HTMLElement).textContent = fast ? 'ふつうの速さ' : '2倍で見る';
  });
  app.querySelector('[data-skip]')!.addEventListener('click', done);
}

// ---------------------------------------------------------------- 結果

function resultScreen(field: Entrant[], result: RaceResult, rc: RaceCtx): void {
  const me = field.findIndex((e) => e.isPlayer);
  const place = me >= 0 ? result.order.indexOf(me) + 1 : 0;
  const kinds = SECTIONS.filter((s) => rc.course.segments.some((g) => g.kind === s));
  const best = kinds.map((s) => Math.min(...result.splits.map((x) => x[SECTIONS.indexOf(s)]!)));
  const rows = result.order.map((i, k) => {
    const e = field[i]!;
    return `<tr class="${e.isPlayer ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${laneChip(e.lane)}</td><td>${esc(e.name)}</td>${kinds.map((s, j) => {
      const v = result.splits[i]![SECTIONS.indexOf(s)]!;
      return `<td class="r dot ${v === best[j] ? 'best' : ''}">${v.toFixed(1)}</td>`;
    }).join('')}</tr>`;
  });
  let betText = '';
  if (rc.odds && rc.crowd) {
    const winIdx = result.order[0]!;
    const winner = field[winIdx]!;
    const losers = rc.crowd.reduce((a, b) => a + b, 0) - rc.crowd[winIdx]!;
    const meCrowd = me >= 0 ? rc.crowd[me]! : 0;
    betText = `<section class="frame"><h2>決勝の予想</h2><div class="small">
      ${rc.bet === null ? '予想はしませんでした。' : rc.bet === winner.lane ? `<b class="hit">的中！</b> ${winner.lane}番に100pt → ${Math.floor(100 * rc.odds[winIdx]!)}pt` : `はずれ（${rc.bet}番）。`}<br>
      見物人300人のうち、当てたのは ${rc.crowd[winIdx]}人。${losers}人がカモになりました。<br>
      ${me >= 0 && place !== 1 && meCrowd > 0 ? `あなたのカモに賭けた ${meCrowd}人も、カモになりました。` : ''}${me >= 0 && place === 1 ? `あなたのカモに賭けた ${meCrowd}人が当てました。` : ''}</div></section>`;
  }
  const c = career;
  const demo = !c || me < 0;
  const up = !demo && ((c.stage === 'maiden' && place === 1) || ((c.stage === 'yosen' || c.stage === 'junkessho') && place <= 2));
  mount(`
    <div class="res-head dot">${esc(rc.title)} 結果</div>
    ${demo ? '' : `<div class="center"><div class="badge dot ${up || place === 1 ? '' : 'gray'}">${place}着</div></div>`}
    <section class="frame"><h2>着順と区間タイム（秒）　${esc(rc.course.name)} ${weatherTag(rc.weather)}</h2>
      <table class="final splits"><tr><td></td><td></td><td></td>${kinds.map((s) => `<td class="r dot">${SECTION_LABEL[s]}</td>`).join('')}</tr>${rows.join('')}</table>
      <div class="small muted">黄色はその区間でいちばん速かったカモ。あなたのカモがどこで速いかが、能力を読む手がかりです。</div></section>
    ${betText}
    <button class="go dot" data-next>${demo ? 'もう1レース' : '次へ'}</button>
    ${demo ? '<div class="btns"><button class="btn dot" data-home>卵にもどる</button></div>' : ''}`);
  app.querySelector('[data-home]')?.addEventListener('click', () => eggScreen());
  app.querySelector('[data-next]')!.addEventListener('click', () => {
    if (demo || !c) return demoRace();
    career = advance(c, { stage: c.stage, place, training: rc.training ?? 'rest', splits: result.splits[me]!, course: rc.course.id, weather: rc.weather, food: rc.food ?? undefined });
    if (career.stage === 'retired') retireScreen(rc.crowd && me >= 0 ? rc.crowd[me]! : null, place);
    else stageScreen(c.stage, place);
  });
}

/** 勝ち上がり・負けの合間の画面。 */
function stageScreen(prev: string, place: number): void {
  const c = career!;
  const up = c.stage !== prev;
  mount(`
    <div class="res-head dot">${up ? '勝ち上がり！' : '次のレースへ'}</div>
    <div class="intro">${duck(c.look, 0, 6, up ? 'fly1' : 'run1')}</div>
    <section class="frame small center">${up ? `${place}着で<b>${STAGE_LABEL[c.stage]}</b>へ。賞金 ${c.prize} pt` : `${place}着。未勝利戦はあと ${MAIDEN_LIMIT - c.races.length} 戦。得意そうなコースと天気を選んでみましょう`}</section>
    <button class="go dot" data-go>${STAGE_LABEL[c.stage]}へ</button>`);
  app.querySelector('[data-go]')!.addEventListener('click', () => paddock());
}

// ---------------------------------------------------------------- 引退カード

function retireScreen(backers: number | null, lastPlace: number): void {
  const c = career!;
  mount(`<div class="res-head dot">引退</div><div class="boot">同じ卵から生まれた1,500羽と比べています…</div>`);
  setTimeout(() => {
    const rare = rarityAmong(c, 1500);
    const pt = rarityPoints(rare.topPercent);
    const head = c.endReason === 'mishori' ? '未勝利のまま引退' : c.endReason === 'haitai' ? `${STAGE_LABEL[c.races[c.races.length - 1]!.stage]}で敗退` : `決勝 ${lastPlace}着`;
    const bars = (['run', 'swim', 'fly', 'stamina'] as const).map((k) => {
      const v = Math.round(c.ability[k]);
      const label = k === 'stamina' ? '持久' : SECTION_LABEL[k];
      return `<div class="abar"><span class="dot">${label}</span><span class="track">${Array.from({ length: 10 }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span><span class="dot">${v}</span></div>`;
    }).join('');
    const reveal = revealLines(c.ability);
    mount(`
      <div class="res-head dot">引退カード</div>
      <section class="retire">
        <div class="rc-top dot"><span>KAMO CUP</span><span>${jpDay(c.date)}の卵</span></div>
        <div class="rc-main">${duck(c.look, 0, 5)}<div><div class="dot name">${esc(c.name)}</div><div class="small">#${String(c.look).padStart(3, '0')} ${esc(lookName(c.look) || 'ふつう')}</div>
          <div class="badge dot small-badge ${c.endReason === 'mishori' ? 'gray' : ''}">${esc(head)}</div></div></div>
        ${stripHtml(c)}
        <div class="rc-rare dot">同じ卵の1,500羽中 <b>上位 ${rare.topPercent}%</b></div>
        <div class="rc-reveal dot">${esc(reveal[0]!)}</div>
        ${backers !== null && lastPlace !== 1 ? `<div class="small center">決勝であなたのカモに賭けた ${backers}人が、カモになった</div>` : ''}
      </section>
      <section class="frame"><h2>答え合わせ（隠れていた能力）</h2>${bars}
        <div class="small">${reveal.map(esc).join('<br>')}<br>くせ：${esc(QUIRK_LABEL[c.ability.quirk])}</div></section>
      <section class="frame small">賞金 ${c.prize} pt ＋ 珍しさ ${pt} pt（上位${rare.topPercent}%）。試作の比べる相手は、同じ卵をでたらめに育てた1,500羽。本番では、その日に同じ卵を育てた全員と比べます。</section>
      <button class="go dot" data-again>もう1つ（おかわり）</button>
      <div class="small muted center" style="margin:6px 16px 0">試作では次の日の卵を出します。本番の「おかわり」をどの卵にするかは検討中です。</div>`);
    app.querySelector('[data-again]')!.addEventListener('click', () => {
      date = nextDay(c.date);
      career = null;
      eggScreen();
    });
  }, 50);
}

// ---------------------------------------------------------------- デモ（レースだけ）

function demoRace(): void {
  const key = `demo-${Math.floor(Math.random() * 1e9)}`;
  const tmp = newCareer(date, key);
  const option = raceOptions(tmp, key)[Math.floor(Math.random() * 3)]!;
  const { field } = nextField({ ...tmp, stage: 'junkessho' }, key, 'rest', option);
  const f = field.map((e) => ({ ...e, isPlayer: false, name: e.isPlayer ? 'ゲスト' : e.name }));
  raceScreen(f, simulateRace(f, option.seed, option.course, option.weather, true), { title: 'レースだけ見る', course: option.course, weather: option.weather, training: null, food: null, marks: [], bet: null, odds: null, crowd: null });
}

eggScreen();
