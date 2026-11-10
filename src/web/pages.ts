/** 傾向・順位・ルーム・お題箱・遊び方・感想・管理の画面。 */
import { api, categoryIcon, esc, jpDate, jpTime, mount, px, toast } from './ui.ts';
import { topBar, go, DUO } from './main.ts';
import { TITLE_RULES } from '../core/titles.ts';

// ---------------------------------------------------------------- 傾向（どうでもいい記録の年鑑）

interface TrendRes {
  templates: Array<{ id: string; category: string; title: string; options: string[]; counts: number[]; total: number; recent: Array<{ id: number; date: string; label: string; answer: string }> }>;
}

async function trends(): Promise<void> {
  const t = await api<TrendRes>('/api/trends');
  const items = t.templates
    .map((x) => {
      const bars = x.options
        .map((op, i) => {
          const n = x.counts[i] ?? 0;
          const pc = x.total ? Math.round((n / x.total) * 100) : 0;
          return `<div class="bar"><span class="bl">${esc(op)}</span><span class="bt"><i style="width:${Math.round(pc / 5) * 5}%"></i></span><span class="bn dot">${n}回</span></div>`;
        })
        .join('');
      const recent = x.recent.length
        ? `<div class="small" style="margin-top:6px">${x.recent.slice(0, 4).map((r) => `<a href="/r/${r.id}" data-link>${jpDate(r.date)}</a> ${esc(r.label)} → <b>${esc(r.answer)}</b>`).join('<br>')}</div>`
        : '<div class="small muted" style="margin-top:6px">まだ記録がありません。最初の1回を当てるのはあなたかも。</div>';
      return `<section class="frame"><h2 class="th"><span class="tcat">${categoryIcon(x.category)}${esc(x.category)}</span><span>${esc(x.title)}</span></h2>${bars}<div class="small muted">これまで ${x.total}回</div>${recent}</section>`;
    })
    .join('');
  mount(`${topBar('')}<div class="res-head dot">${px('icon-sei', 3, { on: 'dark' })}傾向</div>
    <section class="frame small">ヒーローインタビューの第一声、会見の長さ、気温の小数点。どうでもいい記録を、お題ごとに数えています。<b>本命のクマ</b>は多く出た答えに、<b>大穴のキツネ</b>は少ない答えに賭けます。</section>
    ${items}`);
}

// ---------------------------------------------------------------- 順位（予想の順位と、出題者の順位）

interface RankRes {
  season: number; minDays: number;
  board: Array<{ rank: number; name: string; total: number; days: number; masaka: number; title: string; me: boolean }>;
  authors: Array<{ rank: number; name: string; points: number; me: boolean }>;
  me: null | { name: string | null; hasNameplate: boolean; streak: number; days: number; hits: number; masaka: number; total: number; title: string; needDays: number; authorPoints: number; witness: number };
  namePrefix: string[]; nameCore: string[];
}

