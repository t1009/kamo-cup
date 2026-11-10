/**
 * まさか中継の画面（Vite でまとめる素の TypeScript）。
 * きょうのお題 → 賭ける → 締切 → 報告・確定 → 結果発表 → シェアカード の流れと、ルーターを持つ。
 */
import './style.css';
import { SPRITES } from '../generated/art.ts';
import { COLORS, RESULT_LABEL, api, applyPalette, categoryIcon, esc, jpDate, jpTime, mount, now, px, remain, scene, syncClock, toast, track } from './ui.ts';
import { pages } from './pages.ts';

applyPalette();

// ---------------------------------------------------------------- 型（API の応答）

export interface DuoPick { who: 'kuma' | 'kitsune'; option: number; comment: string; hit?: boolean }
interface OdaiBase {
  id: number; date: string; title: string; resultTitle: string; options: string[]; category: string | null; scene: string | null;
  template: string | null; eventLabel: string | null; judgeRule: string | null; authorName: string | null; npcPicks: DuoPick[];
  publishAt: string; fogAt: string; closeAt: string; status: string;
}
interface OpenOdai extends OdaiBase {
  participants: number; fog: boolean; odds: number[] | null; shares: number[] | null; trend: number[];
  mine: null | { option: number; stake: number; reason: string | null };
}
interface JudgingOdai extends OdaiBase { mine: null | { option: number; stake: number }; reported: boolean; reports: number }
interface Today {
  open: OpenOdai[]; judging: JudgingOdai[]; recent: Array<{ id: number; title: string; status: string }>;
  next: null | { date: string; publishAt: string; title: string };
  me: { hasNameplate: boolean; name: string | null; needInvite: boolean };
  reasons: string[]; serverNow: string;
}
export interface Mine {
  kind: string; label: string; headline: string; boast: string; topPercent: number | null; hitCount: number; humanCount: number;
  option: number; stake: number; payout: number; net: number; streak: { days: number; holders: number } | null;
}
type NextOdai = null | { id: number; title: string; close_at: string };
export type Result =
  | (OdaiBase & { status: 'settled'; outcome: number; answer: string; optionCounts: number[]; finalOdds: number[]; humanCount: number; hitCount: number;
      multiplier: number; leastPopular: boolean; judgeNote: string | null; reportCount: number; mine: Mine | null; next: NextOdai })
  | (OdaiBase & { status: 'void'; judgeNote: string | null; next: NextOdai })
  | (OdaiBase & { status: 'open' | 'closed' | 'settling'; next: NextOdai });

export const DUO: Record<'kuma' | 'kitsune', string> = { kuma: '本命のクマ', kitsune: '大穴のキツネ' };

// ---------------------------------------------------------------- ルーター

let timers: number[] = [];
export function every(ms: number, fn: () => void): void {
  timers.push(window.setInterval(fn, ms));
}
export function later(ms: number, fn: () => void): void {
  timers.push(window.setTimeout(fn, ms));
}

type Page = (params: string[]) => Promise<void>;
const routes: Array<[RegExp, Page, string]> = [
  [/^\/$/, home, 'today'],
  [/^\/r\/(\d+)$/, result, 'today'],
  [/^\/card\/(\d+)$/, card, 'today'],
  [/^\/trends$/, pages.trends, 'trends'],
  [/^\/rank$/, pages.rank, 'rank'],
  [/^\/room$/, pages.rooms, 'room'],
  [/^\/room\/([a-z0-9]+)$/, pages.room, 'room'],
  [/^\/box$/, pages.box, 'box'],
  [/^\/help$/, pages.help, 'today'],
  [/^\/feedback$/, pages.feedback, 'today'],
  [/^\/admin$/, pages.admin, ''],
];

