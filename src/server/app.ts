/**
 * KAMO CUP の HTTP の入口（Hono）。Node（ローカル）と Cloudflare Workers（本番）で共通。
 * API（/api/kamo/*）・引退カードの絵（/og/k/番号.png）・シェアの着地ページ（/k/番号）・トップページ（/）。
 */
import { Hono, type Context } from 'hono';
import { deleteCookie, getCookie, setCookie } from 'hono/cookie';
import {
  authorizeUrl,
  codeChallenge,
  exchangeCode,
  isProvider,
  linkAccount,
  linkedProviders,
  PROVIDERS,
  randomToken,
  type OAuthKeys,
  type Provider,
} from './auth.ts';
import { secureHeaders } from 'hono/secure-headers';
import { GameError, type GameCtx, type Who } from './ctx.ts';
import { log } from './log.ts';
import { countEvent, countReport } from './kamocount.ts';
import { getSeason, postTurn, seasonStandings, takeSlot } from './kamoseason.ts';
import { cupMine, cupTick, getMain, placeMainBet, setCupPrep } from './kamocup.ts';
import { cancelLast, enterLast, getLastRace, lastMine, placeLastBet } from './kamolast.ts';
import { createWatch, setWatchDelay, startWatch, watchView } from './kamowatch.ts';
import { cancelExtra, enterExtra, extraMine } from './kamoextra.ts';
import {
  createDuel,
  createRoom,
  getDuel,
  getLive,
  joinLive,
  leaveLive,
  liveWaiting,
  myDuels,
  myStable,
  prepLive,
  runDuel,
  setDuel,
  startRoom,
} from './kamoduel.ts';
import { COURSES, RULES_LATEST, WEATHER_LABEL } from '../core/duckrace.ts';
import { buyDeco, equipDeco, settleFinals, useItem, walletView } from './kamowallet.ts';
import { inviteStats, landInvite, playedInvite, touchNet } from './kamoinvite.ts';
import { buyTicket, settleTickets, ticketView } from './kamoticket.ts';
import { pickTitle, seeTitles, titlesView } from './kamotitles.ts';
import { createHitCard, getHitCard } from './kamohitcard.ts';
import { hitRareText, renderHitCard } from '../pixel/hit-card.ts';
import { renderDuelCard } from '../pixel/duel-card.ts';
import { renderDailyCard } from '../pixel/daily-card.ts';
import { dailyPostText } from '../core/dailypost.ts';
import { dailyDateOk, dailyPostData } from './kamodaily.ts';
import { pressHtml } from './presskit.ts';
import { betaView, claimSeat } from './kamobeta.ts';
import { listFeedback, postFeedback } from './kamofeedback.ts';
import {
  acceptableDates,
  cardDataOf,
  createLeague,
  createMatch,
  getAlbum,
  getHall,
  getNews,
  joinLeague,
  myLeagues,
  setLeagueNick,
  getRun,
  issueTransfer,
  jstDate,
  kamoKey,
  publicRun,
  rankOf,
  redeemTransfer,
  submitRun,
  lineageOf,
  parentCandidates,
  setLineage,
  studCandidates,
} from './kamo.ts';
import { renderKamoCard } from '../pixel/kamo-card.ts';
import { lookName } from '../web/duck/look.ts';
import { sha256Hex } from '../core/commit.ts';
import { HTTP } from './http.ts';
import { DAY_HOURS, HOUR_MINUTES, MINUTE_MS, MINUTE_SECONDS } from './time.ts';
import { HEX_BYTE_LEN, HEX_RADIX } from './encoding.ts';
import { encodePng, type Deflate } from '../pixel/raster.ts';
import { PALETTES } from '../generated/art.ts';
import { sendTonight, subscribePush, unsubscribePush, type Vapid } from './kamopush.ts';

export interface AppDeps {
  ctx: GameCtx;
  adminToken: string;
  salt: string;
  /** 公開時の URL（OGP の絶対 URL に使う）。例 https://kamo-cup.example */
  publicOrigin: string;
  deflate: Deflate;
  /** 画面（duck.html）の中身。トップページとシェアの着地ページに OGP を差し込んで返す。 */
  duckHtml: () => Promise<string>;
  /** 運営者の名前と問い合わせ先（規約・プライバシーのページに出す。環境変数 KAMO_OPERATOR・KAMO_CONTACT）。 */
  kamoOperator?: string;
  kamoContact?: string;
  /** ベータの席の数（環境変数 KAMO_BETA_SEATS。0 か未設定なら席はなく、だれでも遊べる。D184）。 */
  betaSeats?: number;
  /** 公式の SNS の URL（満席のときの「次の募集はこちら」。環境変数 KAMO_SNS_URL）。 */
  snsUrl?: string;
  /** おかわりの卵の前の広告（off / placeholder。環境変数 KAMO_AD）。 */
  kamoAd?: string;
  /** 接続元の IP。 */
  getIp: (c: Context) => string;
  /** 開発用: 時計を進める（本番では undefined）。 */
  shiftClock?: (ms: number) => void;
  /** 同じ回線のまとまりから1分に書き込める回数（既定 30）。 */
  rateLimitPerMin?: number;
  /** Google・LINE でログインのキー（環境変数から。ないものはボタンを出さない。D120）。 */
  oauth?: Partial<Record<Provider, OAuthKeys>>;
  /** テスト用: 外への通信（ログインのトークン窓口）を差しかえる。 */
  fetchFn?: typeof fetch;
  /** 毎晩の通知の鍵（環境変数 VAPID_*。ないあいだは通知のボタンを出さない。D148）。 */
  vapid?: Vapid;
}