async function rank(): Promise<void> {
  const r = await api<RankRes>('/api/rank');
  const tab = new URLSearchParams(location.search).get('tab') === 'authors' ? 'authors' : 'board';
  const me = r.me;
  const board = r.board.length
    ? `<ul class="list">${r.board.map((b) => `<li class="rank-row ${b.me ? 'me' : ''}"><span class="n dot">${b.rank}</span><span>${esc(b.name)}<span class="tag">${esc(b.title)}</span><br><span class="small">${b.days}題・まさか当て${b.masaka}回</span></span><span class="dot">${b.total}</span></li>`).join('')}</ul>`
    : `<div class="small">まだ順位に載っている人はいません。名札を作って${r.minDays}題以上遊ぶと載ります。</div>`;
  const authors = r.authors.length
    ? `<ul class="list">${r.authors.map((b) => `<li class="rank-row ${b.me ? 'me' : ''}"><span class="n dot">${b.rank}</span><span>${esc(b.name)}</span><span class="dot">${b.points}</span></li>`).join('')}</ul>`
    : '<div class="small">まだ出題ポイントを持っている人はいません。<a href="/box" data-link>お題箱</a>に出してみませんか。</div>';
  const plate = me?.hasNameplate
    ? `<div>名札：<b>${esc(me.name)}</b></div>`
    : `<div class="small">順位表・お題箱・結果の報告には名札が要ります。名前は、ことばの組み合わせから選びます。</div>
       <label class="f">どこの<select class="f" data-p>${r.namePrefix.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select></label>
       <label class="f">だれ<select class="f" data-c>${r.nameCore.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select></label>
       <button class="btn yellow" data-plate style="margin-top:12px;width:100%">名札を作る</button>`;
  const app = mount(`${topBar('')}<div class="res-head dot">${px('icon-juni', 3)}第${r.season}季の順位</div>
    <section class="frame"><h2>あなた</h2>${me ? `<div class="dot" style="font-size:20px;color:var(--yellow)">${esc(me.title)}</div>
      <div class="small">この季節 ${me.days}題・的中${me.hits}回・まさか当て${me.masaka}回・得点 ${me.total}${me.streak > 0 ? `・いま${me.streak}回連続で的中中` : ''}${me.needDays > 0 ? `<br>順位に載るまで、あと${me.needDays}題` : ''}
      <br>出題ポイント ${me.authorPoints}・見届け ${me.witness}回</div>` : '<div class="small">まだ遊んでいません。</div>'}
      <div style="margin-top:10px">${plate}</div></section>
    <div class="tabs"><a class="tab dot" href="/rank" data-link aria-pressed="${tab === 'board'}">予想の順位</a><a class="tab dot" href="/rank?tab=authors" data-link aria-pressed="${tab === 'authors'}">出題者の順位</a></div>
    ${tab === 'board'
      ? `<section class="frame"><h2>予想の順位（28日ごとに入れかわります）</h2>${board}</section>
         <section class="frame"><h2>二つ名のつき方</h2>${TITLE_RULES.map((t) => `<div class="small"><b>${esc(t.title)}</b>：${esc(t.how)}</div>`).join('')}</section>`
      : `<section class="frame"><h2>出題者の順位</h2>${authors}<div class="small" style="margin-top:8px">出題ポイントは予想の得点とは別です。換金や交換はできません。</div></section>`}
    <section class="frame small"><b>見届け</b>：締切のあと、結果を正しく報告した回数です。運営の確定と同じ答えを報告すると1回ふえます。</section>`);
  app.querySelector('[data-plate]')?.addEventListener('click', async () => {
    try {
      const p = Number(app.querySelector<HTMLSelectElement>('[data-p]')!.value);
      const c = Number(app.querySelector<HTMLSelectElement>('[data-c]')!.value);
      const res = await api<{ name: string }>('/api/nameplate', { prefix: p, core: c });
      toast(`名札「${res.name}」を作りました`);
      await rank();
    } catch (e) {
      toast((e as Error).message);
    }
  });
}

// ---------------------------------------------------------------- 仲間内ルーム

async function rooms(): Promise<void> {
  const r = await api<{ rooms: Array<{ code: string; name: string; members: number }> }>('/api/rooms');
  const app = mount(`${topBar('')}<div class="res-head dot">${px('icon-heya', 3, { on: 'dark' })}仲間内ルーム</div>
    <section class="frame small">友だち同士で同じお題に賭けて、部屋の中の結果を見せ合えます。番組のパネラー席のように、少人数でも盛り上がります。配当は全体の山で決まるので、少人数でもオッズはぶれません。1部屋10人まで。</section>
    <section class="frame"><h2>入っている部屋</h2>${r.rooms.length ? r.rooms.map((x) => `<a class="btn" style="width:100%;margin-top:8px" href="/room/${x.code}" data-link>${esc(x.name)}（${x.members}人）</a>`).join('') : '<div class="small">まだありません。</div>'}
      <button class="btn yellow dot" style="width:100%;margin-top:12px" data-new>部屋を作る</button></section>`);
  app.querySelector('[data-new]')!.addEventListener('click', async () => {
    try {
      const { code } = await api<{ code: string }>('/api/rooms', {});
      go(`/room/${code}`);
    } catch (e) {
      toast((e as Error).message);
    }
  });
}