export async function route(): Promise<void> {
  timers.forEach((t) => clearInterval(t));
  timers = [];
  const path = location.pathname.replace(/\/+$/, '') || '/';
  for (const [re, page, tab] of routes) {
    const m = re.exec(path);
    if (!m) continue;
    renderNav(tab);
    try {
      await page(m.slice(1));
    } catch (e) {
      mount(`${topBar('')}<div class="frame"><h2>うまく表示できませんでした</h2><p>${esc((e as Error).message)}</p><p><a href="/" data-link>きょうのお題へ</a></p></div>`);
    }
    return;
  }
  renderNav('');
  mount(`${topBar('')}<div class="frame"><h2>ページが見つかりません</h2><p><a href="/" data-link>きょうのお題へ</a></p></div>`);
}

export function go(path: string): void {
  history.pushState(null, '', path);
  void route();
}

document.addEventListener('click', (e) => {
  const a = (e.target as HTMLElement).closest('a[data-link]') as HTMLAnchorElement | null;
  if (!a || e.metaKey || e.ctrlKey) return;
  e.preventDefault();
  go(a.getAttribute('href')!);
});
window.addEventListener('popstate', () => void route());

function renderNav(tab: string): void {
  const items: Array<[string, string, string, string]> = [
    ['today', '/', 'きょう', px('onair', 1)],
    ['trends', '/trends', '傾向', px('icon-sei', 2, { on: 'dark' })],
    ['rank', '/rank', '順位', px('icon-juni', 2)],
    ['room', '/room', 'ルーム', px('icon-heya', 2, { on: 'dark' })],
    ['box', '/box', 'お題箱', px('icon-fukidashi', 2, { on: 'dark' })],
  ];
  document.getElementById('nav')!.innerHTML = items
    .map(([k, href, label, icon]) => `<a href="${href}" data-link class="${k === tab ? 'on' : ''}"><span class="ni">${icon}</span>${label}</a>`)
    .join('');
}

export function topBar(right: string): string {
  return `<header class="top"><a class="logo dot" href="/" data-link>まさか中継</a><div class="pt dot">${right}</div></header>`;
}

/** 放送ブース（本命のクマと大穴のキツネ）と、下に流れるテロップ。 */
export function booth(telop: string): string {
  const lights = [[20, 14], [80, 30], [150, 10], [250, 40], [310, 18], [205, 26]].map(([l, t]) => `<i style="left:${l}px;top:${t}px"></i>`).join('');
  return `<section class="booth" aria-label="放送ブース">
      <div class="win">${lights}</div>
      <div class="lamp">${px('onair', 3)}</div>
      <div class="kuma">${px('kuma', 4)}</div><div class="kitsune">${px('kitsune', 4, { flip: true })}</div>
      <div class="m1">${px('maiku', 2)}</div><div class="m2">${px('maiku', 2, { flip: true })}</div>
      <div class="desk"></div>
      <span class="ntag dot l">本命のクマ</span><span class="ntag dot r">大穴のキツネ</span>
    </section>
    <div class="telop"><span>${telop}</span></div>`;
}

// ---------------------------------------------------------------- きょうのお題

/** 解説の2人の予想。 */
function duoPanel(o: { npcPicks: DuoPick[]; options: string[] }, showHit = false): string {
  if (!o.npcPicks.length) return '';
  return `<section class="panel"><h2>解説の2人の予想<span class="muted">（人数には入りません）</span></h2>${o.npcPicks
    .map((n) => `<div class="who">${px(n.who, 2, { flip: n.who === 'kitsune' })}<span>${DUO[n.who]} →<b>${esc(o.options[n.option])}</b>${showHit ? (n.hit ? '<span class="hit">的中</span>' : '<span class="muted">はずれ</span>') : `「${esc(n.comment)}」`}</span></div>`)
    .join('')}</section>`;
}

/** 傾向の1行（これまでの回数）。 */
function trendLine(o: OpenOdai): string {
  const total = o.trend.reduce((a, b) => a + b, 0);
  if (!total) return `<div class="trend">傾向：このお題はまだ記録がありません。<a href="/trends" data-link>ほかの傾向</a></div>`;
  return `<div class="trend">傾向（これまで${total}回）：${o.options.map((op, i) => `${esc(op)} ${Math.round(((o.trend[i] ?? 0) / total) * 100)}%`).join(' ／ ')}</div>`;
}

