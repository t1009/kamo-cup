/** 日誌・住人・順位・ルーム・お題箱・検証・遊び方・管理の画面。 */
import { api, esc, jpDate, mount, px, toast } from './ui.ts';
import { topBar, go } from './main.ts';
import { sha256Hex } from '../core/commit.ts';
import { TITLE_RULES } from '../core/titles.ts';

interface Resident { name: string; job: string; sprite: string; intro: string }
const WEATHER: Record<string, string> = { sunny: '晴れ', cloudy: 'くもり', rain: '雨' };

async function diary(): Promise<void> {
  const d = await api<{ days: Array<{ day: string; odaiId: number; weather: string | null; pop: number | null; lines: Array<{ resident: string; text: string }> }>; residents: Record<string, Resident> }>('/api/diary');
  const filter = new URLSearchParams(location.search).get('who');
  const tabs = Object.entries(d.residents)
    .map(([id, r]) => `<a class="btn ${filter === id ? 'yellow' : ''}" href="/diary${filter === id ? '' : `?who=${id}`}" data-link>${px(r.sprite, 2)}${esc(r.name)}</a>`)
    .join('');
  const days = d.days.length
    ? d.days
        .map((day) => {
          const lines = day.lines.filter((l) => !filter || l.resident === filter);
          return `<section class="frame"><h2>${jpDate(day.day)}　天気：${esc(WEATHER[day.weather ?? ''] ?? '-')}（予報 ${day.pop ?? '-'}%）　<a href="/r/${day.odaiId}" data-link>#${day.odaiId}</a></h2>${lines
            .map((l) => `<div class="diary-line">${px(l.resident, 2)}<span>${esc(l.text)}</span></div>`)
            .join('')}</section>`;
        })
        .join('')
    : `<section class="frame small">まだ日誌はありません。最初の結果発表のあとに書かれます。</section>`;
  mount(`${topBar('')}<div class="res-head dot">${px('icon-nisshi', 3, { on: 'dark' })}村の日誌</div>
    <section class="frame small">住人の毎日の出来事です。天気や曜日、前の日の出来事で、住人のふるまいにはクセがあります。読みこむほど、あしたの一番勝負が当てやすくなります。</section>
    <div style="display:flex;flex-wrap:wrap;gap:12px;margin:18px 16px 0">${tabs}</div>
    ${days}
    <section class="frame"><h2>住人</h2>${Object.entries(d.residents).map(([id, r]) => `<a href="/folk/${id}" data-link class="npc" style="text-decoration:none;color:inherit">${px(r.sprite, 2)}<span><b>${esc(r.name)}</b>（${esc(r.job)}）</span></a>`).join('')}</section>`);
}

async function folk([id]: string[]): Promise<void> {
  const d = await api<{ residents: Record<string, Resident>; days: Array<{ day: string; lines: Array<{ resident: string; text: string }> }> }>('/api/diary');
  const r = d.residents[id!];
  if (!r) throw new Error('その住人は村にいません');
  const lines = d.days.flatMap((day) => day.lines.filter((l) => l.resident === id).map((l) => ({ day: day.day, text: l.text }))).slice(0, 20);
  mount(`${topBar('')}<section class="frame"><div class="folk">${px(r.sprite, 4)}<div><div class="dot" style="font-size:22px;color:var(--yellow)">${esc(r.name)}</div><div class="small">${esc(r.job)}</div></div></div>
    <p>${esc(r.intro)}</p></section>
    <section class="frame"><h2>最近の${esc(r.name)}</h2>${lines.length ? lines.map((l) => `<div class="small">${jpDate(l.day)}　${esc(l.text)}</div>`).join('') : '<div class="small">まだ記録がありません。</div>'}</section>
    <div class="btns"><a class="btn" href="/diary" data-link>日誌へ</a><a class="btn" href="/" data-link>今日のお題へ</a></div>`);
}

interface RankRes {
  season: number; minDays: number;
  board: Array<{ rank: number; name: string; total: number; days: number; masaka: number; title: string; me: boolean }>;
  me: null | { name: string | null; hasNameplate: boolean; streak: number; days: number; hits: number; masaka: number; total: number; title: string; needDays: number };
  namePrefix: string[]; nameCore: string[];
}

