/**
 * HTTP の入口（Hono）。Node（ローカル）と Cloudflare Workers（本番）で共通。
 */
import { Hono, type Context } from 'hono';
import { getCookie, setCookie } from 'hono/cookie';
import { secureHeaders } from 'hono/secure-headers';
import {
  GameError,
  adoptBox,
  confirmResult,
  createOdai,
  createRoom,
  getAdmin,
  getMetrics,
  getRank,
  getResult,
  getRoom,
  getToday,
  getTrends,
  importNews,
  joinRoom,
  listBox,
  listMyRooms,
  logEvent,
  makeNameplate,
  moderateBox,
  placeBet,
  redeemInvite,
  reportBox,
  submitBox,
  submitFeedback,
  submitReport,
  tick,
  voidOdai,
  voteBox,
  type GameCtx,
  type OdaiRow,
  type Who,
} from './game.ts';
import { log } from './log.ts';
import { countEvent, countReport } from './kamocount.ts';
import { buyDeco, equipDeco, settleFinals, shareReward, useItem, walletView } from './kamowallet.ts';
import { acceptableDates, cardDataOf, createLeague, createMatch, getAlbum, getHall, getNews, getWeek, joinLeague, myLeagues, setLeagueNick, getFinal, getRun, issueTransfer, jstDate, kamoKey, placeFinalBet, publicRun, rankOf, redeemTransfer, submitRun } from './kamo.ts';
import { renderKamoCard } from '../pixel/kamo-card.ts';
import { lookName } from '../web/duck/look.ts';
import { sha256Hex } from '../core/commit.ts';
import { isLeastPopular, MASAKA_MAX_SHARE, MIN_PARTICIPANTS_FOR_TITLE } from '../core/rarity.ts';
import { renderCard, BADGE, cardLines, type CardKind } from '../pixel/card.ts';
import type { SceneKind } from '../pixel/scenes.ts';
import { encodePng, type Deflate } from '../pixel/raster.ts';
import { PALETTES, SPRITES } from '../generated/art.ts';

export interface AppDeps {
  ctx: GameCtx;
  adminToken: string;
  salt: string;
  /** 公開時の URL（OGP の絶対 URL に使う）。例 https://masaka-chukei.example */
  publicOrigin: string;
  deflate: Deflate;
  /** 画面の index.html の中身。 */
  indexHtml: () => Promise<string>;
  /** KAMO CUP の画面（duck.html）の中身。シェアの着地ページに使う。 */
  duckHtml?: () => Promise<string>;
  /** KAMO CUP の運営者の名前と問い合わせ先（規約・プライバシーのページに出す。環境変数 KAMO_OPERATOR・KAMO_CONTACT）。 */
  kamoOperator?: string;
  kamoContact?: string;
  /** true なら、トップページ（/）で KAMO CUP を開く（KAMO CUP を公開するとき。環境変数 KAMO_HOME=1）。 */
  kamoHome?: boolean;
  /** おかわりの卵の前の広告（off / placeholder。環境変数 KAMO_AD）。 */
  kamoAd?: string;
  /** 接続元の IP。 */
  getIp: (c: Context) => string;
  /** 開発用: 時計を進める（本番では undefined）。 */
  shiftClock?: (ms: number) => void;
  /** 同じ回線のまとまりから1分に書き込める回数（既定 30）。 */
  rateLimitPerMin?: number;
  /** アクセスのたびに見回るか（既定 true）。Workers では Cron に任せるので false。 */
  tickOnRequest?: boolean;
  /** ニュースの種を取ってくる（管理画面のボタンから）。 */
  fetchNews?: () => Promise<Array<{ source: string; xml: string }>>;
}

const COOKIE = 'mm_pid';
const CARD_KINDS: CardKind[] = ['hitori', 'masaka', 'atari', 'hazure', 'zenmetsu', 'invite'];
const THEME = 'jikkyo';

