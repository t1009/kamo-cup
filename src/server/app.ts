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
import { addLifePage } from './lifepage.ts';
import { log } from './log.ts';
import { NEST_RULES, rulesFor } from '../core/duckrules.ts';
import { dayFavorites } from './kamofavorite.ts';
import { nestView, pickNest } from './kamonest.ts';
import { readOpen } from './kamoread.ts';
import { addStaff, countEvent, countReport, listStaff, removeStaff } from './kamocount.ts';
import { fillGhostsFor, getSeason, lateContext, nextEgg, postTurn, seasonStandings, takeSlot } from './kamoseason.ts';
import { cancelSg, cupMine, cupTick, enterSg, getMain, placeMainBet, setCupPrep } from './kamocup.ts';
import { createDuel, getDuel, myDuels, myStable, runDuel, setDuel } from './kamoduel.ts';
import { ALL_COURSES, RULES_LATEST, WEATHER_LABEL, courseById } from '../core/duckrace.ts';
import { buyDeco, equipDeco, settleFinals, walletView } from './kamowallet.ts';
import { myPickResults, placePick, predictHub, settlePicks } from './kamopick.ts';
import { prizeRanking } from './kamoprize.ts';
import { recentRuns } from './kamorecent.ts';
import { inviteStats, landInvite, playedInvite, touchNet } from './kamoinvite.ts';
import { settleTickets } from './kamoticket.ts';
import { pickTitle, seeTitles, titlesView } from './kamotitles.ts';
import { createHitCard, getHitCard } from './kamohitcard.ts';
import { hitRareText, renderHitCard } from '../pixel/hit-card.ts';
import { renderDuelCard } from '../pixel/duel-card.ts';
import { renderDailyCard } from '../pixel/daily-card.ts';
import { dailyPostText } from '../core/dailypost.ts';
import { dailyDateOk, dailyPostData } from './kamodaily.ts';
import { pressHtml } from './presskit.ts';
import { SITE_CARD_PATH, SITE_PATH, sitePageHtml, sitemapXml, type SitePage } from './sitepages.ts';
import { betaView, claimSeat } from './kamobeta.ts';
import { listFeedback, postFeedback } from './kamofeedback.ts';
import {
  cardDataOf,
  createMatch,
  getAlbum,
  getHall,
  getNews,
  getRun,
  issueTransfer,
  jstDate,
  kamoKey,
  publicRun,
  rankOf,
  redeemTransfer,
  submitRun,
  parentCandidates,
  setLineage,
  studCandidates,
  lineageOf,
} from './kamo.ts';
import { cardImagePath } from '../core/cardimage.ts';
import { renderKamoCard } from '../pixel/kamo-card.ts';
import { rankWords } from '../core/duckrank.ts';
import { joinRoom, openRoom, placeRoomPick, roomPredictView, roomState } from './kamoroom.ts';
import { subscribePush, unsubscribePush, type Vapid } from './kamopush.ts';
import { lookName } from '../web/duck/look.ts';
import { sha256Hex } from '../core/commit.ts';
import { HTTP } from './http.ts';
import { DAY_HOURS, HOUR_MINUTES, MINUTE_MS, MINUTE_SECONDS } from './time.ts';
import { HEX_BYTE_LEN, HEX_RADIX } from './encoding.ts';
import { encodePng, type Deflate } from '../pixel/raster.ts';
import { PALETTES } from '../generated/art.ts';

/**
 * 区切りの広告の出し方（D223。持ち主の「未勝利脱出したら広告で次戦に行く」）。
 * off: 出さない。placeholder: 数秒の仮の枠（広告の会社と契約する前。本物の広告は、契約して審査が通ったら足す）。
 */
export type AdsMode = 'off' | 'placeholder';

/** 環境変数 KAMO_ADS を読む。なし・空は仮の枠。知らない値は出さない（まちがえた値で仮の枠が出つづけないように）。 */
export function parseAdsMode(raw: string | undefined): AdsMode {
  if (raw === undefined || raw === '' || raw === 'placeholder') return 'placeholder';
  return 'off';
}