function openBlock(o: OpenOdai, reasons: string[]): string {
  const mine = o.mine;
  const rows = o.options
    .map((op, i) => {
      const pc = o.fog ? '霧' : o.participants ? `${Math.round((o.shares?.[i] ?? 0) * 100)}%` : '-';
      const odds = o.odds ? `${o.odds[i]!.toFixed(1)}倍` : '？倍';
      return `<button class="row" data-opt="${i}" aria-pressed="${mine?.option === i}" ${mine ? 'disabled' : ''}><span class="lbl"><i class="num">${i + 1}</i>${esc(op)}</span><span class="pc">${pc}</span><span class="odds">${odds}</span></button>`;
    })
    .join('');
  const head = `<section class="q">
      <div class="k dot">${categoryIcon(o.category)}${esc(o.category ?? '')} #${o.id}　出題 ${esc(o.authorName && o.authorName !== '運営' ? `${o.authorName}さん` : '運営')}</div>
      <h1>${esc(o.title)}</h1>
      <div class="ev">${o.eventLabel ? `${esc(o.eventLabel)} ／ ` : ''}参加 ${o.participants}人</div>
      ${o.judgeRule ? `<details class="rule"><summary>数え方・判定のきまり</summary><div>${esc(o.judgeRule)}</div></details>` : ''}
    </section>
    <div class="led dot" data-board="${o.id}">${rows}</div>
    ${o.fog ? `<div class="trend fogline">${px('icon-kiri', 2, { on: 'dark' })}締切1時間前から霧。オッズは結果発表で明かします</div>` : trendLine(o)}`;
  const tail = `<div class="dl">締切 ${jpTime(o.closeAt)}　<b class="dot" data-remain="${o.closeAt}">--:--:--</b></div>${duoPanel(o)}`;
  if (mine) {
    return `${head}
      <section class="ticket"><h2>あなたの予想</h2>
        <div class="big">${esc(o.options[mine.option])}<span class="dot">${mine.stake} pt</span></div>
        ${mine.reason ? `<div class="small">理由「${esc(mine.reason)}」</div>` : ''}
        <div class="small">締切のあと、確定したら結果が出ます。</div></section>
      <div class="btns"><a class="btn yellow dot" href="/card/${o.id}" data-link>${px('icon-share', 2)}予想カード</a><a class="btn dot" href="/room" data-link>${px('icon-heya', 2, { on: 'dark' })}友だちと</a></div>
      ${tail}`;
  }
  return `${head}
    <section class="frame bet" data-bet="${o.id}">
      <div class="stake-row"><span>賭ける pt</span><span class="stake-n dot" data-stake>100 pt</span></div>
      <div class="meter" data-meter>${Array.from({ length: 10 }, (_, i) => `<button data-a="${i}" aria-label="${(i + 1) * 10}pt" class="on"></button>`).join('')}</div>
      <div class="chips"><span class="small">理由（えらばなくてもよい）</span>${reasons.slice(0, 8).map((r) => `<button class="chip" data-r="${esc(r)}" aria-pressed="false">${esc(r)}</button>`).join('')}</div>
    </section>
    <button class="go dot" data-go="${o.id}" disabled>えらんでから賭ける</button>
    ${tail}`;
}