const COOKIE = 'kc_pid';
const THEME = 'jikkyo';
/** プレイヤーの cookie を残す日数 */
const COOKIE_DAYS = 400;
/** プレイヤーの cookie の寿命（秒） */
const COOKIE_MAX_AGE_SEC = MINUTE_SECONDS * HOUR_MINUTES * DAY_HOURS * COOKIE_DAYS;
/** プレイヤーの番号のバイト数（16進で 32 字） */
const PLAYER_ID_BYTES = 16;
/** IPv4 の範囲として残す頭のオクテットの数（/24） */
const IPV4_PREFIX_OCTETS = 3;
/** IPv6 のアドレスのグループの数 */
const IPV6_GROUPS = 8;
/** IPv6 の範囲として残す頭のグループの数（/64） */
const IPV6_PREFIX_GROUPS = 4;
/** 端末の番号として受け取る長さの上限（字） */
const DEVICE_ID_MAX = 64;
/** 画面の種類の文字として受け取る長さの上限（字） */
const CLIENT_MAX = 120;
/** 回線の鍵（ハッシュの頭）の長さ（16進の字数） */
const NETWORK_KEY_LEN = 32;
/** 書き込みの回数を数える時間の幅（ミリ秒） */
const RATE_WINDOW_MS = MINUTE_MS;
/** 同じ回線のまとまりから1分に書き込める回数の既定 */
const RATE_LIMIT_PER_MIN_DEFAULT = 30;
/** 回数を数える回線の数の上限（こえたら数え直す） */
const RATE_KEYS_MAX = 5000;
/** 管理の数字の集計で見る日数の既定 */
const COUNT_REPORT_DAYS_DEFAULT = 14;
/** 管理のひとこと一覧で見る日数の既定 */
const FEEDBACK_LIST_DAYS_DEFAULT = 7;
/** 手順として受け取る中身の長さの上限（字） */
const RUN_BODY_MAX = 16_000;
/** ログインの state のバイト数 */
const OAUTH_STATE_BYTES = 16;
/** ログインの PKCE の code_verifier のバイト数 */
const OAUTH_VERIFIER_BYTES = 32;

/** IP の範囲（IPv4 は /24、IPv6 は /64）。 */
export function ipPrefix(ip: string): string {
  const v4 = /(?:^|:)(\d{1,3}(?:\.\d{1,3}){3})$/.exec(ip);
  if (v4) return v4[1]!.split('.').slice(0, IPV4_PREFIX_OCTETS).join('.');
  if (!ip.includes(':')) return ip;
  const [head = '', tail = ''] = ip.split('::');
  const h = head ? head.split(':') : [];
  const tl = ip.includes('::') ? (tail ? tail.split(':') : []) : [];
  const groups = ip.includes('::') ? [...h, ...Array<string>(Math.max(0, IPV6_GROUPS - h.length - tl.length)).fill('0'), ...tl] : h;
  return groups
    .slice(0, IPV6_PREFIX_GROUPS)
    .map((g) => parseInt(g || '0', HEX_RADIX).toString(HEX_RADIX))
    .join(':');
}