async function room([code]: string[]): Promise<void> {
  const r = await api<{ code: string; name: string; maxMembers: number; isMember: boolean; members: Array<{ name: string; me: boolean; betToday: boolean; last: null | { option: number; net: number; hit: boolean } }>; last: null | { id: number; title: string; options: string[]; outcome: number; players: number; hits: number } }>(`/api/rooms/${code}`);
  const link = `${location.origin}/room/${r.code}`;
  const lastBlock = r.last
    ? `<section class="frame"><h2>前回 #${r.last.id}「${esc(r.last.title)}」</h2>
       <div class="dot" style="font-size:18px;color:var(--yellow)">この部屋で当てたのは ${r.last.players}人中 ${r.last.hits}人</div>
       <ul class="list">${r.members.map((m) => `<li>${esc(m.name)}${m.me ? '（あなた）' : ''}：${m.last ? `${esc(r.last!.options[m.last.option])} ${m.last.hit ? '<b style="color:var(--leaf)">的中</b>' : 'はずれ'}（${m.last.net >= 0 ? '+' : ''}${m.last.net}）` : '不参加'}</li>`).join('')}</ul></section>`
    : '';
  const app = mount(`${topBar('')}<div class="res-head dot">${esc(r.name)}</div>
    <section class="frame"><h2>いまのお題（${r.members.length}/${r.maxMembers}人）</h2>
      <ul class="list">${r.members.map((m) => `<li>${esc(m.name)}${m.me ? '（あなた）' : ''}　${m.betToday ? '<b style="color:var(--yellow)">賭けた</b>' : '<span class="muted">まだ</span>'}</li>`).join('')}</ul>
      <div class="small">何に賭けたかは、確定のあとに見られます。名前は名札の名前です（名札がない人は「視聴者」）。</div></section>
    ${lastBlock}
    ${r.isMember
      ? `<section class="frame"><h2>友だちを招く</h2><input class="f" readonly value="${esc(link)}"><button class="btn yellow" style="width:100%;margin-top:8px" data-copy>招待リンクをコピー</button></section>
         <div class="btns"><a class="btn red dot" href="/" data-link>お題に賭ける</a><a class="btn" href="/room" data-link>部屋の一覧</a></div>`
      : `<div class="btns"><button class="btn yellow dot" data-join>この部屋に入る</button><a class="btn" href="/" data-link>きょうのお題へ</a></div>`}`);
  app.querySelector('[data-copy]')?.addEventListener('click', () => navigator.clipboard.writeText(`まさか中継の「${r.name}」に入ってね ${link}`).then(() => toast('コピーしました')));
  app.querySelector('[data-join]')?.addEventListener('click', async () => {
    try {
      await api(`/api/rooms/${r.code}/join`, {});
      await room([r.code]);
    } catch (e) {
      toast((e as Error).message);
    }
  });
}

// ---------------------------------------------------------------- お題箱（出題ポイントとニュースの種）

interface BoxItem { id: number; authorName: string; title: string; options: string[]; judgeMethod: string; resultAt: string; genre: string; status: string; votes: number; voted: boolean; adoptedOdai: number | null }
interface Seed { id: number; title: string; url: string; source: string; flag: string | null }
interface BoxRes { items: BoxItem[]; genres: string[]; seeds: Seed[]; points: { post: number; votes: number; adopt: number } }