function judgingBlock(j: JudgingOdai, me: Today['me']): string {
  const form = j.reported
    ? '<div class="small">報告ありがとうございます。運営が記録を確かめて確定します。</div>'
    : me.hasNameplate
      ? `<label class="f">見た答え<select class="f" data-rep-opt="${j.id}">${j.options.map((op, i) => `<option value="${i}">${esc(op)}</option>`).join('')}</select></label>
         <label class="f">根拠（見た記録と、その場所や時刻）<input class="f" data-rep-ev="${j.id}" maxlength="300" placeholder="例：球団の公式動画 0:03「いやー」"></label>
         <button class="btn yellow" style="margin-top:10px;width:100%" data-rep="${j.id}">報告する</button>`
      : `<div class="small">報告できるのは名札のある人だけです。<a href="/rank" data-link>名札を作る</a></div>`;
  return `<section class="frame judging"><h2>${categoryIcon(j.category)}判定中 #${j.id}</h2>
    <div class="jt">${esc(j.title)}</div>
    ${j.mine ? `<div class="small">あなたの予想：<b>${esc(j.options[j.mine.option])}</b>（${j.mine.stake} pt）</div>` : ''}
    <div class="small">報告 ${j.reports}件。運営が公開の記録で確かめて確定します。</div>
    ${j.judgeRule ? `<details class="rule"><summary>数え方・判定のきまり</summary><div>${esc(j.judgeRule)}</div></details>` : ''}
    ${form}</section>`;
}

async function home(): Promise<void> {
  const t = await api<Today>('/api/today');
  syncClock(t.serverNow);
  const first = t.open[0];
  const telop = !first
    ? t.next
      ? `次のお題は <b>${jpTime(t.next.publishAt)}</b> に公開`
      : 'ただいま次のお題を準備中です'
    : first.mine
      ? `予想を受け付けました。<b>締切 ${jpTime(first.closeAt)}</b>`
      : first.fog
        ? '<b>霧が出ました</b>。ここからはオッズが見えません'
        : `<b>${esc(first.category ?? '')}</b>のお題、受付中。当てた人が少ないほど高配当`;
  const ptLeft = first?.mine ? 100 - first.mine.stake : 100;
  const invite = t.me.needInvite
    ? `<section class="frame invite"><h2>${px('icon-tokei', 2, { on: 'dark' })}お試し運用中です</h2>
        <div class="small">いまは招待コードを持っている人だけが賭けられます。お題と結果はだれでも見られます。</div>
        <input class="f" data-code maxlength="40" placeholder="招待コード"><button class="btn yellow" style="margin-top:8px;width:100%" data-invite>コードを入れる</button></section>`
    : '';
  const recent = t.recent.length
    ? `<section class="frame"><h2>最近の結果</h2>${t.recent.map((r) => `<a class="line-link" href="/r/${r.id}" data-link>#${r.id} ${esc(r.title)}<span class="tag">${r.status === 'void' ? '無効' : '結果'}</span></a>`).join('')}</section>`
    : '';
  const app = mount(`
    ${topBar(`${ptLeft} pt`)}
    ${booth(telop)}
    ${invite}
    ${t.open.map((o) => openBlock(o, t.reasons)).join('<div class="sep"></div>')}
    ${t.judging.map((j) => judgingBlock(j, t.me)).join('')}
    ${!t.open.length ? `<section class="frame small">いま受付中のお題はありません。${t.next ? `次は ${jpDate(t.next.date)} のお題（${jpTime(t.next.publishAt)} 公開）です。` : ''}</section>` : ''}
    ${recent}
    <div class="btns"><a class="btn dot" href="/help" data-link>遊び方</a><a class="btn dot" href="/feedback" data-link>感想を送る</a></div>
  `);

  const tickRemain = () => {
    app.querySelectorAll<HTMLElement>('[data-remain]').forEach((el) => {
      const left = Date.parse(el.dataset.remain!) - now();
      el.textContent = left > 0 ? `あと ${remain(left)}` : '締切';
      if (left <= 0 && !el.dataset.done) {
        el.dataset.done = '1';
        later(4000, () => void route());
      }
    });
  };
  tickRemain();
  every(1000, tickRemain);

  app.querySelector('[data-invite]')?.addEventListener('click', async () => {
    try {
      await api('/api/invite', { code: app.querySelector<HTMLInputElement>('[data-code]')!.value });
      toast('ようこそ。賭けられるようになりました');
      await home();
    } catch (e) {
      toast((e as Error).message);
    }
  });

  app.querySelectorAll<HTMLButtonElement>('[data-rep]').forEach((b) =>
    b.addEventListener('click', async () => {
      const id = Number(b.dataset.rep);
      try {
        await api('/api/report', {
          odaiId: id,
          option: Number(app.querySelector<HTMLSelectElement>(`[data-rep-opt="${id}"]`)!.value),
          evidence: app.querySelector<HTMLInputElement>(`[data-rep-ev="${id}"]`)!.value,
        });
        toast('報告を受け付けました');
        await home();
      } catch (e) {
        toast((e as Error).message);
      }
    }),
  );

  for (const o of t.open) {
    if (o.mine) continue;
    let picked: number | null = null;
    let stake = 100;
    let reason: string | null = null;
    const board = app.querySelector<HTMLElement>(`[data-board="${o.id}"]`)!;
    const bet = app.querySelector<HTMLElement>(`[data-bet="${o.id}"]`)!;
    const goBtn = app.querySelector<HTMLButtonElement>(`[data-go="${o.id}"]`)!;
    const refresh = () => {
      board.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.opt) === picked)));
      bet.querySelector('[data-stake]')!.textContent = `${stake} pt`;
      bet.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => b.classList.toggle('on', Number(b.dataset.a) < stake / 10));
      goBtn.disabled = picked === null;
      // 答えの名前が長くても途中で折れないよう、2行に分ける
      goBtn.innerHTML = picked === null ? 'えらんでから賭ける' : `<small>「${esc(o.options[picked])}」に</small>${stake} pt 賭ける`;
    };
    board.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((b) =>
      b.addEventListener('click', () => {
        picked = Number(b.dataset.opt);
        refresh();
      }),
    );
    bet.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) =>
      b.addEventListener('click', () => {
        stake = (Number(b.dataset.a) + 1) * 10;
        refresh();
      }),
    );
    bet.querySelectorAll<HTMLButtonElement>('[data-r]').forEach((b) =>
      b.addEventListener('click', () => {
        reason = reason === b.dataset.r ? null : b.dataset.r!;
        bet.querySelectorAll<HTMLButtonElement>('[data-r]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.r === reason)));
      }),
    );
    goBtn.addEventListener('click', async () => {
      if (picked === null) return;
      goBtn.disabled = true;
      try {
        await api('/api/bet', { odaiId: o.id, option: picked, stake, reason });
        toast('予想を受け付けました');
        await home();
      } catch (e) {
        toast((e as Error).message);
        goBtn.disabled = false;
      }
    });
    refresh();
  }
}