async function rank(): Promise<void> {
  const r = await api<RankRes>('/api/rank');
  const me = r.me;
  const board = r.board.length
    ? `<ul class="list">${r.board.map((b) => `<li class="rank-row ${b.me ? 'me' : ''}"><span class="n dot">${b.rank}</span><span>${esc(b.name)}<span class="tag">${esc(b.title)}</span><br><span class="small">${b.days}日・まさか当て${b.masaka}回</span></span><span class="dot">${b.total}</span></li>`).join('')}</ul>`
    : `<div class="small">まだ順位に載っている人はいません。名札を作って${r.minDays}日以上遊ぶと載ります。</div>`;
  const plate = me?.hasNameplate
    ? `<div>名札：<b>${esc(me.name)}</b></div>`
    : `<div class="small">順位表に載るには名札が要ります。名前は、ことばの組み合わせから選びます。</div>
       <label class="f">どこの<select class="f" data-p>${r.namePrefix.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select></label>
       <label class="f">だれ<select class="f" data-c>${r.nameCore.map((n, i) => `<option value="${i}">${esc(n)}</option>`).join('')}</select></label>
       <button class="btn yellow" data-plate style="margin-top:12px;width:100%">名札を作る</button>`;
  const app = mount(`${topBar('')}<div class="res-head dot">${px('donguri', 3)}第${r.season}季の順位</div>
    <section class="frame"><h2>あなた</h2>${me ? `<div class="dot" style="font-size:20px;color:var(--yellow)">${esc(me.title)}</div>
      <div class="small">この季節 ${me.days}日・的中${me.hits}回・まさか当て${me.masaka}回・得点 ${me.total}${me.streak > 0 ? `・いま${me.streak}日連続で的中中` : ''}${me.needDays > 0 ? `<br>順位に載るまで、あと${me.needDays}日` : ''}</div>` : '<div class="small">まだ遊んでいません。</div>'}
      <div style="margin-top:10px">${plate}</div></section>
    <section class="frame"><h2>順位（28日ごとに入れかわります）</h2>${board}</section>
    <section class="frame"><h2>二つ名のつき方</h2>${TITLE_RULES.map((t) => `<div class="small"><b>${esc(t.title)}</b>：${esc(t.how)}</div>`).join('')}</section>`);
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

async function rooms(): Promise<void> {
  const r = await api<{ rooms: Array<{ code: string; name: string; members: number }> }>('/api/rooms');
  const app = mount(`${topBar('')}<div class="res-head dot">${px('icon-heya', 3, { on: 'dark' })}仲間内ルーム</div>
    <section class="frame small">友だち同士で、同じ今日のお題に賭けて、部屋の中の結果を見せ合えます。配当は村全体の山で決まるので、少人数でもオッズはぶれません。1部屋10人まで。</section>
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
  const r = await api<{ code: string; name: string; maxMembers: number; isMember: boolean; members: Array<{ name: string; me: boolean; betToday: boolean; last: null | { option: number; net: number; hit: boolean; kind: string } }>; last: null | { id: number; title: string; options: string[]; outcome: number; players: number; hits: number } }>(`/api/rooms/${code}`);
  const link = `${location.origin}/room/${r.code}`;
  const lastBlock = r.last
    ? `<section class="frame"><h2>前回 #${r.last.id}「${esc(r.last.title)}」</h2>
       <div class="dot" style="font-size:18px;color:var(--yellow)">この部屋で当てたのは ${r.last.players}人中 ${r.last.hits}人</div>
       <ul class="list">${r.members.map((m) => `<li>${esc(m.name)}${m.me ? '（あなた）' : ''}：${m.last ? `${esc(r.last!.options[m.last.option])} ${m.last.hit ? '<b style="color:var(--leaf)">的中</b>' : 'はずれ'}（${m.last.net >= 0 ? '+' : ''}${m.last.net}）` : '不参加'}</li>`).join('')}</ul></section>`
    : '';
  const app = mount(`${topBar('')}<div class="res-head dot">${esc(r.name)}</div>
    <section class="frame"><h2>今日のお題（${r.members.length}/${r.maxMembers}人）</h2>
      <ul class="list">${r.members.map((m) => `<li>${esc(m.name)}${m.me ? '（あなた）' : ''}　${m.betToday ? '<b style="color:var(--yellow)">賭けた</b>' : '<span class="muted">まだ</span>'}</li>`).join('')}</ul>
      <div class="small">何に賭けたかは、締切のあとに見られます。名前は名札の名前です（名札がない人は「村人」）。</div></section>
    ${lastBlock}
    ${r.isMember
      ? `<section class="frame"><h2>友だちを招く</h2><input class="f" readonly value="${esc(link)}"><button class="btn yellow" style="width:100%;margin-top:8px" data-copy>招待リンクをコピー</button></section>
         <div class="btns"><a class="btn red dot" href="/" data-link>今日のお題に賭ける</a><a class="btn" href="/room" data-link>部屋の一覧</a></div>`
      : `<div class="btns"><button class="btn yellow dot" data-join>この部屋に入る</button><a class="btn" href="/" data-link>今日のお題へ</a></div>`}`);
  app.querySelector('[data-copy]')?.addEventListener('click', () => navigator.clipboard.writeText(`まさか村の寄り合いに入ってね ${link}`).then(() => toast('コピーしました')));
  app.querySelector('[data-join]')?.addEventListener('click', async () => {
    try {
      await api(`/api/rooms/${r.code}/join`, {});
      await room([r.code]);
    } catch (e) {
      toast((e as Error).message);
    }
  });
}

interface BoxItem { id: number; authorName: string; title: string; options: string[]; judgeMethod: string; resultAt: string; genre: string; status: string; votes: number; voted: boolean }

async function box(): Promise<void> {
  const b = await api<{ items: BoxItem[]; genres: string[] }>('/api/box');
  const items = b.items.length
    ? b.items.map((i) => `<li><div><b>${esc(i.title)}</b>${i.status === 'adopted' ? '<span class="tag">採用</span>' : ''}<span class="tag">${esc(i.genre)}</span></div>
        <div class="small">選択肢：${i.options.map(esc).join(' ／ ')}<br>判定：${esc(i.judgeMethod)}<br>出題 ${esc(i.authorName)}さん</div>
        <div style="display:flex;gap:10px;margin-top:6px;align-items:center"><button class="btn ${i.voted ? '' : 'yellow'}" data-vote="${i.id}" ${i.voted || i.status !== 'visible' ? 'disabled' : ''}>${i.voted ? '投票ずみ' : 'これで遊びたい'}</button><span class="dot">${i.votes}票</span>
        <button class="btn" data-report="${i.id}" style="margin-left:auto;font-size:12px;padding:6px 10px">通報</button></div></li>`).join('')
    : '<li class="small">まだ投稿はありません。最初のお題を出してみませんか。</li>';
  const app = mount(`${topBar('')}<div class="res-head dot">${px('fuseda', 2)}お題箱</div>
    <section class="frame small">日曜特番のお題を、みんなで出し合う箱です。投票の多いお題から、マサカエル（運営）が選びます。採用されると、結果カードに「出題 〇〇さん」と載ります。</section>
    <section class="frame"><h2>良いお題の5か条</h2><ol class="guide"><li>結果が読めない（予報やニュースで分からない）</li><li>すぐ結果が出る（8日以内）</li><li>判定が一目で分かる（何を見るか書ける）</li><li>誰も傷つかない（実在の人・事件・災害・政治・宗教・企業の評判はだめ）</li><li>想像するだけで笑える</li></ol></section>
    <section class="frame"><h2>投票受付中</h2><ul class="list">${items}</ul></section>
    <section class="frame"><h2>お題を出す（名札が必要）</h2>
      <label class="f">お題<input class="f" data-f="title" maxlength="60" placeholder="月曜の正午、福岡の気温の小数点以下は？"></label>
      ${[0, 1, 2, 3].map((n) => `<label class="f">選択肢${n + 1}${n >= 2 ? '（なくてもよい）' : ''}<input class="f" data-f="o${n}" maxlength="16"></label>`).join('')}
      <label class="f">判定方法（何を見て結果を決めるか）<input class="f" data-f="judge" maxlength="120" placeholder="気象庁のアメダス「福岡」の月曜12時の気温を見る"></label>
      <label class="f">結果が出る日時<input class="f" type="datetime-local" data-f="at"></label>
      <label class="f">ジャンル<select class="f" data-f="genre">${b.genres.map((g) => `<option>${esc(g)}</option>`).join('')}</select></label>
      <button class="btn yellow dot" style="width:100%;margin-top:14px" data-submit>お題箱に入れる</button><div class="err" data-err></div></section>`);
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
      const res = await api<{ ok: boolean; reason?: string }>('/api/box', {
        title: v('title'), options: [v('o0'), v('o1'), v('o2'), v('o3')].filter((x) => x.trim()), judgeMethod: v('judge'),
        resultAt: at ? new Date(at).toISOString() : '', genre: v('genre'),
      });
      if (res.ok) {
        toast('お題箱に入れました');
        await box();
      } else app.querySelector('[data-err]')!.textContent = res.reason ?? '受け付けられませんでした';
    } catch (e) {
      app.querySelector('[data-err]')!.textContent = (e as Error).message;
    }
  });
}

async function verify([id]: string[]): Promise<void> {
  const v = await api<{ id: number; title: string; seed: string; outcome: number; commitHash: string; payload: string }>(`/api/verify/${id}`);
  const hash = await sha256Hex(v.payload);
  const ok = hash === v.commitHash;
  mount(`${topBar('')}<div class="res-head dot">結果の検証 #${v.id}</div>
    <section class="frame"><h2>${esc(v.title)}</h2><div class="small">出題のとき（結果発表の前）に、次のハッシュを公開していました。</div>
      <div class="dot small" style="word-break:break-all">${esc(v.commitHash)}</div>
      <div class="small" style="margin-top:10px">発表のあとに公開した「種:番号:結果」</div><div class="dot small" style="word-break:break-all">${esc(v.payload)}</div>
      <div class="small" style="margin-top:10px">あなたのブラウザで SHA-256 を計算した値</div><div class="dot small" style="word-break:break-all">${esc(hash)}</div>
      <div class="badge dot ${ok ? '' : 'gray'}" style="font-size:20px">${ok ? '一致しました' : '一致しません'}</div>
      <div class="small" style="margin-top:10px">一致していれば、結果は締切の前から決まっていて、あとから変えられていないことになります。</div></section>
    <div class="btns"><a class="btn" href="/r/${v.id}" data-link>結果へ</a><a class="btn" href="/" data-link>今日のお題へ</a></div>`);
}

async function help(): Promise<void> {
  mount(`${topBar('')}<div class="res-head dot">遊び方</div>
    <section class="frame"><h2>1日1題、全員で同じお題</h2><div class="small">毎晩21時に「あしたの一番勝負」が出ます。ドット絵の村の住人が、あした何をやらかすか。選択肢から1つ選んで、どんぐりを賭けます。日曜は村の外の現実のお題（日曜特番）です。</div></section>
    <section class="frame"><h2>どんぐり</h2><div class="small">毎日100個配られます。10〜100個を賭けられます。翌日には持ち越しません。換金・売買・景品との交換・人にゆずることは、いっさいできません。</div></section>
    <section class="frame"><h2>当てた人が少ないほど高配当</h2><div class="small">全員の賭けた どんぐりを1つの山にして、当たった人で賭けた量に応じて分けます（パリミュチュエル方式）。少人数でも倍率が極端にならないよう、マサカエルが各選択肢に100個ずつ「呼び水」を置いています。</div></section>
    <section class="frame"><h2>霧</h2><div class="small">締切の1時間前（20時）から霧が出て、オッズが見えなくなります。最終オッズは結果発表で明かされます。</div></section>
    <section class="frame"><h2>まさか当て・ひとり当て</h2><div class="small">いちばん人気のない答えを当てると「まさか当て」（当てた人が3割以下のとき）。当てたのが自分1人だけなら「ひとり当て」（参加10人以上）。何日も続けて当てると、連続的中の珍しさもカードに載ります。</div></section>
    <section class="frame" id="verify"><h2>結果は先に決まっています</h2><div class="small">村のお題の結果は、出題のときに乱数の種から決まっています。種と結果のハッシュを先に公開し、発表のあとに種を公開するので、あとから変えていないことを誰でも確かめられます。</div></section>
    <section class="frame"><h2>ずるはできません</h2><div class="small">同じ回線・同じ端末から別々の答えに賭けた札は、「〇人中〇人」の人数と順位に数えません。順位表に載るのは、名札を作って14日以上遊んだ人だけです。</div></section>
    <section class="frame"><h2>お金はかかりません</h2><div class="small">このゲームでは実際のお金を一切扱いません。将来、見た目の飾りや大きな部屋の有料プランを用意することがありますが、どんぐりや順位には影響しません。</div></section>`);
}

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
  let a: { judging: Array<{ id: number; title: string; options: string[]; judgeMethod: string }>; sundays: Array<{ id: number; date: string; title: string; author_name: string }>; hidden: Array<{ id: number; title: string; reports: number }>; box: BoxItem[]; recentGenres: string[] };
  try {
    a = await fetch('/api/admin', { headers: auth() }).then(async (r) => {
      if (!r.ok) throw new Error(((await r.json()) as { error: string }).error);
      return r.json();
    });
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
  const app = mount(`${topBar('')}<div class="res-head dot">管理</div>
    <section class="frame"><h2>判定待ちの日曜特番</h2>${a.judging.length ? a.judging.map((j) => `<div style="margin-bottom:12px"><b>#${j.id} ${esc(j.title)}</b><div class="small">判定方法：${esc(j.judgeMethod)}</div>
      <select class="f" data-out="${j.id}">${j.options.map((o, i) => `<option value="${i}">${esc(o)}</option>`).join('')}</select>
      <input class="f" data-note="${j.id}" placeholder="根拠（見たページや数値）"><button class="btn yellow" style="margin-top:6px" data-judge="${j.id}">この結果で精算する</button></div>`).join('') : '<div class="small">ありません</div>'}</section>
    <section class="frame"><h2>お題箱から採用（直近の特番のジャンル：${esc(a.recentGenres.join('、') || 'なし')}）</h2>
      <label class="f">採用する日曜<select class="f" data-sun>${a.sundays.map((s) => `<option value="${s.date}">${esc(s.date)}（いまは「${esc(s.title)}」）</option>`).join('')}</select></label>
      <ul class="list">${a.box.map((b) => `<li><b>${esc(b.title)}</b> <span class="tag">${esc(b.genre)}</span> ${b.votes}票<div class="small">${esc(b.judgeMethod)}<br>結果が出る日時：${esc(new Date(b.resultAt).toLocaleString('ja-JP', { timeZone: 'Asia/Tokyo' }))}（特番の締切 21時より後であること）</div><button class="btn" data-adopt="${b.id}" ${a.recentGenres.slice(0, 1).includes(b.genre) ? 'title="先週と同じジャンルです"' : ''}>採用する</button></li>`).join('') || '<li class="small">候補なし（作り置きのお題が出ます）</li>'}</ul></section>
    <section class="frame"><h2>通報で隠れたお題</h2>${a.hidden.map((h) => `<div>${esc(h.title)}（通報${h.reports}）<button class="btn" data-mod="${h.id}" data-act="restore">戻す</button><button class="btn" data-mod="${h.id}" data-act="reject">却下</button></div>`).join('') || '<div class="small">ありません</div>'}</section>
    <section class="frame"><h2>時間（開発用・ALLOW_CLOCK=1 のときだけ）</h2><button class="btn" data-tick>見回りを今すぐ</button> <button class="btn" data-clock="3600000">1時間進める</button> <button class="btn" data-clock="86400000">1日進める</button><div class="small" data-now></div></section>`);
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
  run('[data-judge]', (el) => post(`/api/admin/judge/${el.dataset.judge}`, { outcome: Number(app.querySelector<HTMLSelectElement>(`[data-out="${el.dataset.judge}"]`)!.value), note: app.querySelector<HTMLInputElement>(`[data-note="${el.dataset.judge}"]`)!.value }));
  run('[data-adopt]', (el) => post(`/api/admin/adopt/${el.dataset.adopt}`, { date: app.querySelector<HTMLSelectElement>('[data-sun]')!.value }));
  run('[data-mod]', (el) => post(`/api/admin/box/${el.dataset.mod}/${el.dataset.act}`, {}));
  run('[data-tick]', () => post('/api/admin/tick', {}));
  run('[data-clock]', (el) => post('/api/admin/clock', { addMs: Number(el.dataset.clock) }));
}

export const pages = { diary, folk, rank, rooms, room, box, verify, help, admin };