/** HTML に埋めこめるよう、&・<・>・" を文字参照に置きかえる。 */
function escapeHtml(s: string): string {
  return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** API と共有ページの道筋をすべて登録した Hono のアプリを作る（Node と Workers の両方から、違う部品を渡して使う）。 */
export function createApp(deps: AppDeps) {
  const { ctx } = deps;
  const app = new Hono();
  const hits = new Map<string, { n: number; at: number }>();

  const playerId = (c: Context, issue: boolean): string | null => {
    let id = getCookie(c, COOKIE) ?? null;
    if (id && !/^[0-9a-f]{32}$/.test(id)) id = null;
    if (!id && issue) {
      const b = new Uint8Array(PLAYER_ID_BYTES);
      crypto.getRandomValues(b);
      id = [...b].map((x) => x.toString(HEX_RADIX).padStart(HEX_BYTE_LEN, '0')).join('');
      setCookie(c, COOKIE, id, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: COOKIE_MAX_AGE_SEC, secure: deps.publicOrigin.startsWith('https') });
    }
    return id;
  };

  const who = async (c: Context): Promise<Who> => {
    const pid = playerId(c, true)!;
    const device = (c.req.header('x-device') ?? '').slice(0, DEVICE_ID_MAX).replace(/[^0-9a-zA-Z-]/g, '') || `nodev-${pid}`;
    const client = (c.req.header('x-client') ?? '').slice(0, CLIENT_MAX);
    const fp = [ipPrefix(deps.getIp(c)), c.req.header('user-agent') ?? '', c.req.header('accept-language') ?? '', client, deps.salt].join('|');
    return { playerId: pid, deviceId: device, networkKey: (await sha256Hex(fp)).slice(0, NETWORK_KEY_LEN) };
  };

  /** 回線（IP の頭の部分だけ。シェアした人と来た人が同じ回線かを見る。D152）。 */
  const netOf = async (c: Context): Promise<string> => (await sha256Hex(`net|${ipPrefix(deps.getIp(c))}|${deps.salt}`)).slice(0, NETWORK_KEY_LEN);
  /** 1戦走り終えたあと: 回線を覚え、リンクから来た人のはじめての1戦なら両方に pt（D152）。 */
  const afterRace = async (c: Context, pid: string) => {
    const net = await netOf(c);
    const r = await playedInvite(ctx, pid, net);
    await touchNet(ctx, pid, net);
    return r;
  };

  const limit = (c: Context): void => {
    const key = ipPrefix(deps.getIp(c));
    const now = Date.now();
    const h = hits.get(key);
    if (!h || now - h.at > RATE_WINDOW_MS) hits.set(key, { n: 1, at: now });
    else if (++h.n > (deps.rateLimitPerMin ?? RATE_LIMIT_PER_MIN_DEFAULT)) throw new GameError('少し時間をおいてから、もう一度どうぞ', HTTP.tooMany);
    if (hits.size > RATE_KEYS_MAX) hits.clear();
  };

  const requireAdmin = (c: Context) => {
    const auth = c.req.header('authorization') ?? '';
    if (!deps.adminToken || auth !== `Bearer ${deps.adminToken}`) throw new GameError('管理用のトークンが違います', HTTP.unauthorized);
  };

  // 安全のためのヘッダー（OGP の画像は SNS から読まれるので、取得元の制限はかけない）
  app.use('*', secureHeaders({ crossOriginResourcePolicy: false, crossOriginEmbedderPolicy: false }));

  app.onError((err, c) => {
    if (err instanceof GameError) return c.json({ error: err.message }, err.status as typeof HTTP.badRequest);
    log.error('思わぬ失敗', err);
    return c.json({ error: 'うまくいきませんでした。時間をおいてもう一度どうぞ' }, HTTP.serverError);
  });

  // ---------- 管理
  /** 日ごとの人数（どこでやめているか）。?days=14 */
  app.get('/api/admin/kamo/counts', async (c) => {
    requireAdmin(c);
    return c.json(await countReport(ctx, jstDate(ctx.now()), Number(c.req.query('days') ?? COUNT_REPORT_DAYS_DEFAULT)));
  });
  /** 遊んだ人のひとこと（D185）。?days=7 */
  app.get('/api/admin/kamo/feedback', async (c) => {
    requireAdmin(c);
    return c.json(await listFeedback(ctx, jstDate(ctx.now()), Number(c.req.query('days') ?? FEEDBACK_LIST_DAYS_DEFAULT)));
  });
  /** 毎日の投稿の下書き（P2・D180）。文と予告カードの絵の URL。?date=YYYY-MM-DD（既定は今日。今日の前後1日まで）。自動では投稿しない。 */
  app.get('/api/admin/kamo/daily-post', async (c) => {
    requireAdmin(c);
    const today = jstDate(ctx.now());
    const date = c.req.query('date') ?? today;
    if (!dailyDateOk(date, today)) throw new GameError('日付は今日の前後1日まで（YYYY-MM-DD）', HTTP.badRequest);
    const d = await dailyPostData(ctx, deps.salt, date, `${deps.publicOrigin}/`);
    return c.json({ date, text: dailyPostText(d), image: `${deps.publicOrigin}/og/d/${date}.png`, data: d });
  });
  /** 開発用: 時計を進める（ALLOW_CLOCK=1 のときだけ）。 */
  app.post('/api/admin/clock', async (c) => {
    requireAdmin(c);
    if (!deps.shiftClock) throw new GameError('本番では時計を動かせません', HTTP.forbidden);
    const b = await c.req.json<{ addMs: number }>();
    deps.shiftClock(Number(b.addMs));
    return c.json({ now: new Date(ctx.now()).toISOString() });
  });

  // ---------- 遊ぶ
  /** あなたの鍵と、サーバーの今日の日付（日本時間）。 */
  app.get('/api/kamo/me', async (c) => {
    const pid = playerId(c, true)!;
    // 毎晩21時の KAMO CUP: 今日の出走表を決め、前の日と今日の組を、まだなら走らせる（D125）
    await cupTick(ctx, deps.salt);
    return c.json({
      key: await kamoKey(deps.salt, pid),
      today: jstDate(ctx.now()),
      operator: deps.kamoOperator ?? '',
      contact: deps.kamoContact ?? '',
      ad: deps.kamoAd === 'placeholder' ? 'placeholder' : 'off',
      rules: RULES_LATEST,
      login: { providers: PROVIDERS.filter((p) => deps.oauth?.[p]), linked: await linkedProviders(ctx, pid) },
      beta: deps.betaSeats ? await betaView(ctx, deps.betaSeats, pid) : null,
      sns: deps.snsUrl ?? '',
    });
  });
  /** ベータの席をとる（名前を決めたとき。D184）。 */
  app.post('/api/kamo/beta/claim', async (c) => {
    limit(c);
    if (!deps.betaSeats) return c.json(null);
    return c.json(await claimSeat(ctx, deps.betaSeats, playerId(c, true)!, await netOf(c)));
  });
  /** ひとことを送る（D185）。 */
  app.post('/api/kamo/feedback', async (c) => {
    limit(c);
    return c.json(await postFeedback(ctx, playerId(c, true)!, jstDate(ctx.now()), await c.req.json().catch(() => null)));
  });
  /** 引退したカモの手順を送る。サーバーが再現して、結果を決めて保存する。 */
  app.post('/api/kamo/run', async (c) => {
    limit(c);
    const text = await c.req.text();
    if (text.length > RUN_BODY_MAX) throw new GameError('送られた中身が大きすぎます', HTTP.payloadTooLarge);
    let body: unknown = null;
    try {
      body = JSON.parse(text) as unknown;
    } catch {
      throw new GameError('送られた中身が読めません');
    }
    const w = await who(c);
    // 日曜の夜のレースが、まだシーズンに足されていなければ先に足す（引退の記録から抜けないように。D135）
    await cupTick(ctx, deps.salt);
    const row = await submitRun(ctx, w, await kamoKey(deps.salt, w.playerId), body);
    await touchNet(ctx, w.playerId, await netOf(c));
    return c.json({ ...publicRun(row), rank: await rankOf(ctx, row) });
  });
  app.get('/api/kamo/run/:id', async (c) => {
    const run = await getRun(ctx, Number(c.req.param('id')));
    if (!run) throw new GameError('その記録は見つかりません', HTTP.notFound);
    return c.json({ ...run, rank: await rankOf(ctx, run) });
  });

  /** 留守のあいだの成績と宿敵（since より新しい分）と、シェアから来た人（D152）。 */
  app.get('/api/kamo/news', async (c) => {
    const pid = playerId(c, false);
    const since = Math.max(0, Math.floor(Number(c.req.query('since') ?? 0)) || 0);
    if (!pid) return c.json({ lastId: since, races: 0, wins: 0, podium: 0, recent: [], nemesis: null, invite: { total: 0, paid: 0, welcomedBy: null } });
    return c.json({ ...(await getNews(ctx, pid, since)), invite: await inviteStats(ctx, pid) });
  });
  /** 仲間内リーグ: 自分のリーグと今日の順位・作る・入る・呼び名。 */
  app.get('/api/kamo/league', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await myLeagues(ctx, pid, jstDate(ctx.now())) : []);
  });
  app.post('/api/kamo/league', async (c) => {
    limit(c);
    return c.json(await createLeague(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/league/:code/join', async (c) => {
    limit(c);
    return c.json(await joinLeague(ctx, playerId(c, true)!, c.req.param('code')));
  });
  app.post('/api/kamo/league/:code/nick', async (c) => {
    limit(c);
    return c.json(await setLeagueNick(ctx, playerId(c, true)!, c.req.param('code'), await c.req.json().catch(() => null)));
  });
  /** 的中カード（D167）: 作る（当てた人だけ）・読む（だれでも）。 */
  app.post('/api/kamo/hitcard', async (c) => {
    limit(c);
    return c.json(await createHitCard(ctx, deps.salt, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.get('/api/kamo/hitcard/:code', async (c) => {
    const h = await getHitCard(ctx, deps.salt, c.req.param('code'));
    if (!h) throw new GameError('カードが見つかりません', HTTP.notFound);
    return c.json({ code: h.code, card: h.card });
  });
  /** 称号（D165）: 自分の称号・選ぶ・新しく取った称号を知らせた。 */
  app.get('/api/kamo/titles', async (c) => c.json(await titlesView(ctx, playerId(c, true)!)));
  app.post('/api/kamo/titles/pick', async (c) => {
    limit(c);
    return c.json(await pickTitle(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/titles/seen', async (c) => c.json(await seeTitles(ctx, playerId(c, true)!)));
  /** 今夜の予想レースの、pt で買う予想（2連単・ワイド。D162）: ようす・買う。 */
  app.get('/api/kamo/ticket', async (c) => c.json(await ticketView(ctx, deps.salt, playerId(c, false), c.req.query('race'))));
  app.post('/api/kamo/ticket', async (c) => {
    limit(c);
    return c.json(await buyTicket(ctx, deps.salt, await who(c), await c.req.json().catch(() => null)));
  });
  /** pt の財布（決勝の的中もここで足す）・pt 専用の飾りを買う／つける・おかわりの卵の道具を使う（D103）。 */
  app.get('/api/kamo/wallet', async (c) => {
    const pid = playerId(c, false);
    if (!pid) return c.json({ pt: 0, owned: [], equip: {}, recent: [] });
    const today = jstDate(ctx.now());
    await settleFinals(ctx, pid, today, (d) => getMain(ctx, deps.salt, pid, d));
    await settleFinals(ctx, pid, today, (d) => getLastRace(ctx, deps.salt, pid, d), 'last');
    await settleTickets(ctx, deps.salt, pid, today);
    return c.json(await walletView(ctx, pid));
  });
  app.post('/api/kamo/shop/buy', async (c) => {
    limit(c);
    return c.json(await buyDeco(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/shop/equip', async (c) => {
    limit(c);
    return c.json(await equipDeco(ctx, playerId(c, true)!, await c.req.json().catch(() => null)));
  });
  /** シェアのリンク（引退カード・挑戦状）から来た（画面が開いたときに1回。D152）。 */
  app.post('/api/kamo/invite/land', async (c) => {
    limit(c);
    const body = (await c.req.json().catch(() => null)) as { from?: unknown } | null;
    return c.json(await landInvite(ctx, playerId(c, true)!, body?.from));
  });
  app.post('/api/kamo/item/use', async (c) => {
    limit(c);
    return c.json(await useItem(ctx, playerId(c, true)!, acceptableDates(ctx.now()), await c.req.json().catch(() => null)));
  });
  /** どこでやめているかを数える（決まった名前の出来事だけ。1人1日1回）。 */
  app.post('/api/kamo/ev', async (c) => {
    limit(c);
    return c.json(await countEvent(ctx, playerId(c, true)!, jstDate(ctx.now()), await c.req.json().catch(() => null)));
  });
  /** 今日の卵（D106・D147）: ようす・1戦を始める・1戦を残す・今日の順位。 */
  app.get('/api/kamo/season', async (c) => {
    const pid = playerId(c, true)!;
    await cupTick(ctx, deps.salt);
    return c.json(await getSeason(ctx, pid));
  });
  /** 今夜の自分の KAMO CUP（出るか・組・締切・出走表・結果）と、調教・エサ・作戦を決める（D125）。 */
  app.get('/api/kamo/cup', async (c) => {
    const pid = playerId(c, true)!;
    await cupTick(ctx, deps.salt);
    return c.json(await cupMine(ctx, deps.salt, pid));
  });
  app.post('/api/kamo/cup/prep', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    await setCupPrep(ctx, pid, await c.req.json().catch(() => null));
    return c.json(await cupMine(ctx, deps.salt, pid));
  });
  /** 毎晩21時15分のファイナルレース（D130）: 今夜の自分の欄・申し込む（調教とエサ）・やめる。 */
  app.get('/api/kamo/last', async (c) => {
    const pid = playerId(c, true)!;
    await cupTick(ctx, deps.salt);
    return c.json(await lastMine(ctx, deps.salt, pid));
  });
  app.post('/api/kamo/last/entry', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    await enterLast(ctx, deps.salt, pid, await c.req.json().catch(() => null));
    return c.json(await lastMine(ctx, deps.salt, pid));
  });
  /** ファイナルレースの予想（D131）: 1組の出走表・人数・倍率・結果と、予想する（20時30分から21時15分まで）。 */
  app.get('/api/kamo/last/race', async (c) => {
    await cupTick(ctx, deps.salt);
    return c.json(await getLastRace(ctx, deps.salt, playerId(c, false), jstDate(ctx.now())));
  });
  app.post('/api/kamo/last/bet', async (c) => {
    limit(c);
    const w = await who(c);
    await placeLastBet(ctx, w, await c.req.json().catch(() => null));
    return c.json(await getLastRace(ctx, deps.salt, w.playerId, jstDate(ctx.now())));
  });
  /** おかわりの組（D145）: 今夜の自分の欄・申し込む（手順と調教・エサ・作戦）・やめる。 */
  app.get('/api/kamo/extra', async (c) => {
    const pid = playerId(c, true)!;
    await cupTick(ctx, deps.salt);
    return c.json(await extraMine(ctx, pid));
  });
  app.post('/api/kamo/extra/entry', async (c) => {
    limit(c);
    const w = await who(c);
    await enterExtra(ctx, deps.salt, w, await c.req.json().catch(() => null));
    return c.json(await extraMine(ctx, w.playerId));
  });
  app.post('/api/kamo/extra/cancel', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    await cancelExtra(ctx, pid);
    return c.json(await extraMine(ctx, pid));
  });
  /** 毎晩20時20分ごろの通知（D148）: 鍵（ないなら null）・送り先を残す・やめる。 */
  app.get('/api/kamo/push', (c) => c.json({ key: deps.vapid?.publicKey ?? null }));
  app.post('/api/kamo/push/subscribe', async (c) => {
    limit(c);
    if (!deps.vapid) throw new GameError('通知はまだ使えません', HTTP.notFound);
    await subscribePush(ctx, playerId(c, true)!, await c.req.json().catch(() => null));
    return c.json({ ok: true });
  });
  app.post('/api/kamo/push/unsubscribe', async (c) => {
    limit(c);
    await unsubscribePush(ctx, playerId(c, true)!, await c.req.json().catch(() => null));
    return c.json({ ok: true });
  });
  /** 管理用: 今夜の通知を今すぐ送る（送る時間でなくても。まだ送っていない人だけ）。 */
  app.post('/api/admin/kamo/push/send', async (c) => {
    requireAdmin(c);
    return c.json(await sendTonight(ctx, deps.vapid, deps.fetchFn ?? fetch, { force: true }));
  });
  /** 一緒に見る部屋（D143）: 作る・様子・遅らせる秒数・スタート。部屋の中ではスタートまで結果を見せない。 */
  app.post('/api/kamo/watch', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    return c.json(await createWatch(ctx, deps.salt, pid, await c.req.json().catch(() => null)));
  });
  app.get('/api/kamo/watch/:code', async (c) => {
    await cupTick(ctx, deps.salt);
    return c.json(await watchView(ctx, deps.salt, c.req.param('code').toUpperCase(), playerId(c, false)));
  });
  app.post('/api/kamo/watch/:code/delay', async (c) => {
    limit(c);
    return c.json(await setWatchDelay(ctx, deps.salt, playerId(c, true)!, c.req.param('code').toUpperCase(), await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/watch/:code/start', async (c) => {
    limit(c);
    return c.json(await startWatch(ctx, deps.salt, playerId(c, true)!, c.req.param('code').toUpperCase()));
  });
  app.post('/api/kamo/last/cancel', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    await cancelLast(ctx, pid);
    return c.json(await lastMine(ctx, deps.salt, pid));
  });
  /** 血統（D128）: 親にできるカモ（自分が育てた今週の卵）と、今週の卵の親を決める（1戦目を走るまで）。 */
  app.get('/api/kamo/parents', async (c) => {
    const pid = playerId(c, true)!;
    const week = jstDate(ctx.now());
    return c.json({
      candidates: await parentCandidates(ctx, pid, week),
      studs: await studCandidates(ctx, pid, week),
      lineage: (await lineageOf(ctx, pid, week)) ?? null,
      chosen: !!(await ctx.db.get('SELECT 1 FROM kamo_lineage WHERE player_id = ? AND week = ?', pid, week)),
    });
  });
  app.post('/api/kamo/season/parents', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    const lineage = await setLineage(ctx, pid, jstDate(ctx.now()), await c.req.json().catch(() => null));
    return c.json({ lineage: lineage ?? null });
  });
  app.post('/api/kamo/season/slot', async (c) => {
    limit(c);
    return c.json(await takeSlot(ctx, playerId(c, true)!));
  });
  app.post('/api/kamo/season/turn', async (c) => {
    limit(c);
    const w = await who(c);
    // ベータの席（D184）: 席がなければ、とれるならとり、満席なら走らせない
    if (deps.betaSeats) await claimSeat(ctx, deps.betaSeats, w.playerId, await netOf(c));
    const view = await postTurn(ctx, w, await kamoKey(deps.salt, w.playerId), await c.req.json().catch(() => null));
    const invite = await afterRace(c, w.playerId);
    return c.json(invite ? { ...view, invite } : view);
  });
  app.get('/api/kamo/week', async (c) => c.json(await seasonStandings(ctx, playerId(c, false), jstDate(ctx.now()))));
  /** 人と人の対戦（D107）: 挑戦状（作る・手順を決める・読む・挑む・自分の挑戦状の結果）。 */
  app.post('/api/kamo/duel', async (c) => {
    limit(c);
    const w = await who(c);
    const res = await createDuel(ctx, w, await kamoKey(deps.salt, w.playerId), await c.req.json().catch(() => null));
    await touchNet(ctx, w.playerId, await netOf(c));
    return c.json(res);
  });
  app.get('/api/kamo/duels', async (c) => c.json(await myDuels(ctx, playerId(c, true)!)));
  /** カモ小屋（対戦に出せる、引退したカモ。D154）。 */
  app.get('/api/kamo/stable', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await myStable(ctx, pid) : []);
  });
  app.get('/api/kamo/duel/:code', async (c) => c.json(await getDuel(ctx, playerId(c, false), c.req.param('code'))));
  app.post('/api/kamo/duel/:code/set', async (c) => {
    limit(c);
    const w = await who(c);
    return c.json(await setDuel(ctx, w, await kamoKey(deps.salt, w.playerId), c.req.param('code'), await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/duel/:code/run', async (c) => {
    limit(c);
    const w = await who(c);
    const res = await runDuel(ctx, w, await kamoKey(deps.salt, w.playerId), c.req.param('code'), await c.req.json().catch(() => null));
    const invite = await afterRace(c, w.playerId);
    return c.json(invite ? { ...res, invite } : res);
  });
  /** いっせいレース（D107）: 入る・読む（1〜2秒ごと。回数の制限はかけない）・手順を決める・抜ける・待っている人数。 */
  app.post('/api/kamo/live/join', async (c) => {
    limit(c);
    const w = await who(c);
    return c.json(await joinLive(ctx, w, await kamoKey(deps.salt, w.playerId), await c.req.json().catch(() => null)));
  });
  app.get('/api/kamo/live/waiting', async (c) => c.json(await liveWaiting(ctx)));
  /** 招待レース（D111）: 作る（code を渡すと同じ部屋の次のレース）・主がスタートする。入るのは /api/kamo/live/join に code を渡す。 */
  app.post('/api/kamo/live/room', async (c) => {
    limit(c);
    const w = await who(c);
    return c.json(await createRoom(ctx, w, await kamoKey(deps.salt, w.playerId), await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/live/:id/start', async (c) => c.json(await startRoom(ctx, await who(c), c.req.param('id'), await c.req.json().catch(() => null))));
  app.get('/api/kamo/live/:id', async (c) => c.json(await getLive(ctx, playerId(c, true)!, c.req.param('id'))));
  app.post('/api/kamo/live/:id/prep', async (c) => {
    limit(c);
    const w = await who(c);
    return c.json(await prepLive(ctx, w, await kamoKey(deps.salt, w.playerId), c.req.param('id'), await c.req.json().catch(() => null)));
  });
  app.post('/api/kamo/live/:id/leave', async (c) => c.json(await leaveLive(ctx, await who(c), c.req.param('id'))));
  /** 先週の殿堂（シーズンのトップ3）。 */
  app.get('/api/kamo/hall', async (c) => c.json(await getHall(ctx)));
  /** 自動マッチング: 1レースの相手（ほかの人のカモ）を決める。 */
  app.post('/api/kamo/match', async (c) => {
    limit(c);
    return c.json(await createMatch(ctx, await who(c), await c.req.json().catch(() => null)));
  });
  /** 図鑑と連続日数（サーバーに残っている分）。 */
  app.get('/api/kamo/album', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await getAlbum(ctx, pid) : { days: [], raised: [], seen: [] });
  });
  /** 引き継ぎコードを出す（この端末の記録を、別の端末へ）。 */
  app.post('/api/kamo/transfer', async (c) => {
    limit(c);
    return c.json(await issueTransfer(ctx, playerId(c, true)!));
  });
  /** 引き継ぎコードを使う（この端末を、コードを出した端末と同じ人にする）。 */
  app.post('/api/kamo/transfer/redeem', async (c) => {
    limit(c);
    const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
    const pid = await redeemTransfer(ctx, body?.code);
    setCookie(c, COOKIE, pid, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: COOKIE_MAX_AGE_SEC, secure: deps.publicOrigin.startsWith('https') });
    return c.json({ ok: true, key: await kamoKey(deps.salt, pid) });
  });
  /** 今夜の予想レース（締切の前は人数と倍率、締切のあとはレースの種と結果）。 */
  /** 今夜のメインレース（KAMO CUP の本戦・人が足りない夜の G1・みんなのカモ）の予想（D125）。 */
  app.get('/api/kamo/final', async (c) => {
    await cupTick(ctx, deps.salt);
    return c.json(await getMain(ctx, deps.salt, playerId(c, false), jstDate(ctx.now())));
  });
  app.post('/api/kamo/final/bet', async (c) => {
    limit(c);
    const w = await who(c);
    await placeMainBet(ctx, w, await c.req.json().catch(() => null));
    return c.json(await getMain(ctx, deps.salt, w.playerId, jstDate(ctx.now())));
  });
  app.all('/api/*', (c) => c.json({ error: '見つかりません' }, HTTP.notFound));

  // ---------- 絵とページ
  /** 引退カードの画像（OGP。引退したときの数字で描くので、ずっと同じ絵）。 */
  app.get('/og/k/:file', async (c) => {
    const id = Number(c.req.param('file').replace(/\.png$/, ''));
    const run = await getRun(ctx, id);
    if (!run) throw new GameError('画像が見つかりません', HTTP.notFound);
    const png = await encodePng(renderKamoCard(cardDataOf(run, lookName(run.look))), PALETTES[THEME]!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=604800, immutable' } });
  });
  /** 画面に OGP を差し込んで返す（id があれば、その引退カードの OGP）。 */
  const kamoPage = async (c: Context, id: number | null) => {
    const run = id === null ? null : await getRun(ctx, id);
    let title = 'KAMO CUP カモカップ';
    // 主な利用者は、競馬・ボートレース好きでお金は賭けたくない人（D132）
    let desc =
      'お金を賭けない、ドット絵のカモレース。毎日の卵を、その日のうちに未勝利から G1 へ。毎晩21時は人どうしの KAMO CUP、21時15分は未勝利のファイナルレース。登録なし。';
    // 引退カードがないときは、サイトのカード（D173。1200×630）
    let img = `${deps.publicOrigin}/kamo-cup-og.png`;
    if (run) {
      const d = cardDataOf(run, '');
      title = d.en ? `${run.name}: ${d.head} | KAMO CUP` : `${run.name}：${run.head}｜KAMO CUP`;
      desc = d.en
        ? `Top ${d.topPercent}% (${d.title}) of ${d.trials.toLocaleString('en-US')} ducks. Duck racing in pixel art, no money involved. Want to raise one?`
        : `${d.trials.toLocaleString('en-US')}羽の中で上位${d.topPercent}%（${d.title}）。お金を賭けない、ドット絵のカモレース。あなたも育ててみる？`;
      img = `${deps.publicOrigin}/og/k/${run.id}.png`;
    }
    const meta = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:image" content="${escapeHtml(img)}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:type" content="website">',
      `<meta property="og:url" content="${escapeHtml(id === null ? `${deps.publicOrigin}/` : `${deps.publicOrigin}/k/${id}`)}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="description" content="${escapeHtml(desc)}">`,
    ].join('\n    ');
    const html = (await deps.duckHtml()).replace('<!--OGP-->', () => meta).replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
    return c.html(html);
  };
  /** シェアの着地ページ（画面に、引退カードの OGP を差し込む）。 */
  app.get('/k/:id', async (c) => kamoPage(c, Number(c.req.param('id'))));
  /** 的中カードの絵（D167。夜のレースの結果は変わらないので、長くしまってよい）。 */
  app.get('/og/h/:file', async (c) => {
    const h = await getHitCard(ctx, deps.salt, c.req.param('file'));
    if (!h) throw new GameError('画像が見つかりません', HTTP.notFound);
    const png = await encodePng(renderHitCard(h.card), PALETTES[THEME]!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
  });
  /** 的中カードの着地ページ（D167。OGP に「〇人中△人だけ」）。 */
  app.get('/h/:code', async (c) => {
    const h = await getHitCard(ctx, deps.salt, c.req.param('code'));
    const d = h?.card;
    const title = d ? (d.en ? `HIT! ${d.raceName} | KAMO CUP` : `的中！ ${d.raceName}｜KAMO CUP`) : 'KAMO CUP カモカップ';
    const desc = d
      ? d.en
        ? `${hitRareText(d).main}: ${d.name} (${d.odds.toFixed(1)}x). Duck racing in pixel art, no money involved.`
        : `${hitRareText(d).main}。${d.name}（倍率 ${d.odds.toFixed(1)}倍）。お金を賭けない、ドット絵のカモレース。今夜の予想は無料。`
      : 'お金を賭けない、ドット絵のカモレース。登録なし。';
    const img = h ? `${deps.publicOrigin}/og/h/${h.code}.png` : `${deps.publicOrigin}/kamo-cup-og.png`;
    const meta = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:image" content="${escapeHtml(img)}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:type" content="website">',
      `<meta property="og:url" content="${escapeHtml(`${deps.publicOrigin}/h/${h?.code ?? ''}`)}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="description" content="${escapeHtml(desc)}">`,
    ].join('\n    ');
    const html = (await deps.duckHtml()).replace('<!--OGP-->', () => meta).replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
    return c.html(html);
  });
  // ---------- Google・LINE でログイン（D120）
  const OAUTH_COOKIE = 'kc_oauth';
  const secure = deps.publicOrigin.startsWith('https');
  const keysOf = (p: string): { p: Provider; keys: OAuthKeys } | null => (isProvider(p) && deps.oauth?.[p] ? { p, keys: deps.oauth[p] } : null);
  /** 提供元のログインの画面へ（state と PKCE の鍵は、10分だけの cookie に残す）。 */
  app.get('/auth/:provider/start', async (c) => {
    const k = keysOf(c.req.param('provider'));
    if (!k) throw new GameError('見つかりません', HTTP.notFound);
    playerId(c, true);
    const state = randomToken(OAUTH_STATE_BYTES);
    const verifier = randomToken(OAUTH_VERIFIER_BYTES);
    setCookie(c, OAUTH_COOKIE, `${k.p}.${state}.${verifier}`, { httpOnly: true, sameSite: 'Lax', path: '/auth', maxAge: 600, secure });
    return c.redirect(authorizeUrl(k.p, k.keys, `${deps.publicOrigin}/auth/${k.p}/callback`, state, await codeChallenge(verifier)));
  });
  /** 提供元から戻ってきたところ: いまのプレイヤーにつなぐ（すでにつながっていれば、そのプレイヤーに切りかえる）。 */
  app.get('/auth/:provider/callback', async (c) => {
    const k = keysOf(c.req.param('provider'));
    if (!k) throw new GameError('見つかりません', HTTP.notFound);
    const saved = (getCookie(c, OAUTH_COOKIE) ?? '').split('.');
    deleteCookie(c, OAUTH_COOKIE, { path: '/auth' });
    const code = c.req.query('code');
    if (saved[0] !== k.p || !saved[1] || saved[1] !== c.req.query('state') || !saved[2] || !code) return c.redirect('/duck.html?account=error');
    try {
      const sub = await exchangeCode(k.p, k.keys, code, saved[2], `${deps.publicOrigin}/auth/${k.p}/callback`, ctx.now(), deps.fetchFn);
      const r = await linkAccount(ctx, k.p, sub, playerId(c, true)!);
      if (r.switched) setCookie(c, COOKIE, r.playerId, { httpOnly: true, sameSite: 'Lax', path: '/', maxAge: COOKIE_MAX_AGE_SEC, secure });
      return c.redirect(`/duck.html?account=${r.switched ? 'switched' : 'linked'}&via=${k.p}`);
    } catch (e) {
      log.warn('ログインに失敗', { provider: k.p, error: (e as Error).message });
      return c.redirect('/duck.html?account=error');
    }
  });
  /** 毎日の予告カードの絵（P2・D180）。前の日の数字は夜のうちに決まるので、1時間しまってよい。 */
  app.get('/og/d/:file', async (c) => {
    const date = c.req.param('file').replace(/.png$/, '');
    if (!dailyDateOk(date, jstDate(ctx.now()))) throw new GameError('画像が見つかりません', HTTP.notFound);
    const d = await dailyPostData(ctx, deps.salt, date, '');
    const png = await encodePng(renderDailyCard(d), PALETTES[THEME]!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=3600' } });
  });
  /** 挑戦状カードの絵（D172。カモ・クラス・コース・天気は作ったときに決まり変わらないので、長くしまってよい）。 */
  app.get('/og/c/:file', async (c) => {
    const d = await getDuel(ctx, null, c.req.param('file').replace(/.png$/, '')).catch(() => null);
    if (!d) throw new GameError('画像が見つかりません', HTTP.notFound);
    const course = COURSES.find((x) => x.id === d.course) ?? COURSES[0]!;
    const png = await encodePng(
      renderDuelCard({
        owner: d.owner,
        name: d.duck.name,
        look: d.duck.look,
        stage: d.duck.stage,
        stable: d.duck.stable,
        courseName: course.name,
        weather: d.weather,
        weatherLabel: WEATHER_LABEL[d.weather],
      }),
      PALETTES[THEME]!.colors,
      deps.deflate,
    );
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': 'public, max-age=86400' } });
  });
  /** 挑戦状の着地ページ（D107。OGP の文に、だれのどのカモからの挑戦状かを出す。絵は挑戦状カード D172）。 */
  app.get('/c/:code', async (c) => {
    const d = await getDuel(ctx, null, c.req.param('code')).catch(() => null);
    const title = d ? `カモ「${d.duck.name}」からの挑戦状｜KAMO CUP` : 'KAMO CUP カモカップ';
    const desc = d
      ? `カモ「${d.duck.name}」（${d.duck.stage}）に勝てる？ お金を賭けない、ドット絵のカモレース。登録なし、1分で勝負。`
      : 'お金を賭けない、ドット絵のカモレース。登録なし。';
    const meta = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:image" content="${escapeHtml(d ? `${deps.publicOrigin}/og/c/${d.code}.png` : `${deps.publicOrigin}/kamo-cup-og.png`)}">`,
      '<meta property="og:image:width" content="1200">',
      '<meta property="og:image:height" content="630">',
      '<meta property="og:type" content="website">',
      `<meta property="og:url" content="${escapeHtml(`${deps.publicOrigin}/c/${d?.code ?? ''}`)}">`,
      '<meta name="twitter:card" content="summary_large_image">',
      `<meta name="description" content="${escapeHtml(desc)}">`,
    ].join('\n    ');
    const html = (await deps.duckHtml()).replace('<!--OGP-->', () => meta).replace(/<title>[^<]*<\/title>/, () => `<title>${escapeHtml(title)}</title>`);
    return c.html(html);
  });
  /** プレスキット（P6・D181）。説明の文・基本の情報・素材（dist/press）を1ページに。運営者と問い合わせ先は環境変数から。 */
  app.get('/press', (c) => c.html(pressHtml(deps.publicOrigin, deps.kamoOperator ?? '', deps.kamoContact ?? '')));
  /** トップページ。 */
  app.get('/', async (c) => kamoPage(c, null));

  return app;
}