// ---------------------------------------------------------------- 結果発表

/** 結果の場面の倍率（画面幅に収まる最大の整数倍。4〜7倍）。 */
function sceneScale(): number {
  return Math.max(4, Math.min(7, Math.floor((Math.min(window.innerWidth, 480) - 32) / 48)));
}

async function result([id]: string[]): Promise<void> {
  const r = await api<Result>(`/api/result/${id}`);
  const nextLink = r.next ? `<a class="btn dot" href="/" data-link>次のお題へ</a>` : `<a class="btn dot" href="/" data-link>きょうのお題へ</a>`;
  if (r.status === 'void') {
    mount(`${topBar('')}${booth('このお題は<b>無効</b>になりました')}
      <section class="frame"><h2>#${r.id} ${esc(r.title)}</h2><div class="small">理由：${esc(r.judgeNote)}<br>賭けた pt は全員にそのまま返しました。連続的中も途切れません。</div></section>
      <div class="btns">${nextLink}<a class="btn dot" href="/help" data-link>きまり</a></div>`);
    return;
  }
  if (r.status !== 'settled') {
    mount(`${topBar('')}${booth(r.status === 'open' ? 'このお題は<b>受付中</b>です' : 'ただいま<b>判定中</b>です')}
      <section class="frame"><h2>#${r.id} ${esc(r.title)}</h2><div class="small">${r.status === 'open' ? `締切は ${jpTime(r.closeAt)} です。` : '名札のある人の報告をもとに、運営が公開の記録で確かめて確定します。確定したら、ここに結果が出ます。'}</div></section>
      <div class="btns"><a class="btn yellow dot" href="/" data-link>${r.status === 'open' ? '予想する' : 'きょうのお題へ'}</a><a class="btn dot" href="/help" data-link>きまり</a></div>`);
    return;
  }
  const m = r.mine;
  const badgeGray = !m || m.kind === 'hazure' || m.kind === 'zenmetsu';
  const final = r.options
    .map((op, i) => `<tr class="${i === r.outcome ? 'win' : ''}"><td>${esc(op)}${i === r.outcome ? '（当たり）' : ''}</td><td class="r">${r.optionCounts[i]}人</td><td class="r dot">${(r.finalOdds[i] ?? 0).toFixed(1)}倍</td></tr>`)
    .join('');
  const kindLabel = m ? RESULT_LABEL[m.kind] ?? '' : '見物';
  const scale = sceneScale();
  const app = mount(`
    ${topBar(m ? `${m.payout + (100 - m.stake)} pt` : '')}
    <div class="res-head dot">${px('onair', 2)}結果発表 #${r.id}</div>
    <div class="scene-box" data-scene>${scene(r.scene, true, r.answer, scale)}</div>
    <div class="say step wait" data-s="1">${esc(r.resultTitle)}<br><b>答えは……「${esc(r.answer)}」！</b></div>
    <div class="center step wait" data-s="2"><div class="badge dot ${badgeGray ? 'gray' : ''}">${esc(kindLabel)}</div></div>
    <div class="boast step wait" data-s="2">${
      m ? (() => {
          const big = (/[0-9,]+人中.*$/.exec(m.boast) ?? [m.headline])[0];
          return `${esc(m.boast.replace(/[0-9,]+人中.*$/, ''))}<em class="dot ${big.length > 11 ? 'long' : ''}">${esc(big)}</em>`;
        })()
        : `当てたのは<em class="dot">${r.humanCount}人中 ${r.hitCount}人</em>`
    }</div>
    <div class="step wait" data-s="3">
      ${m ? `<section class="frame"><div class="stake-row"><span>${esc(r.options[m.option])}に ${m.stake} pt →</span><span class="stake-n dot">${m.payout} pt</span></div>
        <div class="small">${m.net >= 0 ? `+${m.net}` : m.net}${m.topPercent ? ` ／ 上位 ${m.topPercent}%` : ''}${m.streak && m.streak.days >= 2 ? ` ／ ${m.streak.days}回連続で的中中` : ''}</div></section>` : `<section class="frame small">このお題には賭けていません。<a href="/" data-link>きょうのお題</a>で遊べます。</section>`}
      <div class="btns"><a class="btn yellow dot" href="/card/${r.id}" data-link>${px('icon-share', 2)}${m ? 'カードにする' : 'みんなに見せる'}</a>${nextLink}</div>
      ${duoPanel({ npcPicks: r.npcPicks, options: r.options }, true)}
      <section class="frame"><h2>霧が晴れて、最終オッズ</h2><table class="final">${final}</table>
        <div class="small" style="margin-top:6px">参加 ${r.humanCount}人。同じ回線から別々の答えに賭けた札は、人数に数えていません。</div></section>
      <section class="frame"><h2>確定の根拠</h2><div class="small">${r.judgeRule ? `きまり：${esc(r.judgeRule)}<br>` : ''}運営が確かめた記録：${esc(r.judgeNote)}<br>名札のある人からの報告 ${r.reportCount}件</div></section>
      <div class="btns"><a class="btn dot" href="/trends" data-link>${px('icon-sei', 2, { on: 'dark' })}傾向を見る</a><a class="btn dot" href="/feedback?odai=${r.id}" data-link>感想を送る</a></div>
    </div>`);

  const steps = [
    () => {
      app.querySelector('[data-scene]')!.innerHTML = scene(r.scene, false, r.answer, scale);
    },
    () => app.querySelectorAll('[data-s="1"]').forEach((e) => e.classList.remove('wait')),
    () => app.querySelectorAll('[data-s="2"]').forEach((e) => e.classList.remove('wait')),
    () => app.querySelectorAll('[data-s="3"]').forEach((e) => e.classList.remove('wait')),
  ];
  let seen = false;
  try {
    seen = !!sessionStorage.getItem(`seen-${r.id}`);
    sessionStorage.setItem(`seen-${r.id}`, '1');
  } catch {
    seen = true;
  }
  if (seen) steps.forEach((f) => f());
  else steps.forEach((f, i) => later(900 + i * 900, f));
}

