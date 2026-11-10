/**
 * まさか村の画面（Vite でまとめる素の TypeScript）。
 * 今日のお題 → 賭ける → 結果発表 → シェアカード の流れと、ルーターを持つ。
 */
import './style.css';
import { SPRITES } from '../generated/art.ts';
import { spriteToSvg } from '../pixel/svg.ts';
import { COLORS, RESULT_LABEL, api, applyPalette, esc, jpDate, mount, now, px, remain, scene, syncClock, toast } from './ui.ts';
import { pages } from './pages.ts';

applyPalette();

// ---------------------------------------------------------------- 型（API の応答）

interface Option { label: string; icon: string; burnt?: boolean; fx?: string | null; reveal?: string }
interface Npc { resident: string; option: number; comment: string; hit?: boolean }
interface Today {
  odai: null | {
    id: number; kind: 'village' | 'special'; date: string; title: string; options: Option[]; resident: string | null;
    hint: { pop?: number; genre?: string }; npcPicks: Npc[]; authorName: string | null; judgeMethod: string | null;
    fogAt: string; closeAt: string; commitHash: string | null; participants: number; fog: boolean;
    odds: number[] | null; shares: number[] | null; mine: null | { option: number; stake: number; reason: string | null };
  };
  lastSettledId: number | null;
  lastMine: null | { id: number; kind: string | null; net: number | null };
  judging: Array<{ id: number; title: string }>;
  reasons?: string[];
  serverNow?: string;
}
export interface Mine {
  kind: string; label: string; headline: string; boast: string; topPercent: number | null; hitCount: number; humanCount: number;
  option: number; stake: number; payout: number; net: number; streak: { days: number; holders: number } | null;
}
export interface Result {
  id: number; status: string; kind: 'village' | 'special'; date: string; title: string; resultTitle: string; resident: string | null; scene: string | null;
  options: Option[]; outcome: number; optionCounts: number[]; finalOdds: number[]; humanCount: number; hitCount: number; multiplier: number;
  leastPopular: boolean; npcPicks: Npc[]; authorName: string | null; judgeMethod: string | null; judgeNote: string | null;
  diary: Array<{ resident: string; text: string }>; commitHash: string | null; mine: Mine | null; closeAt?: string;
}

const NAMES: Record<string, string> = { mochiko: 'モチ子', hatopon: 'ハトポン', genji: 'ゲン爺', mikezo: 'ミケ蔵', masakaeru: 'マサカエル' };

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
  [/^\/diary$/, pages.diary, 'diary'],
  [/^\/folk\/([a-z]+)$/, pages.folk, 'diary'],
  [/^\/rank$/, pages.rank, 'rank'],
  [/^\/room$/, pages.rooms, 'room'],
  [/^\/room\/([a-z0-9]+)$/, pages.room, 'room'],
  [/^\/box$/, pages.box, 'box'],
  [/^\/verify\/(\d+)$/, pages.verify, 'today'],
  [/^\/help$/, pages.help, 'today'],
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
      mount(`<div class="frame"><h2>うまく表示できませんでした</h2><p>${esc((e as Error).message)}</p><p><a href="/" data-link>今日のお題へ</a></p></div>`);
    }
    return;
  }
  renderNav('');
  mount(`<div class="frame"><h2>ページが見つかりません</h2><p><a href="/" data-link>今日のお題へ</a></p></div>`);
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
    ['today', '/', '今日', px('masakaeru', 2)],
    ['diary', '/diary', '日誌', px('icon-nisshi', 2, { on: 'dark' })],
    ['rank', '/rank', '順位', px('donguri', 3)],
    ['room', '/room', 'ルーム', px('icon-heya', 2, { on: 'dark' })],
    ['box', '/box', 'お題箱', px('fuseda', 1)],
  ];
  document.getElementById('nav')!.innerHTML = items
    .map(([k, href, label, icon]) => `<a href="${href}" data-link class="${k === tab ? 'on' : ''}">${icon}${label}</a>`)
    .join('');
}

/** ドット絵をしきつめる背景（CSS の background-image）。 */
function tile(id: string, scale: number): string {
  const s = SPRITES[id]!;
  const svg = spriteToSvg(s, COLORS, scale);
  return `background-image:url('data:image/svg+xml,${encodeURIComponent(svg)}');background-size:${s.rows[0]!.length * scale}px ${s.rows.length * scale}px`;
}

export function topBar(right: string): string {
  return `<header class="top"><a class="logo dot" href="/" data-link>${px('tsuki', 3)}まさか村</a><div class="acorns dot">${right}</div></header>`;
}