/** IP の範囲（IPv4 は /24、IPv6 は /64）。 */
export function ipPrefix(ip: string): string {
  const v4 = /(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (v4) return v4[1]!.split('.').slice(0, 3).join('.');
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const tl = ip.includes('::') ? (tail ? tail.split(':') : []) : [];
  const groups = ip.includes('::') ? [...h, ...Array<string>(Math.max(0, 8 - h.length - tl.length)).fill('0'), ...tl] : h;
  return groups.slice(0, 4).map((g) => parseInt(g || '0', 16).toString(16)).join(':');
}

/** シェアの種類が、実際の結果で名乗れるものかを確かめる。 */
export function allowedKinds(res: { human_count: number; hit_count: number; option_counts: string } | undefined, outcome: number | null): Set<CardKind> {
  if (!res || outcome === null) return new Set(['invite']);
  if (res.hit_count === 0) return new Set(['zenmetsu']);
  const kinds = new Set<CardKind>(['atari', 'hazure']);
  const counts = JSON.parse(res.option_counts) as number[];
  if (res.human_count >= MIN_PARTICIPANTS_FOR_TITLE) {
    if (res.hit_count === 1) kinds.add('hitori');
    if (isLeastPopular(counts, outcome) && res.hit_count / res.human_count <= MASAKA_MAX_SHARE) kinds.add('masaka');
  }
  return kinds;
}

function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** 締切の時刻を「締切 11/12 18:00」の形に。 */
export function closeText(closeAtIso: string): string {
  const d = new Date(Date.parse(closeAtIso) + 9 * 3600e3);
  return `締切 ${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

export function createApp(deps: AppDeps) {
  const { ctx } = deps;
  const app = new Hono();
  const hits = new Map<string, { n: number; at: number }>();

  const playerId = (c: Context, issue: boolean): string | null => {
    let id = getCookie(c, COOKIE) ?? null;
    if (id && !/^[0-9a-f]{32}$/.test(id)) id = null;
    if (!id && issue) {
      const b = new Uint8Array(16);
      crypto.getRandomValues(b);
      id = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
      setCookie(c, COOKIE, id, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 60 * 60 * 24 * 400, secure: deps.publicOrigin.startsWith('https') });
    }
    return id;
  };

  const who = async (c: Context): Promise<Who> => {
    const pid = playerId(c, true)!;
    const device = (c.req.header('x-device') ?? '').slice(0, 64).replace(/[^0-9a-zA-Z-]/g, '') || `nodev-${pid}`;
    const client = (c.req.header('x-client') ?? '').slice(0, 120);
    const fp = [ipPrefix(deps.getIp(c)), c.req.header('user-agent') ?? '', c.req.header('accept-language') ?? '', client, deps.salt].join('|');
    return { playerId: pid, deviceId: device, networkKey: (await sha256Hex(fp)).slice(0, 32) };
  };

  const limit = async (c: Context) => {
    const key = ipPrefix(deps.getIp(c));
    const now = Date.now();
    const h = hits.get(key);
    if (!h || now - h.at > 60_000) hits.set(key, { n: 1, at: now });
    else if (++h.n > (deps.rateLimitPerMin ?? 30)) throw new GameError('少し時間をおいてから、もう一度どうぞ', 429);
    if (hits.size > 5000) hits.clear();
  };

  const requireAdmin = (c: Context) => {
    const auth = c.req.header('authorization') ?? '';
    if (!deps.adminToken || auth !== `Bearer ${deps.adminToken}`) throw new GameError('管理用のトークンが違います', 401);
  };

  // 安全のためのヘッダー（OGP の画像は SNS から読まれるので、取得元の制限はかけない）
  app.use('*', secureHeaders({ crossOriginResourcePolicy: false, crossOriginEmbedderPolicy: false }));

  app.onError((err, c) => {
    if (err instanceof GameError) return c.json({ error: err.message }, err.status as 400);
    log.error('思わぬ失敗', err);
    return c.json({ error: 'うまくいきませんでした。時間をおいてもう一度どうぞ' }, 500);
  });

  let lastTick = 0;
  app.use('/api/*', async (_c, next) => {
    const now = ctx.now();
    if (deps.tickOnRequest !== false && now - lastTick > 15_000) {
      lastTick = now;
      try {
        await tick(ctx);
      } catch (e) {
        log.error('見回りに失敗しました', e);
      }
    }
    await next();
  });

  // ---------- 遊ぶ
  app.get('/api/meta', (c) => c.json({ host: new URL(deps.publicOrigin).host, invite: !!ctx.inviteCodes?.length, feedbackChoices: ctx.words.feedbackChoices }));
  app.get('/api/today', async (c) => c.json(await getToday(ctx, playerId(c, true))));
  app.post('/api/invite', async (c) => {
    await limit(c);
    const b = await c.req.json<{ code: string }>();
    await redeemInvite(ctx, playerId(c, true)!, String(b.code ?? ''));
    return c.json({ ok: true });
  });
  app.post('/api/bet', async (c) => {
    await limit(c);
    const body = await c.req.json<{ odaiId: number; option: number; stake: number; reason?: string | null }>();
    await placeBet(ctx, await who(c), { odaiId: Number(body.odaiId), option: Number(body.option), stake: Number(body.stake), reason: body.reason ?? null });
    return c.json(await getToday(ctx, playerId(c, false)));
  });
  app.post('/api/report', async (c) => {
    await limit(c);
    const b = await c.req.json<{ odaiId: number; option: number; evidence: string }>();
    await submitReport(ctx, await who(c), Number(b.odaiId), Number(b.option), String(b.evidence ?? ''));
    return c.json(await getToday(ctx, playerId(c, false)));
  });
  app.get('/api/result/:id', async (c) => c.json(await getResult(ctx, Number(c.req.param('id')), playerId(c, false))));
  app.get('/api/trends', async (c) => c.json(await getTrends(ctx)));
  app.get('/api/rank', async (c) => c.json(await getRank(ctx, playerId(c, false))));
  app.post('/api/nameplate', async (c) => {
    await limit(c);
    const b = await c.req.json<{ prefix: number; core: number }>();
    return c.json({ name: await makeNameplate(ctx, playerId(c, true)!, Number(b.prefix), Number(b.core)) });
  });
  app.post('/api/feedback', async (c) => {
    await limit(c);
    const b = await c.req.json<{ choices: string[]; text: string; odaiId?: number | null }>();
    await submitFeedback(ctx, playerId(c, true)!, Array.isArray(b.choices) ? b.choices.map(String) : [], String(b.text ?? ''), b.odaiId ? Number(b.odaiId) : null);
    return c.json({ ok: true });
  });
  app.post('/api/event', async (c) => {
    await limit(c);
    const b = await c.req.json<{ kind: string; odaiId?: number | null }>();
    await logEvent(ctx, playerId(c, true)!, String(b.kind), b.odaiId ? Number(b.odaiId) : null);
    return c.json({ ok: true });
  });

  // ---------- ルーム
  app.post('/api/rooms', async (c) => {
    await limit(c);
    return c.json({ code: await createRoom(ctx, playerId(c, true)!) });
  });
  app.post('/api/rooms/:code/join', async (c) => {
    await limit(c);
    await joinRoom(ctx, playerId(c, true)!, c.req.param('code'));
    return c.json(await getRoom(ctx, playerId(c, false), c.req.param('code')));
  });
  app.get('/api/rooms', async (c) => c.json(await listMyRooms(ctx, playerId(c, false))));
  app.get('/api/rooms/:code', async (c) => c.json(await getRoom(ctx, playerId(c, false), c.req.param('code'))));

  // ---------- お題箱
  app.get('/api/box', async (c) => c.json(await listBox(ctx, playerId(c, false))));
  app.post('/api/box', async (c) => {
    await limit(c);
    const b = await c.req.json<{ title: string; options: string[]; judgeMethod: string; resultAt: string; genre: string; newsId?: number | null }>();
    return c.json(await submitBox(ctx, playerId(c, true)!, {
      title: String(b.title ?? ''), options: Array.isArray(b.options) ? b.options.map(String) : [], judgeMethod: String(b.judgeMethod ?? ''),
      resultAt: String(b.resultAt ?? ''), genre: String(b.genre ?? ''), newsId: b.newsId ? Number(b.newsId) : null,
    }));
  });
  app.post('/api/box/:id/vote', async (c) => {
    await limit(c);
    await voteBox(ctx, await who(c), Number(c.req.param('id')));
    return c.json(await listBox(ctx, playerId(c, false)));
  });
  app.post('/api/box/:id/report', async (c) => {
    await limit(c);
    await reportBox(ctx, await who(c), Number(c.req.param('id')));
    return c.json({ ok: true });
  });

  // ---------- 管理
  app.get('/api/admin', async (c) => {
    requireAdmin(c);
    return c.json(await getAdmin(ctx));
  });
  app.get('/api/admin/metrics', async (c) => {
    requireAdmin(c);
    return c.json(await getMetrics(ctx));
  });
  /** KAMO CUP の日ごとの人数（どこでやめているか）。?days=14 */
  app.get('/api/admin/kamo/counts', async (c) => {
    requireAdmin(c);
    return c.json(await countReport(ctx, jstDate(ctx.now()), Number(c.req.query('days') ?? 14)));
  });
  app.post('/api/admin/tick', async (c) => {
    requireAdmin(c);
    return c.json(await tick(ctx));
  });
  app.post('/api/admin/clock', async (c) => {
    requireAdmin(c);
    if (!deps.shiftClock) throw new GameError('本番では時計を動かせません', 403);
    const b = await c.req.json<{ addMs: number }>();
    deps.shiftClock(Number(b.addMs));
    return c.json({ now: new Date(ctx.now()).toISOString(), ...(await tick(ctx)) });
  });
  app.post('/api/admin/odai', async (c) => {
    requireAdmin(c);
    const b = await c.req.json<{ date: string; templateId: string; values: Record<string, string>; closeAt?: string; eventLabel?: string }>();
    return c.json({ id: await createOdai(ctx, { date: String(b.date), templateId: String(b.templateId), values: b.values ?? {}, closeAt: b.closeAt, eventLabel: b.eventLabel }) });
  });
  app.post('/api/admin/confirm/:id', async (c) => {
    requireAdmin(c);
    const b = await c.req.json<{ outcome: number; note: string }>();
    await confirmResult(ctx, Number(c.req.param('id')), Number(b.outcome), String(b.note ?? ''));
    return c.json({ ok: true });
  });
  app.post('/api/admin/void/:id', async (c) => {
    requireAdmin(c);
    const b = await c.req.json<{ note: string }>();
    await voidOdai(ctx, Number(c.req.param('id')), String(b.note ?? ''));
    return c.json({ ok: true });
  });
  app.post('/api/admin/adopt/:id', async (c) => {
    requireAdmin(c);
    const b = await c.req.json<{ date: string; closeAt: string; eventLabel: string }>();
    return c.json({ odaiId: await adoptBox(ctx, Number(c.req.param('id')), String(b.date), String(b.closeAt), String(b.eventLabel ?? '')) });
  });
  app.post('/api/admin/box/:id/:action', async (c) => {
    requireAdmin(c);
    const action = c.req.param('action');
    if (action !== 'restore' && action !== 'reject') throw new GameError('操作が正しくありません');
    await moderateBox(ctx, Number(c.req.param('id')), action);
    return c.json({ ok: true });
  });
  app.post('/api/admin/news', async (c) => {
    requireAdmin(c);
    if (!deps.fetchNews) throw new GameError('ニュースの取り込み先が設定されていません（content/news-sources.json）', 400);
    return c.json(await importNews(ctx, await deps.fetchNews()));
  });

  // ---------- KAMO CUP（カモの育成レース）
  /** あなたの鍵と、サーバーの今日の日付（日本時間）。 */
  app.get('/api/kamo/me', async (c) => {
    const pid = playerId(c, true)!;
    return c.json({ key: await kamoKey(deps.salt, pid), today: jstDate(ctx.now()), operator: deps.kamoOperator ?? '', contact: deps.kamoContact ?? '', ad: deps.kamoAd === 'placeholder' ? 'placeholder' : 'off' });
  });
  /** 引退したカモの手順を送る。サーバーが再現して、結果を決めて保存する。 */
  app.post('/api/kamo/run', async (c) => {
    await limit(c);
    const text = await c.req.text();
    if (text.length > 16_000) throw new GameError('送られた中身が大きすぎます', 413);
    let body: unknown = null;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      throw new GameError('送られた中身が読めません');
    }
    const w = await who(c);
    const row = await submitRun(ctx, w, await kamoKey(deps.salt, w.playerId), body);
    return c.json({ ...publicRun(row), rank: await rankOf(ctx, row) });
  });
  app.get('/api/kamo/run/:id', async (c) => {
    const run = await getRun(ctx, Number(c.req.param('id')));
    if (!run) throw new GameError('その記録は見つかりません', 404);
    return c.json({ ...run, rank: await rankOf(ctx, run) });
  });

  /** 留守のあいだの成績と宿敵（since より新しい分）。 */
  app.get('/api/kamo/news', async (c) => {
    const pid = playerId(c, false);
    const since = Math.max(0, Math.floor(Number(c.req.query('since') ?? 0)) || 0);
    return c.json(pid ? await getNews(ctx, pid, since) : { lastId: since, races: 0, wins: 0, podium: 0, recent: [], nemesis: null });
  });
  /** 仲間内リーグ: 自分のリーグと今日の順位・作る・入る。 */
  app.get('/api/kamo/league', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await myLeagues(ctx, pid, jstDate(ctx.now())) : []);
  });
  app.post('/api/kamo/league', async (c) => {
    await limit(c);
    return c.json(await createLeague(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/league/:code/join', async (c) => {
    await limit(c);
    return c.json(await joinLeague(ctx, playerId(c, true)!, c.req.param('code')));
  });
  app.post('/api/kamo/league/:code/nick', async (c) => {
    await limit(c);
    return c.json(await setLeagueNick(ctx, playerId(c, true)!, c.req.param('code'), await c.req.json().catch(() => null)));
  });
  /** pt の財布（決勝の的中もここで足す）・pt 専用の飾りを買う／つける・おかわりの卵の道具を使う（D103）。 */
  app.get('/api/kamo/wallet', async (c) => {
    const pid = playerId(c, false);
    if (!pid) return c.json({ pt: 0, owned: [], equip: {}, recent: [] });
    const today = jstDate(ctx.now());
    await settleFinals(ctx, pid, today, (d) => getFinal(ctx, deps.salt, pid, d));
    return c.json(await walletView(ctx, pid));
  });
  app.post('/api/kamo/shop/buy', async (c) => {
    await limit(c);
    return c.json(await buyDeco(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/shop/equip', async (c) => {
    await limit(c);
    return c.json(await equipDeco(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/share', async (c) => {
    await limit(c);
    return c.json(await shareReward(ctx, playerId(c, true)!, jstDate(ctx.now())));
  });
  app.post('/api/kamo/item/use', async (c) => {
    await limit(c);
    return c.json(await useItem(ctx, playerId(c, true)!, acceptableDates(ctx.now()), await c.req.json().catch(() => null)));
  });
  /** どこでやめているかを数える（決まった名前の出来事だけ。1人1日1回）。 */
  app.post('/api/kamo/ev', async (c) => {
    await limit(c);
    return c.json(await countEvent(ctx, playerId(c, true)!, jstDate(ctx.now()), await c.req.json().catch(() => null)));
  });
  /** 週間カップ（今週の順位）。 */
  app.get('/api/kamo/week', async (c) => c.json(await getWeek(ctx, playerId(c, false), jstDate(ctx.now()))));
  /** きのうの殿堂（トップ3）。 */
  app.get('/api/kamo/hall', async (c) => c.json(await getHall(ctx)));
  /** 自動マッチング: 1レースの相手（ほかの人のカモ）を決める。 */
  app.post('/api/kamo/match', async (c) => {
    await limit(c);
    return c.json(await createMatch(ctx, await who(c), await c.req.json().catch(() => null)));
  });
  /** 図鑑と連続日数（サーバーに残っている分）。 */
  app.get('/api/kamo/album', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await getAlbum(ctx, pid) : { days: [], raised: [], seen: [] });
  });
  /** 引き継ぎコードを出す（この端末の記録を、別の端末へ）。 */
  app.post('/api/kamo/transfer', async (c) => {
    await limit(c);
    return c.json(await issueTransfer(ctx, playerId(c, true)!));
  });
  /** 引き継ぎコードを使う（この端末を、コードを出した端末と同じ人にする）。 */
  app.post('/api/kamo/transfer/redeem', async (c) => {
    await limit(c);
    const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
    const pid = await redeemTransfer(ctx, body?.code);
    setCookie(c, COOKIE, pid, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: 60 * 60 * 24 * 400, secure: deps.publicOrigin.startsWith('https') });
    return c.json({ ok: true, key: await kamoKey(deps.salt, pid) });
  });
  /** 今日の決勝（締切の前は人数と倍率、締切のあとはレースの種と結果）。 */
  app.get('/api/kamo/final', async (c) => c.json(await getFinal(ctx, deps.salt, playerId(c, false), jstDate(ctx.now()))));
  app.post('/api/kamo/final/bet', async (c) => {
    await limit(c);
    const w = await who(c);
    await placeFinalBet(ctx, w, await c.req.json().catch(() => null));
    return c.json(await getFinal(ctx, deps.salt, w.playerId, jstDate(ctx.now())));
  });
  /** 引退カードの画像（OGP。引退したときの数字で描くので、ずっと同じ絵）。 */
  app.get('/og/k/:file', async (c) => {
    const id = Number(c.req.param('file').replace(/\.png$/, ''));
    const run = await getRun(ctx, id);
    if (!run) throw new GameError('画像が見つかりません', 404);
    const png = await encodePng(renderKamoCard(cardDataOf(run, lookName(run.look))), PALETTES[THEME]!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800, immutable' } });
  });
  /** KAMO CUP の画面に OGP を差し込んで返す（id があれば、その引退カードの OGP）。 */
  const kamoPage = async (c: Context, id: number | null) => {
    if (!deps.duckHtml) throw new GameError('見つかりません', 404);
    const run = id === null ? null : await getRun(ctx, id);
    let title = 'KAMO CUP カモカップ';
    let desc = '今日の卵は全員おなじ。隠れた得意を読んで、カモを決勝へ。1ゲーム3分、登録なし。';
    let img = `${deps.publicOrigin}/kamo-cup-title.png`;
    if (run) {
      const d = cardDataOf(run, '');
      title = d.en ? `${run.name}: ${d.head} | KAMO CUP` : `${run.name}：${run.head}｜KAMO CUP`;
      desc = d.en
        ? `Top ${d.topPercent}% (${d.title}) among ${d.trials.toLocaleString('en-US')} ducks of the same egg. Everyone gets the same egg today. Want to raise one?`
        : `同じ卵の${(d.trials).toLocaleString('en-US')}羽の中で上位${d.topPercent}%（${d.title}）。今日の卵で、あなたも育ててみる？`;
      img = `${deps.publicOrigin}/og/k/${run.id}.png`;
    }
    const meta = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:image" content="${escapeHtml(img)}">`,
      ...(run ? ['<meta property="og:image:width" content="1200">', '<meta property="og:image:height" content="630">'] : []),
      '<meta property="og:type" content="website">',
      `<meta property="og:url" content="${escapeHtml(id === null ? `${deps.publicOrigin}/` : `${deps.publicOrigin}/k/${id}`)}">`,
      `<meta name="twitter:card" content="${run ? 'summary_large_image' : 'summary'}">`,
      `<meta name="description" content="${escapeHtml(desc)}">`,
    ].join('\n    ');
    const html = (await deps.duckHtml()).replace('<!--OGP-->', () => meta).replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
    return c.html(html);
  };
  /** シェアの着地ページ（KAMO CUP の画面に、引退カードの OGP を差し込む）。 */
  app.get('/k/:id', async (c) => kamoPage(c, Number(c.req.param('id'))));
  /** KAMO CUP を公開するときは、トップページも KAMO CUP。 */
  if (deps.kamoHome) app.get('/', async (c) => kamoPage(c, null));

  // ---------- シェア画像（お題×結果の種類ごとに1枚。個人の情報は入れない）
  app.get('/og/:id/:file', async (c) => {
    const id = Number(c.req.param('id'));
    const kind = c.req.param('file').replace(/\.png$/, '') as CardKind;
    if (!CARD_KINDS.includes(kind)) throw new GameError('画像が見つかりません', 404);
    const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', id);
    if (!o || o.status === 'scheduled') throw new GameError('画像が見つかりません', 404);
    const res = await ctx.db.get<{ human_count: number; hit_count: number; option_counts: string }>('SELECT human_count, hit_count, option_counts FROM odai_result WHERE odai_id = ?', id);
    const settled = o.status === 'settled' && res;
    if (settled && !allowedKinds(res, o.outcome).has(kind)) throw new GameError('画像が見つかりません', 404);
    const card = renderCard(
      {
        odaiNo: o.id, category: o.category ?? '', title: settled ? o.result_title : o.title, kind: settled ? kind : 'invite',
        humanCount: res?.human_count ?? 0, hitCount: res?.hit_count ?? 0,
        scene: { kind: (o.scene ?? 'tv') as SceneKind, fuse: true },
        closeText: settled ? null : closeText(o.close_at), author: o.author_name, url: new URL(deps.publicOrigin).host,
      },
      SPRITES,
    );
    const png = await encodePng(card, PALETTES[THEME]!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': settled ? 'public, max-age=604800, immutable' : 'public, max-age=600' } });
  });

  // ---------- シェアの着地ページ（OGP のメタタグを入れた index.html）
  app.get('/s/:id/:kind', async (c) => {
    const id = Number(c.req.param('id'));
    const asked = (CARD_KINDS.includes(c.req.param('kind') as CardKind) ? c.req.param('kind') : 'invite') as CardKind;
    const o = await ctx.db.get<OdaiRow>('SELECT * FROM odai WHERE id = ?', id);
    const res = await ctx.db.get<{ human_count: number; hit_count: number; option_counts: string }>('SELECT human_count, hit_count, option_counts FROM odai_result WHERE odai_id = ?', id);
    const allowed = allowedKinds(o?.status === 'settled' ? res : undefined, o?.outcome ?? null);
    const kind: CardKind = allowed.has(asked) ? asked : allowed.has('atari') ? 'atari' : [...allowed][0]!;
    let title = 'まさか中継 テレビとニュースの端っこに賭ける';
    let desc = 'ヒーローインタビューの第一声、決め台詞の回数、沿道に映る秒数。どうでもいい一瞬に全員で賭けて、当てた人が少ないほど高配当。登録なし・換金なし。';
    if (o && o.status !== 'scheduled') {
      title = `${BADGE[kind]}｜まさか中継 #${o.id}`;
      const [a, b] = res && o.status === 'settled' ? cardLines({ kind, humanCount: res.human_count, hitCount: res.hit_count, closeText: null }) : [closeText(o.close_at), ''];
      desc = `${o.status === 'settled' ? o.result_title : o.title} ${a}${b}`;
    }
    const img = `${deps.publicOrigin}/og/${id}/${kind}.png`;
    const meta = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:image" content="${escapeHtml(img)}">`,
      `<meta property="og:image:width" content="1200">`,
      `<meta property="og:image:height" content="630">`,
      `<meta property="og:type" content="website">`,
      `<meta property="og:url" content="${escapeHtml(`${deps.publicOrigin}/s/${id}/${kind}`)}">`,
      `<meta name="twitter:card" content="summary_large_image">`,
      `<meta name="description" content="${escapeHtml(desc)}">`,
    ].join('\n    ');
    // 置き換えは関数で渡す（お題の文の $' などを特別な意味にしない）
    const html = (await deps.indexHtml()).replace('<!--OGP-->', () => meta).replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
    return c.html(html);
  });

  return app;
}