// ---------------------------------------------------------------- シェアカード（結果のカードと、締切前の予想カード）

async function card([id]: string[]): Promise<void> {
  const r = await api<Result>(`/api/result/${id}`);
  if (r.status === 'void') return void go(`/r/${id}`);
  const settled = r.status === 'settled' ? r : null;
  const today = settled ? null : await api<Today>('/api/today');
  const myPick = today?.open.find((o) => o.id === r.id)?.mine ?? today?.judging.find((o) => o.id === r.id)?.mine ?? null;
  const rank = await api<{ me: null | { title: string; name: string | null } }>('/api/rank').catch(() => ({ me: null }));
  // カードの足もとに書く URL は、公開時のドメイン（サーバーの設定）にそろえる
  const meta = await api<{ host: string }>('/api/meta').catch(() => ({ host: location.host }));
  const m = settled?.mine ?? null;
  const kind = settled ? ((m?.kind ?? (settled.hitCount === 0 ? 'zenmetsu' : 'atari')) as 'hitori' | 'masaka' | 'atari' | 'hazure' | 'zenmetsu') : 'invite';
  const shareUrl = `${location.origin}/s/${r.id}/${kind}`;
  const who = [rank.me?.name, rank.me?.title].filter(Boolean).join(' ');
  let extra: string[];
  let text: string;
  if (settled) {
    extra = m ? [who, m.topPercent ? `上位 ${m.topPercent}%` : ''].filter(Boolean) : [];
    text = [`まさか中継 #${r.id}【${m ? RESULT_LABEL[m.kind] : '結果発表'}】`, r.resultTitle, m ? m.boast : `当てたのは ${settled.humanCount}人中 ${settled.hitCount}人`, extra.join(' ／ ')].filter(Boolean).join('\n');
  } else {
    extra = myPick ? [`私は「${r.options[myPick.option]}」に賭けた`] : [];
    text = [`まさか中継 #${r.id}【予想】`, r.title, myPick ? `私は「${r.options[myPick.option]}」に ${myPick.stake}pt。あなたなら？` : 'あなたなら？', `締切 ${jpTime(r.closeAt)}`].join('\n');
  }

  const app = mount(`
    ${topBar('')}
    <div class="res-head dot">${settled ? `シェアカード #${r.id}` : `予想カード #${r.id}`}</div>
    ${settled ? `<div class="tabs"><button class="tab dot" data-fuse="1" aria-pressed="true">答えを伏せる</button><button class="tab dot" data-fuse="0" aria-pressed="false">答えを見せる</button></div>` : ''}
    <div class="card-prev" data-prev><div class="boot">カードを描いています…</div></div>
    <div class="small center" style="margin:0 16px">${settled ? 'まだ結果を見ていない人のために、はじめは答えを伏せた札にしています。' : '締切の前に「あなたならどれ？」と誘うカードです。答えはまだだれも知りません。'}</div>
    <div class="btns">
      <button class="btn yellow dot" data-share>${px('icon-share', 2)}共有する</button>
      <a class="btn dot" data-ev="share_x" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}">X に投稿</a>
      <a class="btn dot" data-ev="share_line" target="_blank" rel="noopener" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}">LINE で送る</a>
      <button class="btn dot" data-save>画像を保存</button>
    </div>
    <section class="frame"><h2>投稿する文（コピーして使えます）</h2><textarea class="share-text" readonly>${esc(text + '\n' + shareUrl)}</textarea>
      <button class="btn" data-copy style="margin-top:8px;width:100%">文とリンクをコピー</button>
      <div class="small" style="margin-top:6px">リンクを貼ると、答えを伏せたカードの絵が表示されます。</div></section>
    <div class="btns"><a class="btn" href="${settled ? `/r/${r.id}` : '/'}" data-link>${settled ? '結果にもどる' : 'きょうのお題へ'}</a><a class="btn" href="/room" data-link>友だちと遊ぶ</a></div>`);
  track(settled ? 'card_view' : 'prediction_card', r.id);

  const { renderCard } = await import('../pixel/card.ts');
  const { encodePng } = await import('../pixel/raster.ts');
  let blob: Blob | null = null;
  const draw = async (fuse: boolean) => {
    const raster = renderCard(
      {
        odaiNo: r.id, category: r.category ?? '', title: settled ? r.resultTitle : r.title, kind,
        humanCount: settled?.humanCount ?? 0, hitCount: settled?.hitCount ?? 0,
        scene: { kind: (r.scene ?? 'tv') as 'tv', fuse }, answerText: settled?.answer ?? null,
        closeText: settled ? null : `締切 ${jpTime(r.closeAt)}`,
        author: r.authorName, extra, url: meta.host,
      },
      SPRITES,
    );
    const png = await encodePng(raster, COLORS);
    blob = new Blob([png], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    app.querySelector('[data-prev]')!.innerHTML = `<a href="${url}" target="_blank" rel="noopener" title="原寸で開く"><img src="${url}" alt="${settled ? 'シェアカード' : '予想カード'} #${r.id}" width="1200" height="630"></a>`;
  };
  await draw(true);
  app.querySelectorAll<HTMLButtonElement>('[data-fuse]').forEach((b) =>
    b.addEventListener('click', () => {
      app.querySelectorAll('[data-fuse]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      void draw(b.dataset.fuse === '1');
    }),
  );
  app.querySelectorAll<HTMLElement>('[data-ev]').forEach((a) => a.addEventListener('click', () => track(a.dataset.ev!, r.id)));
  app.querySelector('[data-save]')!.addEventListener('click', () => {
    if (!blob) return;
    track('save_image', r.id);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `masaka-chukei-${r.id}.png`;
    a.click();
  });
  app.querySelector('[data-copy]')!.addEventListener('click', async () => {
    track('copy', r.id);
    await navigator.clipboard.writeText(`${text}\n${shareUrl}`).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
  });
  app.querySelector('[data-share]')!.addEventListener('click', async () => {
    track('share_native', r.id);
    const file = blob ? new File([blob], `masaka-chukei-${r.id}.png`, { type: 'image/png' }) : null;
    const data: ShareData = { text, url: shareUrl };
    if (file && navigator.canShare?.({ files: [file] })) data.files = [file];
    if (navigator.share) await navigator.share(data).catch(() => undefined);
    else {
      await navigator.clipboard.writeText(`${text}\n${shareUrl}`).catch(() => undefined);
      toast('文とリンクをコピーしました');
    }
  });
}

/** シェアの着地ページ（/s/番号/種類）。来た数を記録して、結果か、受付中ならきょうのお題へ回す。 */
async function landing([id]: string[]): Promise<void> {
  const n = Number(id);
  track('landing', n);
  const r = await api<Result>(`/api/result/${n}`).catch(() => null);
  const to = r && (r.status === 'settled' || r.status === 'void' || r.status === 'closed') ? `/r/${n}` : '/';
  history.replaceState(null, '', to);
  await route();
}
routes.push([/^\/s\/(\d+)\/[a-z]+$/, landing, 'today']);

void route();