async function box(): Promise<void> {
  const b = await api<BoxRes>('/api/box');
  const items = b.items.length
    ? b.items.map((i) => `<li><div><b>${esc(i.title)}</b>${i.status === 'adopted' ? '<span class="tag yellow">採用</span>' : ''}<span class="tag">${esc(i.genre)}</span></div>
        <div class="small">答え：${i.options.map(esc).join(' ／ ')}<br>判定：${esc(i.judgeMethod)}<br>結果が出る日時：${esc(jpTime(i.resultAt))}<br>出題 ${esc(i.authorName)}さん</div>
        <div class="vote-row"><button class="btn ${i.voted ? '' : 'yellow'}" data-vote="${i.id}" ${i.voted || i.status !== 'visible' ? 'disabled' : ''}>${i.voted ? '投票ずみ' : 'これで遊びたい'}</button><span class="dot">${i.votes}票</span>
        <button class="btn mini" data-report="${i.id}">通報</button></div></li>`).join('')
    : '<li class="small">まだ投稿はありません。最初のお題を出してみませんか。</li>';
  const seeds = b.seeds.length
    ? `<ul class="list seeds">${b.seeds.map((s) => `<li><button class="seed" data-seed="${s.id}" data-title="${esc(s.title)}" ${s.flag === 'politics' ? 'disabled' : ''}>${esc(s.title)}</button><div class="small muted">${esc(s.source)}${s.flag === 'politics' ? '／政治の話題は運営だけが、どうでもいい切り口で出します' : ''}</div></li>`).join('')}</ul>`
    : '<div class="small">いまはありません。</div>';
  const app = mount(`${topBar('')}<div class="res-head dot">${px('icon-fukidashi', 3, { on: 'dark' })}お題箱</div>
    <section class="frame small">みんなでお題を出し合う箱です。投票の多いお題から運営が選びます。採用されると、お題とカードに「出題 〇〇さん」と載ります。</section>
    <section class="frame"><h2>出題ポイント</h2><div class="points dot"><span>ふるいを通る<b>+${b.points.post}</b></span><span>5人が遊びたい<b>+${b.points.votes}</b></span><span>採用<b>+${b.points.adopt}</b></span></div>
      <div class="small">投稿のポイントは1日1回まで。票は別々の回線から数えます。出題ポイントは「出題者の順位」だけに使い、予想の得点には混ざりません。通報で隠れたお題のポイントは取り消します。</div></section>
    <section class="frame"><h2>良いお題の5か条</h2><ol class="guide"><li>結果が読めない（ニュースや予報で分からない）</li><li>すぐ結果が出る（締切から24時間以内）</li><li>判定が一目で分かる（何を見るか書ける）</li><li>誰も傷つかない（事件・事故・災害・宗教・人の私生活や容姿はだめ。人の名前が入るお題は運営だけが出します）</li><li>想像するだけで笑える</li></ol></section>
    <section class="frame"><h2>ニュースの種（見出しから考える）</h2><div class="small" style="margin-bottom:6px">見出しを押すと、下の投稿欄に入ります。見出しそのものではなく、そのニュースの「どうでもいい端っこ」をお題にしてください。</div>${seeds}</section>
    <section class="frame"><h2>投票受付中</h2><ul class="list">${items}</ul></section>
    <section class="frame" id="post"><h2>お題を出す（名札が必要）</h2>
      <div class="small muted" data-seed-note></div>
      <label class="f">お題<input class="f" data-f="title" maxlength="60" placeholder="あしたの歌番組、オープニングの曲は何時何分に始まる？"></label>
      ${[0, 1, 2, 3].map((n) => `<label class="f">答え${n + 1}${n >= 2 ? '（採用は3つのお題から）' : ''}<input class="f" data-f="o${n}" maxlength="16"></label>`).join('')}
      <label class="f">判定方法（何を見て結果を決めるか）<input class="f" data-f="judge" maxlength="120" placeholder="番組の公式サイトの放送内容、または録画の時刻表示"></label>
      <label class="f">結果が出る日時<input class="f" type="datetime-local" data-f="at"></label>
      <label class="f">ジャンル<select class="f" data-f="genre">${b.genres.map((g) => `<option>${esc(g)}</option>`).join('')}</select></label>
      <button class="btn yellow dot" style="width:100%;margin-top:14px" data-submit>お題箱に入れる</button><div class="err" data-err></div></section>`);
  let newsId: number | null = null;
  app.querySelectorAll<HTMLButtonElement>('[data-seed]').forEach((btn) =>
    btn.addEventListener('click', () => {
      newsId = Number(btn.dataset.seed);
      app.querySelector('[data-seed-note]')!.textContent = `種：${btn.dataset.title}`;
      app.querySelector('#post')!.scrollIntoView({ behavior: 'smooth' });
      app.querySelector<HTMLInputElement>('[data-f="title"]')!.focus();
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-vote]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      try {
        await api(`/api/box/${btn.dataset.vote}/vote`, {});
        await box();
      } catch (e) {
        toast((e as Error).message);
      }
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-report]').forEach((btn) =>
    btn.addEventListener('click', async () => {
      if (!confirm('このお題を通報しますか？')) return;
      await api(`/api/box/${btn.dataset.report}/report`, {}).catch(() => undefined);
      toast('通報を受け付けました');
    }),
  );
  app.querySelector('[data-submit]')!.addEventListener('click', async () => {
    const v = (k: string) => app.querySelector<HTMLInputElement>(`[data-f="${k}"]`)!.value;
    const at = v('at');
    try {
      const res = await api<{ ok: boolean; reason?: string; awarded?: number }>('/api/box', {
        title: v('title'), options: [v('o0'), v('o1'), v('o2'), v('o3')].filter((x) => x.trim()), judgeMethod: v('judge'),
        resultAt: at ? new Date(at).toISOString() : '', genre: v('genre'), newsId,
      });
      if (res.ok) {
        toast(res.awarded ? `お題箱に入れました（出題ポイント +${res.awarded}）` : 'お題箱に入れました');
        await box();
      } else app.querySelector('[data-err]')!.textContent = res.reason ?? '受け付けられませんでした';
    } catch (e) {
      app.querySelector('[data-err]')!.textContent = (e as Error).message;
    }
  });
}

