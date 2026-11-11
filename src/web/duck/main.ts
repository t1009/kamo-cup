/**
 * カモのレースの試作（サーバーなしで動く）。
 * 今日の卵 → かえる → 調教を選んで出走（未勝利戦は5戦まで）→ 勝てばトーナメント（上位2着が勝ち上がり）→ 決勝は予想して賭ける → 引退カード。
 */
import '../style.css';
import './duck.css';
import { COLORS, applyPalette, esc, px } from '../ui.ts';
import {
  advance, crowdBets, newCareer, newspaperMarks, nextField, parimutuelOdds, rarityAmong, rarityPoints, simulateRace,
  MAIDEN_LIMIT, QUIRK_LABEL, SECTION_LABEL, SECTIONS, STAGE_LABEL, TRAINING_LABEL,
  type Career, type Entrant, type RaceResult, type Training,
} from '../../core/duckrace.ts';
import { LANE_COLOR, duckSvg, lookName } from './look.ts';
import { VIEW_W, playRace } from './race-view.ts';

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
let stopRace: (() => void) | null = null;

const laneChip = (lane: number) => `<span class="lane l${lane} dot">${lane}</span>`;
const duck = (look: number, lane: number, scale: number, frame: 'run1' | 'swim1' | 'fly1' = 'run1') => `<span class="px">${duckSvg(look, lane, frame, COLORS, scale)}</span>`;
const jpDay = (d: string) => `${Number(d.slice(5, 7))}月${Number(d.slice(8, 10))}日`;
function scaleFor(): number {
  return Math.max(1, Math.floor(Math.min(window.innerWidth, 480) / VIEW_W));
}
function mount(html: string): void {
  stopRace?.();
  stopRace = null;
  app.innerHTML = `<header class="top"><span class="logo dot">まさか中継 カモ杯</span><span class="pt dot">試作</span></header>${html}`;
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- 今日の卵

function eggScreen(): void {
  mount(`
    <div class="res-head dot">${jpDay(date)}の卵</div>
    <div class="egg-box"><span class="egg">${px('tamago', 8)}</span></div>
    <section class="frame small">今日の卵は、<b>全員に同じもの</b>が配られます。かえったカモの能力は見えません。
      走りっぷり・区間タイム・新聞の印・実況のひとことから読んでください。引退するときに答え合わせがあります。</section>
    <button class="go dot" data-hatch>卵をかえす</button>
    <div class="btns"><button class="btn dot" data-demo>レースだけ見る</button><button class="btn dot" data-next-day>別の日の卵</button></div>
    <section class="frame small">流れ：未勝利戦（5戦まで。勝てなければ引退）→ トーナメント予選 → 準決勝（上位2着が勝ち上がり）→ 決勝（全員が予想して賭ける）→ 引退カード。
      1ゲームは約3分。順位と pt に入るのは、その日の1つ目の卵だけです（2つ目からは「おかわり」。本番では広告を見て遊べ、順位には入りません）。</section>`);
  app.querySelector('[data-hatch]')!.addEventListener('click', () => {
    const egg = app.querySelector('.egg') as HTMLElement;
    egg.classList.add('crack');
    setTimeout(() => {
      career = newCareer(date, KEY);
      introScreen();
    }, 900);
  });
  app.querySelector('[data-demo]')!.addEventListener('click', () => demoRace());
  app.querySelector('[data-next-day]')!.addEventListener('click', () => {
    const d = new Date(`${date}T00:00:00Z`);
    d.setUTCDate(d.getUTCDate() + 1);
    date = d.toISOString().slice(0, 10);
    eggScreen();
  });
}

function introScreen(): void {
  const c = career!;
  mount(`
    <div class="res-head dot">かえった！</div>
    <div class="intro">${duck(c.look, 0, 8)}</div>
    <div class="center"><div class="dot name">${esc(c.name)}</div>
      <div class="small">見た目 #${String(c.look).padStart(3, '0')}　${esc(lookName(c.look) || 'ふつう')}</div>
      <div class="small muted">見た目は1000種類。人ごとに違い、強さとは関係しません。</div></div>
    <section class="frame small">能力は見えません。最初の未勝利戦では、陸・水・空のどこで伸びるかをよく見てください。</section>
    <button class="go dot" data-go>未勝利戦へ</button>`);
  app.querySelector('[data-go]')!.addEventListener('click', () => paddock());
}

// ---------------------------------------------------------------- 出走前（調教と出走表）

function stripHtml(c: Career): string {
  const cells = c.races.map((r) => `<span class="cell p${Math.min(r.place, 4)} dot" title="${STAGE_LABEL[r.stage]}">${r.place}</span>`);
  return `<div class="strip">${cells.join('') || '<span class="muted small">まだ走っていません</span>'}</div>`;
}

function paddock(): void {
  const c = career!;
  const maidenNo = c.races.filter((r) => r.stage === 'maiden').length + 1;
  const stageText = c.stage === 'maiden' ? `未勝利戦 ${maidenNo}戦目（${MAIDEN_LIMIT}戦まで）` : STAGE_LABEL[c.stage];
  let training: Training = 'run';
  mount(`
    <div class="res-head dot">${esc(stageText)}</div>
    <section class="frame"><h2>${duck(c.look, 0, 2)}${esc(c.name)} のこれまで</h2>${stripHtml(c)}
      <div class="small muted">${c.races.length + 1}レース目　賞金 ${c.prize} pt</div></section>
    <section class="frame"><h2>きょうの調教（1つ選ぶ）</h2>
      <div class="train">${(['run', 'swim', 'fly', 'rest'] as Training[]).map((t) => `<button class="chip big" data-t="${t}" aria-pressed="${t === training}">${TRAINING_LABEL[t]}</button>`).join('')}</div>
      <div class="small muted">選んだ区間がこのレースで少し伸び、少しずつ身につきます。ひと休みは調子が上がります。</div></section>
    <div data-field></div>
    <button class="go dot" data-start>出走！</button>`);
  const renderField = () => {
    const { field, seed } = nextField(c, KEY, training);
    const marks = newspaperMarks(field, seed + 7);
    const final = c.stage === 'kessho';
    const bets = final ? crowdBets(marks, seed + 11) : null;
    const odds = bets ? parimutuelOdds(bets.stakes) : null;
    app.querySelector('[data-field]')!.innerHTML = `
      <section class="frame"><h2>出走表</h2>
        <table class="entries">${field.map((e, i) => `<tr class="${e.isPlayer ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td>
          <td>${esc(e.name)}${e.isPlayer ? '<span class="tag yellow">あなた</span>' : ''}</td><td class="mark dot">${marks[i] || ''}</td>${odds ? `<td class="r dot">${odds[i]!.toFixed(1)}倍</td>` : ''}</tr>`).join('')}</table>
        <div class="small muted">印は新聞の記者の予想（くせまでは知らない）。${final ? '倍率は見物人300人（試作の仮の人たち）の賭けから。' : ''}</div></section>
      ${final ? `<section class="frame bet"><h2>決勝を予想する</h2>
        <div class="train">${field.map((e) => `<button class="chip big" data-b="${e.lane}" aria-pressed="false">${e.lane} ${esc(e.name)}</button>`).join('')}</div>
        <div class="small muted">当てた人が少ないほど高配当（100pt を賭ける）。</div></section>` : ''}`;
    return { field, seed, marks, bets, odds };
  };
  let info = renderField();
  let betLane: number | null = null;
  const bindBet = () => app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
    b.addEventListener('click', () => {
      betLane = Number(b.dataset.b);
      app.querySelectorAll('[data-b]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    }));
  bindBet();
  app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) =>
    b.addEventListener('click', () => {
      training = b.dataset.t as Training;
      app.querySelectorAll('[data-t]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      info = renderField();
      bindBet();
    }));
  app.querySelector('[data-start]')!.addEventListener('click', () => {
    const result = simulateRace(info.field, info.seed, true);
    raceScreen(info.field, result, { title: stageText, training, marks: info.marks, bet: betLane, odds: info.odds, crowd: info.bets?.counts ?? null });
  });
}

// ---------------------------------------------------------------- レース

interface RaceCtx { title: string; training: Training | null; marks: string[]; bet: number | null; odds: number[] | null; crowd: number[] | null }

function raceScreen(field: Entrant[], result: RaceResult, rc: RaceCtx): void {
  const scale = scaleFor();
  mount(`
    <div class="hud">
      <div class="hud-title dot">${esc(rc.title)}</div>
      <div class="secbar">${SECTIONS.map((s) => `<span class="sec ${s} dot">${SECTION_LABEL[s]}</span>`).join('')}<i class="marker" data-marker></i></div>
      <div class="order" data-order></div>
    </div>
    <div class="race-wrap"><canvas data-canvas style="width:${VIEW_W * scale}px;height:${112 * scale}px"></canvas>
      <div class="photo dot hide" data-photo>写真判定</div></div>
    <div class="talk" data-talk></div>
    <div class="btns"><button class="btn dot" data-speed>${fast ? 'ふつうの速さ' : '2倍で見る'}</button><button class="btn dot" data-skip>結果へ</button></div>`);
  const talk = app.querySelector<HTMLElement>('[data-talk]')!;
  const orderEl = app.querySelector<HTMLElement>('[data-order]')!;
  const marker = app.querySelector<HTMLElement>('[data-marker]')!;
  const lines: string[] = [];
  const done = () => resultScreen(field, result, rc);
  const play = playRace({
    canvas: app.querySelector('[data-canvas]') as HTMLCanvasElement,
    field, result, colors: COLORS, speed: () => (fast ? 2 : 1),
    onOrder: (order, leaderPos) => {
      orderEl.innerHTML = order.map((i) => laneChip(field[i]!.lane)).join('');
      marker.style.left = `${Math.min(100, (leaderPos / 300) * 100)}%`;
    },
    onEvent: (e) => {
      lines.unshift(`<div class="line">${px(e.who, 2, { flip: e.who === 'kitsune' })}<span>${esc(e.text)}</span></div>`);
      talk.innerHTML = lines.slice(0, 3).join('');
    },
    onPhoto: (on) => app.querySelector('[data-photo]')?.classList.toggle('hide', !on),
    onEnd: () => setTimeout(done, 1200),
  });
  stopRace = play.stop;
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
  const best = [0, 1, 2].map((s) => Math.min(...result.splits.map((x) => x[s]!)));
  const rows = result.order.map((i, k) => {
    const e = field[i]!;
    return `<tr class="${e.isPlayer ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${laneChip(e.lane)}</td><td>${esc(e.name)}</td>${result.splits[i]!.map((v, s) => `<td class="r dot ${v === best[s] ? 'best' : ''}">${v.toFixed(1)}</td>`).join('')}</tr>`;
  });
  let betText = '';
  if (rc.odds && rc.crowd) {
    const winner = field[result.order[0]!]!;
    const winIdx = result.order[0]!;
    const losers = rc.crowd.reduce((a, b) => a + b, 0) - rc.crowd[winIdx]!;
    const meCrowd = me >= 0 ? rc.crowd[me]! : 0;
    betText = `<section class="frame"><h2>決勝の予想</h2><div class="small">
      ${rc.bet === null ? '予想はしませんでした。' : rc.bet === winner.lane ? `<b class="hit">的中！</b> ${winner.lane}番に100pt → ${Math.floor(100 * rc.odds[winIdx]!)}pt` : `はずれ（${rc.bet}番）。`}<br>
      見物人300人のうち、当てたのは ${rc.crowd[winIdx]}人。${losers}人がカモになりました。<br>
      ${me >= 0 && place !== 1 && meCrowd > 0 ? `あなたのカモに賭けた ${meCrowd}人も、カモになりました。` : ''}${me >= 0 && place === 1 ? `あなたのカモに賭けた ${meCrowd}人が当てました。` : ''}</div></section>`;
  }
  const demo = !career || me < 0;
  mount(`
    <div class="res-head dot">${esc(rc.title)} 結果</div>
    ${demo ? '' : `<div class="center"><div class="badge dot ${place === 1 ? '' : place <= 2 && career!.stage !== 'maiden' ? '' : 'gray'}">${place}着</div></div>`}
    <section class="frame"><h2>着順と区間タイム（秒）</h2>
      <table class="final splits"><tr><td></td><td></td><td></td>${SECTIONS.map((s) => `<td class="r dot">${SECTION_LABEL[s]}</td>`).join('')}</tr>${rows.join('')}</table>
      <div class="small muted">黄色はその区間でいちばん速かったカモ。あなたのカモがどこで速いかが、能力を読む手がかりです。</div></section>
    ${betText}
    <button class="go dot" data-next>${demo ? 'もう1レース' : '次へ'}</button>
    ${demo ? '<div class="btns"><button class="btn dot" data-home>卵にもどる</button></div>' : ''}`);
  app.querySelector('[data-home]')?.addEventListener('click', () => eggScreen());
  app.querySelector('[data-next]')!.addEventListener('click', () => {
    if (demo) return demoRace();
    const c = career!;
    career = advance(c, { stage: c.stage, place, training: rc.training ?? 'rest', splits: result.splits[me]! });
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
    <section class="frame small center">${up ? `${place}着で<b>${STAGE_LABEL[c.stage]}</b>へ。賞金 ${c.prize} pt` : `${place}着。未勝利戦はあと ${MAIDEN_LIMIT - c.races.length} 戦`}</section>
    <button class="go dot" data-go>${STAGE_LABEL[c.stage]}の出走表へ</button>`);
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
    mount(`
      <div class="res-head dot">引退カード</div>
      <section class="retire">
        <div class="rc-top dot"><span>まさか中継 カモ杯</span><span>${jpDay(c.date)}の卵</span></div>
        <div class="rc-main">${duck(c.look, 0, 5)}<div><div class="dot name">${esc(c.name)}</div><div class="small">#${String(c.look).padStart(3, '0')} ${esc(lookName(c.look) || 'ふつう')}</div>
          <div class="badge dot small-badge ${c.endReason === 'mishori' ? 'gray' : ''}">${esc(head)}</div></div></div>
        ${stripHtml(c)}
        <div class="rc-rare dot">同じ卵の1,500羽中 <b>上位 ${rare.topPercent}%</b></div>
        ${backers !== null && lastPlace !== 1 ? `<div class="small center">決勝であなたのカモに賭けた ${backers}人が、カモになった</div>` : ''}
      </section>
      <section class="frame"><h2>答え合わせ（隠れていた能力）</h2>${bars}<div class="small">くせ：${esc(QUIRK_LABEL[c.ability.quirk])}</div></section>
      <section class="frame small">賞金 ${c.prize} pt ＋ 珍しさ ${pt} pt（上位${rare.topPercent}%）。試作の比べる相手は、同じ卵をでたらめに育てた1,500羽。本番では、その日に同じ卵を育てた全員と比べます。</section>
      <button class="go dot" data-again>もう1つ（おかわり）</button>
      <div class="small muted center" style="margin:6px 16px 0">試作では次の日の卵を出します。本番の「おかわり」をどの卵にするかは検討中です。</div>`);
    app.querySelector('[data-again]')!.addEventListener('click', () => {
      const d = new Date(`${c.date}T00:00:00Z`);
      d.setUTCDate(d.getUTCDate() + 1);
      date = d.toISOString().slice(0, 10);
      career = null;
      eggScreen();
    });
  }, 50);
}

// ---------------------------------------------------------------- デモ（レースだけ）

function demoRace(): void {
  const seed = Math.floor(Math.random() * 1e9);
  const tmp = newCareer(date, `demo-${seed}`);
  const { field } = nextField({ ...tmp, stage: 'junkessho' }, `demo-${seed}`, 'rest');
  const f = field.map((e) => ({ ...e, isPlayer: false, name: e.isPlayer ? 'ゲスト' : e.name }));
  raceScreen(f, simulateRace(f, seed, true), { title: 'レースだけ見る', training: null, marks: [], bet: null, odds: null, crowd: null });
}

void LANE_COLOR;
eggScreen();