function stage(say: string, bounce = false): string {
  return `<section class="stage" style="${tile('hoshi', 4)}">
    <div class="curtain l" style="${tile('maku', 4)}"></div><div class="curtain r" style="${tile('maku', 4)}"></div>
    <div class="valance" style="${tile('maku', 3)}"></div><div class="boards"></div>
    <div class="lanterns">${px('chochin', 3)}${px('chochin', 3)}</div>
    <div class="host ${bounce ? 'bounce' : ''}">${px('masakaeru', 6)}</div>
    <div class="bubble">${say}</div>
  </section>`;
}

// ---------------------------------------------------------------- 今日のお題

/** 選択肢の絵の倍率（16ドットの住人は3倍、小物は4〜5倍で、だいたい同じ大きさにそろえる）。 */
function iconScale(id: string): number {
  const w = SPRITES[id]?.rows[0]?.length ?? 8;
  return w >= 14 ? 3 : w >= 10 ? 4 : 5;
}

async function home(): Promise<void> {
  const t = await api<Today>('/api/today');
  syncClock(t.serverNow);
  const o = t.odai;
  if (!o) {
    mount(`${topBar('')}${stage('ただいま次のお題を準備中ですぞ。少々お待ちを！')}`);
    return;
  }
  let picked: number | null = null;
  let stake = 100;
  let reason: string | null = null;
  const mine = o.mine;
  const resident = o.resident ? NAMES[o.resident] : null;
  const say = mine
    ? `賭け札、受け取りました。<br><b>結果は今夜21時！</b>`
    : o.fog
      ? `霧が出てきましたな。<br>ここから先は<b>オッズも見えませんぞ</b>。`
      : o.kind === 'special'
        ? `今夜は<b>日曜特番！</b><br>村の外の、どうでもいい現実に賭けますぞ。`
        : `さあ今夜も<b>あしたの一番勝負！</b><br>${esc(resident ?? '')}さん、どう出ますかな。`;

  const optHtml = (i: number) => {
    const op = o.options[i]!;
    const share = o.shares?.[i] ?? 0;
    const acorns = o.shares ? Math.max(share > 0 ? 1 : 0, Math.round(share * 10)) : 0;
    const pile = o.fog
      ? `<span class="fog">${px('icon-kiri', 2, { on: 'dark' })}霧で見えない</span>`
      : `${Array.from({ length: acorns }, () => px('donguri', 2)).join('')}<span class="pct">${o.participants ? Math.round(share * 100) + '%' : 'まだ誰も'}</span>`;
    const odds = o.odds ? `${o.odds[i]!.toFixed(1)}<small>倍</small>` : '？<small>倍</small>';
    const icon = op.icon === 'fuseda' ? `<span class="dot" style="font-size:22px">${'ABCD'[i]}</span>` : px(op.icon, iconScale(op.icon), { on: op.icon === 'osara' || op.icon === 'mizu' ? 'cream' : undefined });
    return `<button class="opt" data-opt="${i}" aria-pressed="${mine?.option === i}" ${mine ? 'disabled' : ''}>
      ${icon}<span><span class="name">${esc(op.label)}</span><span class="pile">${pile}</span></span><span class="odds dot">${odds}</span></button>`;
  };

  const betBlock = mine
    ? `<section class="frame ticket">
        <h2>あなたの賭け札</h2>
        <div class="big">${o.options[mine.option]!.icon === 'fuseda' ? '' : px(o.options[mine.option]!.icon, 4)}${esc(o.options[mine.option]!.label)}<span class="dot" style="margin-left:auto">${px('donguri', 3)} ${mine.stake}</span></div>
        ${mine.reason ? `<div class="small">理屈ふだ「${esc(mine.reason)}」</div>` : ''}
        <div class="small" style="margin-top:8px">結果発表まで</div><div class="count dot" data-remain="${o.closeAt}">--:--:--</div>
      </section>
      <div class="btns"><a class="btn" href="#" data-ics>${px('icon-tokei', 2, { on: 'dark' })}21時を予定に入れる</a><a class="btn" href="/room" data-link>${px('icon-heya', 2, { on: 'dark' })}友だちと遊ぶ</a></div>`
    : `<section class="frame bet">
        <div class="stake-row"><span>賭けるどんぐり</span><span class="stake-n dot" data-stake>100</span></div>
        <div class="acorn-row" data-acorns>${Array.from({ length: 10 }, (_, i) => `<button data-a="${i}" aria-label="${(i + 1) * 10}個">${px('donguri', 3)}</button>`).join('')}</div>
        <div class="chips" data-reasons><span class="small" style="align-self:center">理屈ふだ（えらばなくてもよい）</span>${(t.reasons ?? []).slice(0, 6).map((r) => `<button class="chip" data-r="${esc(r)}" aria-pressed="false">${esc(r)}</button>`).join('')}</div>
      </section>
      <button class="go dot" data-go disabled>えらんでから賭ける</button>`;

  const npc = o.npcPicks.length
    ? `<section class="frame"><h2>住人パネラーの予想（人数には入りません）</h2>${o.npcPicks
        .map((n) => `<div class="npc">${px(n.resident, 2)}<div>${esc(NAMES[n.resident] ?? n.resident)} → <b>${esc(o.options[n.option]?.label)}</b>「${esc(n.comment)}」</div></div>`)
        .join('')}</section>`
    : '';

  const last = t.lastSettledId
    ? `<section class="frame"><h2>前回の結果</h2><a href="/r/${t.lastSettledId}" data-link class="btn" style="width:100%">#${t.lastSettledId} の結果発表を見る${
        t.lastMine?.kind ? `<span class="tag">${esc(RESULT_LABEL[t.lastMine.kind] ?? '')}</span>` : ''
      }</a>${t.judging.map((j) => `<div class="small" style="margin-top:8px">#${j.id}「${esc(j.title)}」は判定待ちです</div>`).join('')}</section>`
    : '';

  const hint = o.kind === 'village'
    ? `<span>${px('kemuri', 2, { on: 'cream' })}あしたの村の天気：降水確率 ${o.hint.pop ?? '-'}%</span><span>参加 ${o.participants}人</span>`
    : `<span>判定：${esc(o.judgeMethod)}</span><span>参加 ${o.participants}人</span>`;

  const app = mount(`
    ${topBar(mine ? `${px('donguri', 3)}${100 - mine.stake}` : `${px('donguri', 3)}100`)}
    ${stage(say, !mine)}
    <section class="frame odai">
      <div class="no dot">#${o.id}　${jpDate(o.date)}　出題 ${esc(o.authorName ?? 'マサカエル')}${o.kind === 'special' ? 'さん' : ''}</div>
      <h1>${esc(o.title)}</h1>
      <div class="hint">${hint}</div>
    </section>
    <div class="opts">${o.options.map((_, i) => optHtml(i)).join('')}</div>
    ${betBlock}
    <div class="deadline">${px('icon-tokei', 2, { on: 'dark' })}<span>締切 21:00 まで あと <span class="dot" data-remain="${o.closeAt}">--:--:--</span>${o.fog ? '' : ' ／ 20:00 から霧'}</span></div>
    ${npc}
    ${last}
    <section class="frame"><h2>この結果は、もう決まっています</h2><div class="small">${
      o.commitHash ? `村のしくみが決めた結果を、ハッシュで先に公開しています。<br><span class="dot" style="word-break:break-all;font-size:11px">${esc(o.commitHash)}</span><br>発表のあと、同じ計算で確かめられます。` : '日曜特番は、運営が上の判定方法で結果を確かめ、根拠を結果画面に載せます。'
    }</div><div class="small" style="margin-top:6px"><a href="/help" data-link>遊び方・きまり</a></div></section>
  `);

  const tickRemain = () => {
    app.querySelectorAll<HTMLElement>('[data-remain]').forEach((el) => {
      const left = Date.parse(el.dataset.remain!) - now();
      el.textContent = remain(left);
      if (left <= 0 && !el.dataset.done) {
        el.dataset.done = '1';
        later(4000, () => void route());
      }
    });
  };
  tickRemain();
  every(1000, tickRemain);

  if (mine) {
    app.querySelector('[data-ics]')?.addEventListener('click', (e) => {
      e.preventDefault();
      const ics = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//masaka-mura//JA', 'BEGIN:VEVENT', `UID:masaka-21@${location.host}`,
        'DTSTART;TZID=Asia/Tokyo:20261110T210000', 'DURATION:PT5M', 'RRULE:FREQ=DAILY', 'SUMMARY:まさか村 結果発表とあしたの一番勝負', `URL:${location.origin}/`,
        'END:VEVENT', 'END:VCALENDAR'].join('\r\n');
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar' }));
      a.download = 'masaka-mura.ics';
      a.click();
    });
    return;
  }

  const goBtn = app.querySelector<HTMLButtonElement>('[data-go]')!;
  const refresh = () => {
    app.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((b) => b.setAttribute('aria-pressed', String(Number(b.dataset.opt) === picked)));
    app.querySelector('[data-stake]')!.textContent = String(stake);
    app.querySelectorAll<HTMLElement>('[data-a]').forEach((b) => {
      b.innerHTML = px('donguri', 3, { gray: Number(b.dataset.a) >= stake / 10 });
    });
    goBtn.disabled = picked === null;
    // 答えの名前が長くても途中で折れないよう、2行に分ける
    goBtn.innerHTML = picked === null ? 'えらんでから賭ける' : `<small>「${esc(o.options[picked]!.label)}」に</small>${stake}個 賭ける`;
  };
  app.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((b) =>
    b.addEventListener('click', () => {
      picked = Number(b.dataset.opt);
      refresh();
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-a]').forEach((b) =>
    b.addEventListener('click', () => {
      stake = (Number(b.dataset.a) + 1) * 10;
      refresh();
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-r]').forEach((b) =>
    b.addEventListener('click', () => {
      reason = reason === b.dataset.r ? null : b.dataset.r!;
      app.querySelectorAll<HTMLButtonElement>('[data-r]').forEach((x) => x.setAttribute('aria-pressed', String(x.dataset.r === reason)));
    }),
  );
  goBtn.addEventListener('click', async () => {
    if (picked === null) return;
    goBtn.disabled = true;
    try {
      await api('/api/bet', { odaiId: o.id, option: picked, stake, reason });
      toast('賭け札を受け取りました');
      await home();
    } catch (e) {
      toast((e as Error).message);
      goBtn.disabled = false;
    }
  });
  refresh();
}

// ---------------------------------------------------------------- 結果発表

function sceneSpec(r: Result, fuse: boolean) {
  const op = r.options[r.outcome];
  return r.kind === 'special'
    ? { scene: 'special', resident: null, icon: null, fuse }
    : { scene: r.scene, resident: r.resident, icon: op?.icon ?? null, burnt: op?.burnt, fx: op?.fx ?? null, fuse };
}

/** 結果の場面の倍率（画面幅に収まる最大の整数倍。4〜7倍）。 */
function sceneScale(): number {
  return Math.max(4, Math.min(7, Math.floor((Math.min(window.innerWidth, 480) - 32) / 48)));
}

async function result([id]: string[]): Promise<void> {
  const r = await api<Result>(`/api/result/${id}`);
  if (r.status !== 'settled') {
    mount(`${topBar('')}${stage(`#${esc(r.id)}「${esc(r.title)}」は、いま<b>判定待ち</b>ですぞ。<br>結果が出たら、ここでお知らせします。`)}
      <div class="btns"><a class="btn" href="/" data-link>今日のお題へ</a></div>`);
    return;
  }
  const m = r.mine;
  const win = r.options[r.outcome]!;
  const reveal = win.reveal ?? `答えは……「${win.label}」！`;
  const badgeGray = !m || m.kind === 'hazure' || m.kind === 'zenmetsu';
  const final = r.options
    .map((op, i) => `<tr class="${i === r.outcome ? 'win' : ''}"><td>${op.icon === 'fuseda' ? '' : px(op.icon, 2, { burnt: i === r.outcome && op.burnt, on: op.icon === 'osara' || op.icon === 'mizu' ? 'cream' : undefined })}</td>
      <td>${esc(op.label)}${i === r.outcome ? '（当たり）' : ''}</td><td class="r">${r.optionCounts[i]}人</td><td class="r dot">${(r.finalOdds[i] ?? 0).toFixed(1)}倍</td></tr>`)
    .join('');
  const kindLabel = m ? RESULT_LABEL[m.kind] ?? '' : '見物';
  const app = mount(`
    ${topBar(m ? `${px('donguri', 3)}${m.payout + (100 - m.stake)}` : '')}
    <div class="res-head dot">${px('chochin', 3)}結果発表 #${r.id}${px('chochin', 3)}</div>
    <div class="scene-box" data-scene>${scene(sceneSpec(r, true), sceneScale())}<div class="mist" data-mist>${px('icon-kiri', 4, { on: 'dark' })}霧が晴れていきます…</div></div>
    <div class="say step wait" data-s="1">${px('masakaeru', 3)}<div>${esc(r.resultTitle)}<br><b>${esc(reveal)}</b></div></div>
    <div class="center step wait" data-s="2"><div class="badge dot ${badgeGray ? 'gray' : ''}">${esc(kindLabel)}</div></div>
    <div class="boast step wait" data-s="2">${
      m ? (() => {
          const big = (/[0-9,]+人中.*$/.exec(m.boast) ?? [m.headline])[0];
          return `${esc(m.boast.replace(/[0-9,]+人中.*$/, ''))}<em class="dot ${big.length > 11 ? 'long' : ''}">${esc(big)}</em>`;
        })()
        : `当てたのは<em class="dot">${r.humanCount}人中 ${r.hitCount}人</em>`
    }</div>
    <div class="step wait" data-s="3">
      ${m ? `<section class="frame"><div class="stake-row"><span>${esc(r.options[m.option]!.label)}に ${m.stake} →</span><span class="stake-n dot">${m.payout}<small style="font-size:13px">どんぐり</small></span></div>
        <div class="small">${m.net >= 0 ? `+${m.net}` : m.net} ／ ${m.topPercent ? `上位 ${m.topPercent}%` : ''}${m.streak && m.streak.days >= 2 ? ` ／ ${m.streak.days}日連続で的中中` : ''}</div></section>` : `<section class="frame small">このお題には賭けていません。<a href="/" data-link>今日のお題</a>で遊べます。</section>`}
      <div class="btns">${m ? `<a class="btn yellow dot" href="/card/${r.id}" data-link>${px('icon-share', 2)}カードにする</a>` : `<a class="btn yellow dot" href="/card/${r.id}" data-link>${px('icon-share', 2)}みんなに見せる</a>`}<a class="btn dot" href="/" data-link>あしたのお題へ</a></div>
      <section class="frame"><h2>霧が晴れて、最終オッズ</h2><table class="final">${final}</table>
        <div class="small" style="margin-top:6px">参加 ${r.humanCount}人。同じ回線から別々の答えに賭けた札は、人数に数えていません。</div></section>
      ${r.npcPicks.length ? `<section class="frame"><h2>住人パネラーの答え合わせ</h2>${r.npcPicks.map((n) => `<div class="npc">${px(n.resident, 2)}<div>${esc(NAMES[n.resident] ?? '')} → ${esc(r.options[n.option]?.label)} ${n.hit ? '<span class="hit">的中</span>' : '<span class="muted">はずれ</span>'}</div></div>`).join('')}</section>` : ''}
      ${r.diary.length ? `<section class="frame"><h2>この日の村の日誌</h2>${r.diary.map((d) => `<div class="diary-line">${px(d.resident, 2)}<span>${esc(d.text)}</span></div>`).join('')}<div class="small" style="margin-top:6px"><a href="/diary" data-link>日誌をさかのぼる</a></div></section>` : ''}
      ${r.kind === 'special' ? `<section class="frame"><h2>判定の根拠</h2><div class="small">判定方法：${esc(r.judgeMethod)}<br>確かめた結果：${esc(r.judgeNote)}</div></section>` : `<section class="frame small">この結果は出題のときに決まっていました。<a href="/verify/${r.id}" data-link>自分で確かめる</a></section>`}
    </div>`);

  const steps = [
    () => {
      app.querySelector('[data-scene]')!.innerHTML = scene(sceneSpec(r, false), sceneScale()) + '<div class="mist" data-mist style="opacity:0"></div>';
    },
    () => app.querySelectorAll('[data-s="1"]').forEach((e) => e.classList.remove('wait')),
    () => app.querySelectorAll('[data-s="2"]').forEach((e) => e.classList.remove('wait')),
    () => app.querySelectorAll('[data-s="3"]').forEach((e) => e.classList.remove('wait')),
  ];
  const seen = sessionStorage.getItem(`seen-${r.id}`);
  if (seen) steps.forEach((f) => f());
  else {
    steps.forEach((f, i) => later(900 + i * 900, f));
    sessionStorage.setItem(`seen-${r.id}`, '1');
  }
}

// ---------------------------------------------------------------- シェアカード

async function card([id]: string[]): Promise<void> {
  const r = await api<Result>(`/api/result/${id}`);
  if (r.status !== 'settled') return void go(`/r/${id}`);
  const rank = await api<{ me: null | { title: string; name: string | null } }>('/api/rank').catch(() => ({ me: null }));
  // カードの足もとに書く URL は、公開時のドメイン（サーバーの設定）にそろえる
  const meta = await api<{ host: string }>('/api/meta').catch(() => ({ host: location.host }));
  const m = r.mine;
  const kind = (m?.kind ?? (r.hitCount === 0 ? 'zenmetsu' : 'atari')) as 'hitori' | 'masaka' | 'atari' | 'hazure' | 'zenmetsu';
  const shareUrl = `${location.origin}/s/${r.id}/${kind}`;
  const extra = m ? [[rank.me?.name, rank.me?.title].filter(Boolean).join(' '), m.topPercent ? `上位 ${m.topPercent}%` : ''].filter(Boolean).join(' ／ ') : '';
  const text = [`まさか村 #${r.id}【${m ? RESULT_LABEL[m.kind] : '結果発表'}】`, r.resultTitle, m ? m.boast : `当てたのは ${r.humanCount}人中 ${r.hitCount}人`, extra].filter(Boolean).join('\n');

  const app = mount(`
    ${topBar('')}
    <div class="res-head dot">シェアカード #${r.id}</div>
    <div class="tabs"><button class="tab dot" data-fuse="1" aria-pressed="true">答えを伏せる</button><button class="tab dot" data-fuse="0" aria-pressed="false">答えを見せる</button></div>
    <div class="card-prev" data-prev><div class="boot">カードを描いています…</div></div>
    <div class="small center" style="margin:0 16px">まだ結果を見ていない人のために、はじめは答えを伏せた札にしています。カードをタップすると原寸で開きます。</div>
    <div class="btns">
      <button class="btn yellow dot" data-share>${px('icon-share', 2)}共有する</button>
      <a class="btn dot" target="_blank" rel="noopener" href="https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(shareUrl)}">X に投稿</a>
      <a class="btn dot" target="_blank" rel="noopener" href="https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(shareUrl)}">LINE で送る</a>
      <button class="btn dot" data-save>画像を保存</button>
    </div>
    <section class="frame"><h2>投稿する文（コピーして使えます）</h2><textarea class="share-text" readonly>${esc(text + '\n' + shareUrl)}</textarea>
      <button class="btn" data-copy style="margin-top:8px;width:100%">文とリンクをコピー</button>
      <div class="small" style="margin-top:6px">リンクを貼ると、答えを伏せたカードの絵が表示されます。</div></section>
    <div class="btns"><a class="btn" href="/r/${r.id}" data-link>結果にもどる</a><a class="btn" href="/" data-link>今日のお題へ</a></div>`);

  const { renderCard } = await import('../pixel/card.ts');
  const { encodePng } = await import('../pixel/raster.ts');
  let blob: Blob | null = null;
  const draw = async (fuse: boolean) => {
    const raster = renderCard(
      {
        odaiNo: r.id, title: r.resultTitle, kind, humanCount: r.humanCount, hitCount: r.hitCount,
        scene: sceneSpec(r, fuse), author: r.kind === 'special' ? r.authorName : null,
        answerText: r.kind === 'special' && !fuse ? r.options[r.outcome]!.label : null,
        extra: extra ? [extra] : [], url: meta.host,
      },
      SPRITES,
    );
    const png = await encodePng(raster, COLORS);
    blob = new Blob([png], { type: 'image/png' });
    const url = URL.createObjectURL(blob);
    app.querySelector('[data-prev]')!.innerHTML = `<a href="${url}" target="_blank" rel="noopener" title="原寸で開く"><img src="${url}" alt="シェアカード #${r.id}" width="1200" height="630"></a>`;
  };
  await draw(true);
  app.querySelectorAll<HTMLButtonElement>('[data-fuse]').forEach((b) =>
    b.addEventListener('click', () => {
      app.querySelectorAll('[data-fuse]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      void draw(b.dataset.fuse === '1');
    }),
  );
  app.querySelector('[data-save]')!.addEventListener('click', () => {
    if (!blob) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `masaka-mura-${r.id}.png`;
    a.click();
  });
  app.querySelector('[data-copy]')!.addEventListener('click', async () => {
    await navigator.clipboard.writeText(`${text}\n${shareUrl}`).then(() => toast('コピーしました'), () => toast('コピーできませんでした'));
  });
  app.querySelector('[data-share]')!.addEventListener('click', async () => {
    const file = blob ? new File([blob], `masaka-mura-${r.id}.png`, { type: 'image/png' }) : null;
    const data: ShareData = { text, url: shareUrl };
    if (file && navigator.canShare?.({ files: [file] })) data.files = [file];
    if (navigator.share) await navigator.share(data).catch(() => undefined);
    else {
      await navigator.clipboard.writeText(`${text}\n${shareUrl}`).catch(() => undefined);
      toast('文とリンクをコピーしました');
    }
  });
}

void route();