// ---------------------------------------------------------------- 遊び方

async function help(): Promise<void> {
  mount(`${topBar('')}<div class="res-head dot">遊び方</div>
    <section class="frame"><h2>テレビとニュースの端っこに賭ける</h2><div class="small">ヒーローインタビューの第一声、会見の長さ、決め台詞の回数、あしたの気温の小数点。どうでもいい一瞬を、全員で同じお題として予想します。お題は毎晩21時に公開。締切は出来事が始まる直前です。</div></section>
    <section class="frame"><h2>pt（ポイント）</h2><div class="small">お題ごとに100pt配られます。10〜100pt を賭けられます。持ち越しはしません。換金・売買・景品との交換・人にゆずることは、いっさいできません。</div></section>
    <section class="frame"><h2>当てた人が少ないほど高配当</h2><div class="small">全員の賭けた pt を1つの山にして、当たった人で賭けた量に応じて分けます（パリミュチュエル方式）。少人数でも倍率が極端にならないよう、運営が各答えに100pt ずつ「呼び水」を置いています。</div></section>
    <section class="frame"><h2>霧</h2><div class="small">締切の1時間前から霧が出て、オッズが見えなくなります。最終オッズは結果発表で明かします。</div></section>
    <section class="frame"><h2>結果の決まり方</h2><div class="small">締切のあと、名札のある人が「見た答え」と根拠（公式動画の時刻など）を報告します。運営が、お題ごとのきまりに沿って公開の記録を確かめて確定し、根拠を結果画面に載せます。中止や記録が見られないときは無効にして、全員に pt を返します。</div></section>
    <section class="frame"><h2>解説の2人</h2><div class="small">${px('kuma', 2)} <b>${DUO.kuma}</b>は、これまで多く出た答えに。${px('kitsune', 2, { flip: true })} <b>${DUO.kitsune}</b>は、少ない答えに賭けます。2人は「〇人だけ」の人数には入りません。</div></section>
    <section class="frame"><h2>まさか当て・ひとり当て</h2><div class="small">いちばん人気のない答えを当てると「まさか当て」（当てた人が3割以下、参加10人以上）。当てたのが自分1人だけなら「ひとり当て」。続けて当てると、連続的中の珍しさもカードに載ります。</div></section>
    <section class="frame"><h2>ずるはできません</h2><div class="small">同じ回線・同じ端末から別々の答えに賭けた札は、「〇人中〇人」の人数と順位に数えません。順位表に載るのは、名札を作って一定の数のお題を遊んだ人だけです。</div></section>
    <section class="frame"><h2>扱わないお題</h2><div class="small">事件・事故・災害・宗教、人の私生活や容姿、特定の企業や個人の評判はお題にしません。政治は「会見の第一声」「会見の長さ」のような、どうでもいい切り口だけを運営が出します。</div></section>
    <section class="frame"><h2>お金はかかりません</h2><div class="small">実際のお金を一切扱いません。将来、見た目の飾りや大きな部屋の有料プランを用意することがありますが、pt や順位には影響しません。</div></section>`);
}

// ---------------------------------------------------------------- 感想（お試し運用）