export interface AppDeps {
  ctx: GameCtx;
  adminToken: string;
  salt: string;
  /** 公開時の URL（OGP の絶対 URL に使う）。例 https://kamo-cup.example */
  publicOrigin: string;
  deflate: Deflate;
  /** 画面（duck.html）の中身。トップページとシェアの着地ページに OGP を差し込んで返す。 */
  duckHtml: () => Promise<string>;
  /** 「競走ガモに生まれたら」の画面（life.html）の中身（D430。なければ、そのページを出さない）。 */
  lifeHtml?: () => Promise<string>;
  /** 運営者の名前と問い合わせ先（規約・プライバシーのページに出す。環境変数 KAMO_OPERATOR・KAMO_CONTACT）。 */
  kamoOperator?: string;
  kamoContact?: string;
  /** ベータの席の数（環境変数 KAMO_BETA_SEATS。0 か未設定なら席はなく、だれでも遊べる。D184）。 */
  betaSeats?: number;
  /** 公式の SNS の URL（満席のときの「次の募集はこちら」。環境変数 KAMO_SNS_URL）。 */
  snsUrl?: string;
  /** 区切りの広告の出し方（D223。環境変数 KAMO_ADS を parseAdsMode で読む。なければ仮の枠）。 */
  adsMode?: AdsMode;
  /** 接続元の IP。 */
  getIp: (c: Context) => string;
  /** 返事を返したあとに続ける仕事（D285。テスト用。なければ Workers の waitUntil、それもなければそのまま走らせる）。 */
  defer?: (p: Promise<unknown>) => void;
  /** 接続元の回線の持ち主の名前（Cloudflare の AS の名前）。データセンターからは数えない（D283）。なければ数える。 */
  getNetwork?: (c: Context) => string;
  /** 開発用: 時計を進める（本番では undefined）。 */
  shiftClock?: (ms: number) => void;
  /** 同じ回線のまとまりから1分に書き込める回数（既定 30）。 */
  rateLimitPerMin?: number;
  /** Google・LINE でログインのキー（環境変数から。ないものはボタンを出さない。D120）。 */
  oauth?: Partial<Record<Provider, OAuthKeys>>;
  /** テスト用: 外への通信（ログインのトークン窓口・通知）を差しかえる。 */
  fetchFn?: typeof fetch;
  /** 発走の通知の鍵（環境変数 VAPID_*。ないあいだは通知のボタンを出さない。D261）。 */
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
  /** 返事を返したあとに続ける仕事（D285）。失敗してもログに残すだけ（遊びは止めない）。 */
  const later = (c: Context, run: () => Promise<unknown>): void => {
    /** 仕事を始める（失敗してもログに残すだけ）。 */
    const start = () =>
      run().catch((e: unknown) => {
        log.error('あとの仕事に失敗', e);
      });
    if (deps.defer) {
      deps.defer(start());
      return;
    }
    let wait: ((p: Promise<unknown>) => void) | null = null;
    try {
      const ec = c.executionCtx;
      wait = (p) => {
        ec.waitUntil(p);
      };
    } catch {
      // Workers でないとき（node のサーバー・テスト）は、待つ人がいないので始めない（テストのあとに DB へ書いたり、ほかのテストの時間を食ったりしないように）
    }
    if (wait) wait(start());
  };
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
    if (err instanceof GameError) {
      // 断った理由を1行（D343。Workers Logs であとから見る。送られた中身は残さない）
      log.warn(`断った ${c.req.method} ${new URL(c.req.url).pathname} ${err.status}: ${err.message}`);
      return c.json({ error: err.message }, err.status as typeof HTTP.badRequest);
    }
    log.error('思わぬ失敗', err);
    return c.json({ error: 'うまくいきませんでした。時間をおいてもう一度どうぞ' }, HTTP.serverError);
  });

  // ---------- 管理
  /** 日ごとの人数（どこでやめているか）。?days=14 */
  app.get('/api/admin/kamo/counts', async (c) => {
    requireAdmin(c);
    return c.json(await countReport(ctx, jstDate(ctx.now()), Number(c.req.query('days') ?? COUNT_REPORT_DAYS_DEFAULT)));
  });
  /** 運営の端末（D321。数えに入れない）: 一覧・印をつける（{ prefix, note }）・外す（?prefix=） */
  app.get('/api/admin/kamo/staff', async (c) => {
    requireAdmin(c);
    return c.json(await listStaff(ctx));
  });
  app.post('/api/admin/kamo/staff', async (c) => {
    requireAdmin(c);
    const body = (await c.req.json().catch(() => null)) as { prefix?: unknown; note?: unknown } | null;
    return c.json(await addStaff(ctx, body?.prefix, body?.note));
  });
  app.delete('/api/admin/kamo/staff', async (c) => {
    requireAdmin(c);
    return c.json(await removeStaff(ctx, c.req.query('prefix')));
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
      rules: RULES_LATEST,
      login: { providers: PROVIDERS.filter((p) => deps.oauth?.[p]), linked: await linkedProviders(ctx, pid) },
      beta: deps.betaSeats ? await betaView(ctx, deps.betaSeats, pid) : null,
      sns: deps.snsUrl ?? '',
      ads: deps.adsMode ?? 'placeholder',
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
    // 見ている人のカモか（D297。自分のカモなら、画面がほかの引退カードへの入口を出す）
    const pid = playerId(c, false);
    const owned = pid ? await ctx.db.get<{ x: number }>('SELECT 1 AS x FROM kamo_run WHERE id = ? AND player_id = ?', run.id, pid) : null;
    const mine = owned !== null && owned !== undefined;
    return c.json({ ...run, rank: await rankOf(ctx, run), mine });
  });

  /** 留守のあいだの成績（since より新しい分）と、シェアから来た人（D152）。 */
  app.get('/api/kamo/news', async (c) => {
    const pid = playerId(c, false);
    const since = Math.max(0, Math.floor(Number(c.req.query('since') ?? 0)) || 0);
    if (!pid) return c.json({ lastId: since, races: 0, wins: 0, podium: 0, recent: [], invite: { total: 0, paid: 0, welcomedBy: null } });
    return c.json({ ...(await getNews(ctx, pid, since)), invite: await inviteStats(ctx, pid) });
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
  /** pt の財布（決勝の的中もここで足す）・pt 専用の飾りを買う／つける（D103）。 */
  app.get('/api/kamo/wallet', async (c) => {
    const pid = playerId(c, false);
    if (!pid) return c.json({ pt: 0, owned: [], equip: {}, recent: [] });
    const today = jstDate(ctx.now());
    await settleFinals(ctx, pid, today, (d) => getMain(ctx, deps.salt, pid, d));
    await settleTickets(ctx, deps.salt, pid, today);
    // 毎時の予想レース・昼の KAMO CUP（SG）の的中（D217。昼の組は見回りで走らせてから）
    await cupTick(ctx, deps.salt);
    await settlePicks(ctx, deps.salt, pid);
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
  /** どこでやめているかを数える（決まった名前の出来事だけ。1人1日1回）。 */
  app.post('/api/kamo/ev', async (c) => {
    limit(c);
    return c.json(await countEvent(ctx, playerId(c, true)!, jstDate(ctx.now()), await c.req.json().catch(() => null), deps.getNetwork?.(c) ?? ''));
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
  /** KAMO CUP（SG）（D215）: 申し込む（調教・エサ・作戦といっしょに）・取り消す（組待ちのあいだだけ）。 */
  app.post('/api/kamo/cup/enter', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    // 前の組が走る・夜の組が決まる、を先に済ませてから申し込む
    await cupTick(ctx, deps.salt);
    await enterSg(ctx, deps.salt, pid, await c.req.json().catch(() => null));
    return c.json(await cupMine(ctx, deps.salt, pid));
  });
  app.post('/api/kamo/cup/cancel', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    await cupTick(ctx, deps.salt);
    await cancelSg(ctx, pid);
    return c.json(await cupMine(ctx, deps.salt, pid));
  });
  /** 血統（D128）: 親にできるカモ（自分が育てた今週の卵）と、今週の卵の親を決める（1戦目を走るまで）。 */
  app.get('/api/kamo/parents', async (c) => {
    const pid = playerId(c, true)!;
    const week = jstDate(ctx.now());
    // 巣の卵の日（版18。D396）は親を選ばないので、候補は調べない（卵を割ったあとに、今日のカモの卵を読むだけ）
    const old = rulesFor(week) < NEST_RULES;
    // 画面が割った卵（日と番号）。0時をまたいで割っても、画面とサーバーで同じカモになるように
    const asked = c.req.query('week');
    return c.json({
      candidates: old ? await parentCandidates(ctx, pid, week) : [],
      studs: old ? await studCandidates(ctx, pid, week) : [],
      lineage: asked === undefined ? (await getSeason(ctx, pid)).lineage : ((await lineageOf(ctx, pid, asked, Number(c.req.query('egg') ?? 0))) ?? null),
      chosen: !!(await ctx.db.get('SELECT 1 FROM kamo_lineage WHERE player_id = ? AND week = ?', pid, week)),
    });
  });
  app.post('/api/kamo/season/parents', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    const lineage = await setLineage(ctx, pid, jstDate(ctx.now()), await c.req.json().catch(() => null));
    return c.json({ lineage: lineage ?? null });
  });
  /** 巣の卵（D396）: いま巣にある卵と、いまの卵に使う巣の卵を決める（1戦目を走るまで）。 */
  app.get('/api/kamo/nest', async (c) => {
    const at = lateContext(ctx, c.req.query('week'));
    return c.json(await nestView(at, playerId(c, true)!, jstDate(at.now())));
  });
  app.post('/api/kamo/season/nest', async (c) => {
    limit(c);
    const pid = playerId(c, true)!;
    const raw = await c.req.json<{ week?: unknown } | null>().catch(() => null);
    const at = lateContext(ctx, raw?.week);
    return c.json({ lineage: (await pickNest(at, pid, jstDate(at.now()), raw)) ?? null });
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
    const key = await kamoKey(deps.salt, w.playerId);
    const view = await postTurn(ctx, w, key, await c.req.json().catch(() => null));
    // 引退の順位のためのゴーストを、返事のあとで少しずつためる（D285）
    later(c, () => fillGhostsFor(ctx, w.playerId, key));
    const invite = await afterRace(c, w.playerId);
    return c.json(invite ? { ...view, invite } : view);
  });
  /** 次の卵を割る（D213: 今日のカモが引退したら、何羽でも）。 */
  app.post('/api/kamo/season/next-egg', async (c) => {
    limit(c);
    return c.json(await nextEgg(ctx, playerId(c, true)!));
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
  /** 先週の殿堂（シーズンのトップ3）。 */
  app.get('/api/kamo/hall', async (c) => c.json(await getHall(ctx)));
  /** 最近引退したカモ（D329。みんなの引退カード）。 */
  app.get('/api/kamo/runs/recent', async (c) => c.json({ runs: await recentRuns(ctx) }));
  /** 賞金ランキング（D426。かせいだ賞金の多い順）。 */
  app.get('/api/kamo/runs/prize', async (c) => c.json({ runs: await prizeRanking(ctx, playerId(c, false)) }));
  /** 今日の強敵（D399）: G1 の札に出す名前。日付は、画面がきのうの卵のままでないかを確かめるため。 */
  app.get('/api/kamo/favorites', async (c) => {
    const date = jstDate(ctx.now());
    const list = await dayFavorites(ctx, playerId(c, true)!, date);
    return c.json({ date, names: list.map((x) => x.name) });
  });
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
  /** リスナー参戦（D243）: 部屋を作る（配信者。その日は同じ合言葉）。 */
  app.post('/api/kamo/room', async (c) => {
    limit(c);
    return c.json(await openRoom(ctx, playerId(c, true)!));
  });
  /** リスナー参戦: 今日の部屋のようす（配信者なら合言葉とリスナーの数、リスナーなら入った部屋）。 */
  app.get('/api/kamo/room', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await roomState(ctx, pid) : { code: null, members: 0, joined: null });
  });
  /** みんなで予想（D244）: リスナーの予想の画面（終わったレースは精算する）。 */
  app.get('/api/kamo/room/predict', async (c) => {
    const pid = playerId(c, false);
    return c.json(pid ? await roomPredictView(ctx, pid) : { open: null, results: [] });
  });
  /** みんなで予想: 配信者の次のレースを予想する（{ choice: 'win' | 'top3' | 'out' }）。 */
  app.post('/api/kamo/room/predict', async (c) => {
    limit(c);
    const w = await who(c);
    await placeRoomPick(ctx, w, await c.req.json().catch(() => null));
    return c.json(await roomPredictView(ctx, w.playerId));
  });
  /** リスナー参戦: 合言葉で部屋に入る（リスナー）。 */
  app.post('/api/kamo/room/join', async (c) => {
    limit(c);
    const body = (await c.req.json().catch(() => null)) as { code?: unknown } | null;
    return c.json(await joinRoom(ctx, playerId(c, true)!, body?.code));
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
  /** 予想する（D217）: 次の毎時の予想レース・ひとつ前の毎時のレース・今日の昼の KAMO CUP（SG。版2まで）・今夜21時のまとめ（21時の回がある日だけ）と、予想（1レースに1羽）。 */
  app.get('/api/kamo/predict', async (c) => {
    const pid = playerId(c, false);
    await cupTick(ctx, deps.salt);
    if (pid) await settlePicks(ctx, deps.salt, pid);
    return c.json(await predictHub(ctx, deps.salt, pid));
  });
  /** 自分の予想の結果（D329。卵の画面の「まだ見ていない結果」用の軽い入口。ここ24時間に予想して発走したレース）。 */
  app.get('/api/kamo/predict/results', async (c) => {
    const pid = playerId(c, false);
    if (!pid) return c.json({ results: [] });
    await settlePicks(ctx, deps.salt, pid);
    return c.json({ results: await myPickResults(ctx, deps.salt, pid) });
  });
  app.post('/api/kamo/predict/pick', async (c) => {
    limit(c);
    const w = await who(c);
    await cupTick(ctx, deps.salt);
    await placePick(ctx, w, await c.req.json().catch(() => null));
    return c.json(await predictHub(ctx, deps.salt, w.playerId));
  });
  /** 発走の通知（D261）: 公開鍵・送り先を受け取る・やめる。鍵がなければ受け付けない。 */
  app.get('/api/kamo/push', (c) => c.json({ key: deps.vapid?.publicKey ?? null }));
  app.post('/api/kamo/push/subscribe', async (c) => {
    limit(c);
    if (!deps.vapid) throw new GameError('通知はまだ使えません', HTTP.notFound);
    await subscribePush(ctx, (await who(c)).playerId, await c.req.json().catch(() => null));
    return c.json({ ok: true });
  });
  app.post('/api/kamo/push/unsubscribe', async (c) => {
    limit(c);
    const pid = playerId(c, false);
    if (pid) await unsubscribePush(ctx, pid, await c.req.json().catch(() => null));
    return c.json({ ok: true });
  });
  app.all('/api/*', (c) => c.json({ error: '見つかりません' }, HTTP.notFound));

  // ---------- 絵とページ
  /** 引退カードの画像（OGP。引退したときの数字で描くので、ずっと同じ絵。読み当てがまだなら、答えたあとで変わるのでキャッシュさせない。D387）。 */
  app.get('/og/k/:file', async (c) => {
    const id = Number(c.req.param('file').replace(/\.png$/, ''));
    const run = await getRun(ctx, id);
    if (!run) throw new GameError('画像が見つかりません', HTTP.notFound);
    const png = await encodePng(renderKamoCard(cardDataOf(run, lookName(run.look))), PALETTES[THEME]!.colors, deps.deflate);
    return new Response(png, { headers: { 'content-type': 'image/png', 'cache-control': readOpen(run) ? 'no-store' : 'public, max-age=604800, immutable' } });
  });
  /** 画面に OGP を差し込んで返す（id があれば、その引退カードの OGP）。 */
  const kamoPage = async (c: Context, id: number | null) => {
    const run = id === null ? null : await getRun(ctx, id);
    // 検索結果で、同じ名前のほかの大会と見分けられるように、何のゲームかを書く（D310）
    let title = 'KAMO CUP カモカップ｜ドット絵のカモを育てて走らせるブラウザゲーム';
    // 予想レースはしまってあるので書かない（D349・D383）。最初の一言は「カモを育てて、レースに出す・1羽10分ほど・登録なし」（D310。sns-strategy.md。「お金を賭けない」は、かえって賭けごとを思わせるので先に出さない）
    let desc =
      'ドット絵のカモを育てて、レースに出すブラウザゲーム。毎日0時に新しい卵。名前をつけたら出走、1羽10分ほど・登録なし。隠れた得意と性格を走りから読み当て、G1 を勝ったカモは、最後の大一番へ。';
    // 引退カードがないときは、サイトのカード（D173。1200×630）
    let img = `${deps.publicOrigin}${SITE_CARD_PATH}`;
    if (run) {
      const d = cardDataOf(run, '');
      title = d.en ? `${run.name}: ${d.head} | KAMO CUP` : `${run.name}：${run.head}｜KAMO CUP`;
      // 順位は本物のプレイヤーと比べたときだけ（D211・D342。ゴーストと比べた%は書かない）
      const rank = rankWords({ real: d.rankReal, topPercent: d.topPercent, trials: d.trials, place: d.place }, d.en)?.short;
      const lead = [d.title, ...(rank ? [rank] : [])].join(d.en ? ' · ' : '・');
      desc = d.en
        ? `${lead}. Duck racing in pixel art, no money involved. Want to raise one?`
        : `${lead}。ドット絵のカモを育てて走らせるゲーム。あなたも育ててみる？`;
      img = `${deps.publicOrigin}${cardImagePath(run.id)}`;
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
        : `${hitRareText(d).main}。${d.name}（倍率 ${d.odds.toFixed(1)}倍）。ドット絵のカモを育てて走らせるゲーム。予想は無料。`
      : 'ドット絵のカモを育てて、レースに出すブラウザゲーム。1羽10分ほど・登録なし。';
    const img = h ? `${deps.publicOrigin}/og/h/${h.code}.png` : `${deps.publicOrigin}${SITE_CARD_PATH}`;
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
    const course = courseById(d.course) ?? ALL_COURSES[0]!;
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
      ? `カモ「${d.duck.name}」（${d.duck.stage}）に勝てる？ ドット絵のカモを育てて走らせるゲーム。登録なし、1分で勝負。`
      : 'ドット絵のカモを育てて、レースに出すブラウザゲーム。1羽10分ほど・登録なし。';
    const meta = [
      `<meta property="og:title" content="${escapeHtml(title)}">`,
      `<meta property="og:description" content="${escapeHtml(desc)}">`,
      `<meta property="og:image" content="${escapeHtml(d ? `${deps.publicOrigin}/og/c/${d.code}.png` : `${deps.publicOrigin}${SITE_CARD_PATH}`)}">`,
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
  // 読みもののページ（D312。AdSense の審査と検索のため、ゲームの中の小窓と同じ文を、それぞれの URL でも開けるように）
  for (const kind of Object.keys(SITE_PATH) as SitePage[])
    app.get(SITE_PATH[kind], (c) => c.html(sitePageHtml(kind, deps.publicOrigin, deps.kamoOperator ?? '', deps.kamoContact ?? '', jstDate(ctx.now()))));
  app.get('/sitemap.xml', (c) => c.body(sitemapXml(deps.publicOrigin), HTTP.okMin, { 'content-type': 'application/xml; charset=utf-8' }));
  if (deps.lifeHtml) addLifePage(app, { publicOrigin: deps.publicOrigin, ng: ctx.words.ng, deflate: deps.deflate, lifeHtml: deps.lifeHtml });
  /** トップページ。 */
  app.get('/', async (c) => kamoPage(c, null));

  return app;
}