async function feedback(): Promise<void> {
  const meta = await api<{ feedbackChoices: string[] }>('/api/meta');
  const odai = Number(new URLSearchParams(location.search).get('odai')) || null;
  const app = mount(`${topBar('')}<div class="res-head dot">感想を送る</div>
    <section class="frame small">お試し運用中です。遊んでみた感想を、選ぶだけで送れます（いくつでも）。ひとことも歓迎です。名前や連絡先は書かないでください。</section>
    <section class="frame"><div class="chips">${meta.feedbackChoices.map((c) => `<button class="chip big" data-c="${esc(c)}" aria-pressed="false">${esc(c)}</button>`).join('')}</div>
      <label class="f">ひとこと（なくてもよい）<textarea class="f" data-t maxlength="400" rows="3"></textarea></label>
      <button class="btn yellow dot" style="width:100%;margin-top:12px" data-send>送る</button></section>`);
  const picked = new Set<string>();
  app.querySelectorAll<HTMLButtonElement>('[data-c]').forEach((b) =>
    b.addEventListener('click', () => {
      const c = b.dataset.c!;
      if (picked.has(c)) picked.delete(c);
      else picked.add(c);
      b.setAttribute('aria-pressed', String(picked.has(c)));
    }),
  );
  app.querySelector('[data-send]')!.addEventListener('click', async () => {
    try {
      await api('/api/feedback', { choices: [...picked], text: app.querySelector<HTMLTextAreaElement>('[data-t]')!.value, odaiId: odai });
      toast('ありがとうございます。届きました');
      go('/');
    } catch (e) {
      toast((e as Error).message);
    }
  });
}

// ---------------------------------------------------------------- 管理

interface AdminRes {
  days: Array<{ date: string; odai: null | { id: number; title: string; template: string; status: string; close_at: string; auto: boolean } }>;
  judging: Array<{ id: number; title: string; options: string[]; judgeRule: string | null; eventLabel: string | null; closeAt: string; tally: number[]; reports: Array<{ option: number; evidence: string; created_at: string }> }>;
  hidden: Array<{ id: number; title: string; reports: number }>;
  box: BoxItem[];
  seeds: Seed[];
  templates: Array<{ id: string; category: string; title: string; params: Array<{ key: string; label: string; example: string }>; closeRule: string; personal: boolean; auto: boolean }>;
  today: string;
}
interface MetricsRes {
  rows: Array<{ id: number; date: string; title: string; status: string; participants: number; newPlayers: number; returnRate: number | null; shares: number; landings: number; reports: number }>;
  feedback: Array<{ choices: string[]; text: string; at: string }>;
  tally: Record<string, number>;
}

const STATUS: Record<string, string> = { scheduled: '予約', open: '受付中', closed: '判定待ち', settling: '確定中', settled: '確定', void: '無効' };

async function admin(): Promise<void> {
  let token = sessionStorage.getItem('mm_admin') ?? '';
  const auth = () => ({ authorization: `Bearer ${token}` });
  if (!token) {
    const app = mount(`${topBar('')}<section class="frame"><h2>管理</h2><label class="f">管理用トークン<input class="f" type="password" data-t></label><button class="btn yellow" style="margin-top:12px" data-in>入る</button></section>`);
    app.querySelector('[data-in]')!.addEventListener('click', () => {
      token = app.querySelector<HTMLInputElement>('[data-t]')!.value;
      sessionStorage.setItem('mm_admin', token);
      void admin();
    });
    return;
  }
  const getJson = async <T,>(path: string): Promise<T> => {
    const r = await fetch(path, { headers: auth() });
    const j = (await r.json()) as T & { error?: string };
    if (!r.ok) throw new Error(j.error);
    return j;
  };
  let a: AdminRes;
  let m: MetricsRes;
  try {
    [a, m] = await Promise.all([getJson<AdminRes>('/api/admin'), getJson<MetricsRes>('/api/admin/metrics')]);
  } catch (e) {
    sessionStorage.removeItem('mm_admin');
    throw e;
  }
  const post = async (path: string, body: unknown) => {
    const r = await fetch(path, { method: 'POST', headers: { ...auth(), 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const j = (await r.json()) as { error?: string };
    if (!r.ok) throw new Error(j.error);
    return j;
  };
  const toIso = (v: string) => (v ? new Date(`${v}:00+09:00`).toISOString() : '');
  const tplOptions = a.templates.filter((t) => !t.auto).map((t) => `<option value="${t.id}">${esc(t.category)}：${esc(t.title.replace(/{[a-zA-Z0-9_]+}/g, '〇〇'))}${t.personal ? '（人）' : ''}</option>`).join('');
  const cal = a.days
    .map((d) => `<tr><td class="dot">${jpDate(d.date)}</td><td>${d.odai ? `<a href="/r/${d.odai.id}" data-link>#${d.odai.id}</a> ${esc(d.odai.title)}${d.odai.auto ? '<span class="tag">自動</span>' : ''}` : '<span class="muted">空き（自動で埋まります）</span>'}</td><td class="r">${d.odai ? `${STATUS[d.odai.status] ?? d.odai.status}<br><span class="small">${jpTime(d.odai.close_at)}</span>` : ''}</td></tr>`)
    .join('');
  const judging = a.judging.length
    ? a.judging.map((j) => `<div class="adm-j"><b>#${j.id} ${esc(j.title)}</b><div class="small">${j.eventLabel ? `${esc(j.eventLabel)} ／ ` : ''}締切 ${jpTime(j.closeAt)}<br>きまり：${esc(j.judgeRule)}</div>
        <div class="small">報告の内訳：${j.options.map((o, i) => `${esc(o)} <b>${j.tally[i]}</b>`).join(' ／ ')}</div>
        ${j.reports.length ? `<ul class="small rep">${j.reports.slice(0, 8).map((r) => `<li>${esc(j.options[r.option])}：${esc(r.evidence)}</li>`).join('')}</ul>` : '<div class="small muted">報告はまだありません</div>'}
        <select class="f" data-out="${j.id}">${j.options.map((o, i) => `<option value="${i}" ${j.tally[i] === Math.max(...j.tally) && Math.max(...j.tally) > 0 ? 'selected' : ''}>${esc(o)}</option>`).join('')}</select>
        <input class="f" data-note="${j.id}" placeholder="確かめた記録と値（例：球団公式動画 0:03「いやー」）">
        <div class="btns tight"><button class="btn yellow" data-confirm="${j.id}">この答えで確定</button><button class="btn" data-void="${j.id}">無効にする</button></div></div>`).join('')
    : '<div class="small">ありません</div>';
  const app = mount(`${topBar('')}<div class="res-head dot">管理</div>
    <section class="frame"><h2>判定待ち（報告をもとに確定）</h2>${judging}</section>
    <section class="frame"><h2>お題を作る（ひな形から）</h2>
      <label class="f">ひな形<select class="f" data-tpl>${tplOptions}</select></label>
      <div data-params></div>
      <label class="f">お題の日（前夜21時に公開）<input class="f" type="date" data-date value="${a.days[1]?.date ?? a.today}"></label>
      <label class="f">締切（出来事の直前）<input class="f" type="datetime-local" data-close></label>
      <label class="f">出来事の表示（例：18:00 試合開始）<input class="f" data-ev maxlength="40"></label>
      <button class="btn yellow" style="width:100%;margin-top:10px" data-create>予約する（同じ日の予約は差し替え）</button></section>
    <section class="frame"><h2>先の予定（21日）</h2><table class="final cal">${cal}</table></section>
    <section class="frame"><h2>お題箱から採用（答えが3つのもの）</h2><ul class="list">${a.box.map((b) => `<li><b>${esc(b.title)}</b> <span class="tag">${esc(b.genre)}</span> ${b.votes}票<div class="small">出題 ${esc(b.authorName)}さん／${esc(b.judgeMethod)}<br>結果が出る日時：${esc(jpTime(b.resultAt))}（締切より後・24時間以内であること）</div>
        <div class="adopt"><input class="f" type="date" data-ad-date="${b.id}" value="${a.days[1]?.date ?? a.today}"><input class="f" type="datetime-local" data-ad-close="${b.id}"><input class="f" data-ad-ev="${b.id}" placeholder="出来事の表示"></div>
        <button class="btn" data-adopt="${b.id}">採用する（+300）</button></li>`).join('') || '<li class="small">候補なし</li>'}</ul></section>
    <section class="frame"><h2>ニュースの種</h2><button class="btn" data-news>いま取り込む</button><ul class="list">${a.seeds.map((s) => `<li class="small">${esc(s.title)} <span class="muted">${esc(s.source)}</span>${s.flag === 'politics' ? '<span class="tag">政治</span>' : ''}</li>`).join('') || '<li class="small">ありません</li>'}</ul></section>
    <section class="frame"><h2>お試し運用の数字</h2><table class="final metrics"><tr><td>お題</td><td class="r">参加</td><td class="r">新規</td><td class="r">再訪</td><td class="r">シェア</td><td class="r">着地</td><td class="r">報告</td></tr>${m.rows.map((r) => `<tr><td>#${r.id}<br><span class="small">${jpDate(r.date)}</span></td><td class="r">${r.participants}</td><td class="r">${r.newPlayers}</td><td class="r">${r.returnRate === null ? '-' : `${Math.round(r.returnRate * 100)}%`}</td><td class="r">${r.shares}</td><td class="r">${r.landings}</td><td class="r">${r.reports}</td></tr>`).join('')}</table>
      <h2 style="margin-top:12px">感想</h2><div class="small">${Object.entries(m.tally).sort((x, y) => y[1] - x[1]).map(([k, v]) => `${esc(k)} <b>${v}</b>`).join(' ／ ') || 'まだありません'}</div>
      <ul class="list">${m.feedback.filter((f) => f.text).slice(0, 10).map((f) => `<li class="small">「${esc(f.text)}」<span class="muted">${esc(jpTime(f.at))}</span></li>`).join('')}</ul></section>
    <section class="frame"><h2>通報で隠れたお題</h2>${a.hidden.map((h) => `<div>${esc(h.title)}（通報${h.reports}）<button class="btn mini" data-mod="${h.id}" data-act="restore">戻す</button><button class="btn mini" data-mod="${h.id}" data-act="reject">却下</button></div>`).join('') || '<div class="small">ありません</div>'}</section>
    <section class="frame"><h2>時間（開発用・ALLOW_CLOCK=1 のときだけ）</h2><button class="btn" data-tick>見回りを今すぐ</button> <button class="btn" data-clock="3600000">1時間進める</button> <button class="btn" data-clock="86400000">1日進める</button></section>`);

  const paramsBox = app.querySelector<HTMLElement>('[data-params]')!;
  const showParams = () => {
    const t = a.templates.find((x) => x.id === app.querySelector<HTMLSelectElement>('[data-tpl]')!.value);
    paramsBox.innerHTML = (t?.params ?? []).map((p) => `<label class="f">${esc(p.label)}<input class="f" data-pv="${esc(p.key)}" placeholder="${esc(p.example)}"></label>`).join('')
      + (t?.personal ? '<div class="small err">人が入るお題です。本人が自分から使う決め台詞だけ、私生活や容姿に触れないこと（D044）</div>' : '');
  };
  app.querySelector('[data-tpl]')!.addEventListener('change', showParams);
  showParams();

  const run = (sel: string, fn: (el: HTMLElement) => Promise<unknown>) =>
    app.querySelectorAll<HTMLElement>(sel).forEach((el) =>
      el.addEventListener('click', async () => {
        try {
          await fn(el);
          toast('しました');
          await admin();
        } catch (e) {
          toast((e as Error).message);
        }
      }),
    );
  const val = (sel: string) => app.querySelector<HTMLInputElement | HTMLSelectElement>(sel)!.value;
  run('[data-create]', () => {
    const values: Record<string, string> = {};
    paramsBox.querySelectorAll<HTMLInputElement>('[data-pv]').forEach((i) => (values[i.dataset.pv!] = i.value));
    return post('/api/admin/odai', { templateId: val('[data-tpl]'), date: val('[data-date]'), values, closeAt: toIso(val('[data-close]')) || undefined, eventLabel: val('[data-ev]') });
  });
  run('[data-confirm]', (el) => post(`/api/admin/confirm/${el.dataset.confirm}`, { outcome: Number(val(`[data-out="${el.dataset.confirm}"]`)), note: val(`[data-note="${el.dataset.confirm}"]`) }));
  run('[data-void]', (el) => {
    if (!confirm('このお題を無効にして、全員に pt を返しますか？')) return Promise.reject(new Error('やめました'));
    return post(`/api/admin/void/${el.dataset.void}`, { note: val(`[data-note="${el.dataset.void}"]`) || '記録が確かめられないため' });
  });
  run('[data-adopt]', (el) => {
    const id = el.dataset.adopt!;
    return post(`/api/admin/adopt/${id}`, { date: val(`[data-ad-date="${id}"]`), closeAt: toIso(val(`[data-ad-close="${id}"]`)), eventLabel: val(`[data-ad-ev="${id}"]`) });
  });
  run('[data-news]', () => post('/api/admin/news', {}));
  run('[data-mod]', (el) => post(`/api/admin/box/${el.dataset.mod}/${el.dataset.act}`, {}));
  run('[data-tick]', () => post('/api/admin/tick', {}));
  run('[data-clock]', (el) => post('/api/admin/clock', { addMs: Number(el.dataset.clock) }));
}

export const pages = { trends, rank, rooms, room, box, help, feedback, admin };
