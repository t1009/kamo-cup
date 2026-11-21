/**
 * KAMO CUP（カモカップ）の試作。カモのレース（サーバーなしで動く）。1ゲーム約3分。
 * 今週の卵 → かえる（名前をつける）→ 1日1戦: レースを選ぶ → 調教（アニメと手ごたえ）→ エサ（アニメと反応）→ 出走 → 今週の画面
 * → 未勝利戦・L は1着で上のクラス、重賞（G3・G2）は収得賞金で G1 へ（D112）→ 7戦か G1 優勝で終わり → 読み当て → 引退カード（画像）。D106
 * おかわりの卵（練習）は、7戦を続けて走れる。
 * 相手のカモは、ほかの人のカモの記録（ゴースト）として走る（試作では持ち主の名前は架空）。
 */
import '../style.css';
import './duck.css';
import { COLORS, applyPalette, esc, px } from '../ui.ts';
import { enPunct, lang, setLang, t as tr } from './i18n.ts';
import { chooseLater, initPwa, installWay, isIos, promptInstall, pushOff, pushOn, pushState, whenInstallable, type PushState } from './pwa.ts';
import { trx } from './trx.ts';
import {
  FOOD_SECTION,
  GOING_LABEL,
  GOING_NOTE,
  goingOf,
  growRate,
  BASE_FOODS,
  PREMIUM_FOODS,
  SPECIAL_FOODS,
  foodAvailable,
  foodRaceEffect,
  partnerEffect,
  careerStep,
  clampMotivation,
  isBaseFood,
  eggTeaser,
  COURSES,
  crowdBets,
  dailyFinal,
  feed,
  ghostsBetter,
  motivationAfterRace,
  newCareer,
  newspaperMarks,
  nextField,
  parimutuelOdds,
  raceOptions,
  rarityPoints,
  rarityTitle,
  topPercentOf,
  simulateRace,
  trainingFeel,
  canPickTactic,
  careerV2,
  growthOf,
  GROWTH,
  GROWTH_LABEL,
  trainedSection,
  traitChoices,
  traitHint,
  motivationPrep,
  DUCK_NAMES,
  MOTIVATION_LABEL,
  MOTIVATION_SPEED,
  TICKS_PER_SEC,
  WEATHERS,
  FOOD_LABEL,
  QUIRK_LABEL,
  QUIRK_NAME,
  SECTION_LABEL,
  SECTIONS,
  STAGE_LABEL,
  WAZA_MAX,
  WAZA_NAME,
  WAZA_NOTE,
  KOTSU_NEED,
  STATS,
  STAT_ENDS,
  STAT_NAME,
  statOf,
  TACTICS,
  TACTIC_LABEL,
  TACTIC_NOTE,
  TRAINING_LABEL,
  WEATHER_LABEL,
  closeSeason,
  classIndex,
  CLASS_LABEL,
  raceTitle,
  RACE_LEN,
  SEX_LABEL,
  sexOf,
  genOf,
  type Lineage,
  type Parent,
  RULES_LATEST,
  KUSE_NAME,
  KUSE_NOTE,
  type Kuse,
  CLASS_ORDER,
  GRADE_EARN,
  G1_LINE,
  SEASON_RACES,
  DAY_RACES_MAX,
  DAY_OUT_PLACE,
  DAY_OUT_STREAK,
  type Career,
  type Course,
  type Entrant,
  type Rival,
  type Stage,
  type Waza,
  type BaseFood,
  type Food,
  type FoodMood,
  type Going,
  type Partner,
  type Motivation,
  type Quirk,
  type RaceOption,
  type RaceResult,
  type Section,
  type Tactic,
  type Training,
  type Weather,
} from '../../core/duckrace.ts';
import { checkDuckName, DUCK_NAME_MAX } from '../../core/duckname.ts';
import { weekEvent } from '../../core/duckevent.ts';
import { addDay, addRaised, addSeen, emptyAlbum, mergeAlbum, parseAlbum, streak, LOOK_TOTAL, type Album } from '../../core/duckalbum.ts';
import wordsJson from '../../../content/words.json';
import { duckSvg, lookName, type Frame } from './look.ts';
import { VIEW_H, playRace } from './race-view.ts';
import { MINI_H, MINI_W, playMini } from './mini.ts';
import { HATCH_H, HATCH_W, startHatch } from './hatch.ts';
import { bgm, musicEnabled, play as sfx, soundOn, toggleMusic, toggleSe } from './sound.ts';
import { PAGE_TITLE, pageHtml, type PageKind } from './pages.ts';
import { parseAdMode, showRewardedAd, type AdMode } from './ads.ts';
import { pastRuns, COURSE_SHORT, type PastRun } from '../../core/duckform.ts';
import { demeanor, paddockSign, paddockTag, paddockWords } from '../../core/duckpaddock.ts';
import { TICKET_LABEL, TICKET_NOTE, comboKey, ticketOdds, type TicketKind } from '../../core/ducktickets.ts';
import { applyStartItems, INVITE_PT, DECOS, FRAME_COLORS, isItem, ITEMS, STAGE_STYLES, type ItemId } from '../../core/duckshop.ts';
import {
  careerHead,
  careerTag,
  playTurn,
  quizHits,
  trainKotsu,
  turnSeed,
  FOODS,
  TRAININGS,
  type FixedRace,
  type QuizAnswer,
  type TurnChoice,
  type TurnOutcome,
} from '../../core/duckturn.ts';
import { LAST_TITLE, type NightKind } from '../../core/duckcup.ts';
import { starByName } from '../../core/duckstars.ts';
import { DEFAULT_PREP, HANDICAP_BACK, HCAP_LABEL, handicapStep, type VersusPrep } from '../../core/duckversus.ts';
import type { KamoCardData } from '../../pixel/kamo-card.ts';
import {
  optionFit,
  raceReview,
  readMemo,
  recommendedTraining,
  tacticAdvice,
  trustOf,
  TRUST_FOR,
  TRUST_MAX,
  type Clues,
  type Grade,
  type Memo,
} from '../../core/duckmemo.ts';
import {
  ACH_TOAST_GAP_MS,
  ACH_TOAST_OUT_MS,
  ACH_TOAST_REMOVE_MS,
  BUSY_DELAY_MS,
  CARD_GIF_DELAY_MS,
  FETCH_RETRY_WAIT_MS,
  FETCH_TIMEOUT_MS,
  ICS_REVOKE_DELAY_MS,
  ISO_DATE_LEN,
  JST_OFFSET_MS,
  LIVE_POLL_MS,
  LIVE_TICK_MS,
  MATCH_DONE_PAUSE_MS,
  MATCH_DOTS_STEP_MS,
  MATCH_MIN_MS,
  MATCH_ROW_STEP_MS,
  MATCH_TIMEOUT_MS,
  ME_TIMEOUT_MS,
  PAINT_WAIT_MS,
  RACE_END_PAUSE_MS,
  RUN_POST_TIMEOUT_MS,
  SECOND_MS,
  WATCH_POLL_STARTED_MS,
  WATCH_POLL_WAIT_MS,
  AUTO_FOOD_DELAY_MS,
} from './timing.ts';

// ---------------------------------------------------------------- 画面で使う数（大きさ・数の上限など。時間の数は timing.ts）

/** 端末の鍵: 乱数を36進の文字にする（0〜9 と a〜z）。 */
const KEY_RADIX = 36;
/** 端末の鍵の文字数（乱数の文字の先頭「0.」のあとから取る）。 */
const KEY_LEN = 8;

/** カモのドット絵の倍率: 卵がかえった画面の大きなカモ。 */
const DUCK_SCALE_HERO = 8;
/** カモのドット絵の倍率: 画面の上に1羽だけ出すカモ（引退・結果など）。 */
const DUCK_SCALE_INTRO = 6;
/** カモのドット絵の倍率: 今日のカモの欄・レース結果の見出しのカモ。 */
const DUCK_SCALE_CARD = 4;
/** カモのドット絵の倍率: 小さな枠の中のカモ。 */
const DUCK_SCALE_SMALL = 3;
/** 卵の絵（hatch.ts）の倍率。 */
const EGG_SCALE = 6;
/** 調教とエサのアニメの倍率（狭くない画面）。 */
const MINI_SCALE = 3;
/** 調教とエサのアニメを2倍に落とす画面の幅（CSS ピクセル。これより狭いとき）。 */
const MINI_NARROW_W = 360;
/** エサの反応の「好物」のハートの倍率。 */
const HEART_SCALE = 4;
/** 実績解除の知らせのトロフィーの倍率。 */
const ACH_ICON_SCALE = 3;
/** 「ホーム画面に置く」の欄に出すカモの見た目の番号。 */
const INSTALL_DUCK_LOOK = 530;
/** 見た目の番号の桁数（000〜999。3桁にそろえて出す）。 */
const LOOK_DIGITS = 3;

/** レースの絵を映す横幅の上限（CSS ピクセル。配信モード）。 */
const RACE_MAX_W_STREAM = 760;
/** レースの絵を映す横幅の上限（CSS ピクセル。スマホの画面）。 */
const RACE_MAX_W = 480;
/** 配信モードで、レースの絵を3倍にする横幅（CSS ピクセル。これ以上のとき）。 */
const RACE_BIG_W = 720;
/** 配信モードの広い画面での、レースの絵の倍率。 */
const RACE_SCALE_BIG = 3;
/** レースの絵の横幅の下限（ドット）。 */
const RACE_VIEW_MIN = 150;
/** レースの絵の横幅の上限（ドット）。 */
const RACE_VIEW_MAX = 240;

/** 卵が割れるまでのタップの最少回数。 */
const HATCH_TAPS_MIN = 4;
/** 卵が割れるまでのタップの回数のばらつき（最少回数に 0〜これ未満を足す。4〜6回）。 */
const HATCH_TAPS_SPREAD = 3;

/** 最後の着順が分からないとき（まだ走っていない）の代わりの着順（6羽立てのしんがり。1着でなければよい）。 */
const LAST_PLACE_UNKNOWN = 6;
/** 着順のマスの色分けの数（1〜3着と、4着以下はまとめて同じ色）。 */
const STRIP_PLACE_CLASSES = 4;
/** 結果の画面でカモがしょんぼりする着順（これ以下）。 */
const SAD_PLACE = 5;
/** 近走の着順のマスの数（直近の何走か）。 */
const RECENT_RUNS = 5;
/** 成績表で、区間の順位を灰色にする順位（これ以下。5〜6番目）。 */
const FORM_BAD_RANK = 5;
/** 成績表で、区間の順位が分からないときの順位（6羽のしんがり扱い）。 */
const FORM_RANK_UNKNOWN = 6;
/** 先行が多いとみる羽数（これ以上で、前が競り合ってばてやすい）。 */
const SENKO_CROWD = 3;

/** 見通しの「伸び」の倍率の上限（コアの育ち方と同じ。プロテインの3倍まで）。 */
const GROW_RATE_MAX = 3;
/** 見通しの矢印（↑・↓）を並べる数の上限。 */
const ARROW_MAX = 3;
/** 同じエサが何回続くと、すねやすさが上がるか（この回数以上）。 */
const SULK_STREAK_HIGH = 3;
/** 同じエサを3回以上続けたときの、すねる確率の目安（割）。コアの7割。 */
const SULK_TENTHS_HIGH = 7;
/** 同じエサを2回続けたときの、すねる確率の目安（割）。コアの4割。 */
const SULK_TENTHS_LOW = 4;
/** いっしょに走る相手の欄に出す数（段の高い順）。 */
const PARTNER_SHOW = 6;

/** 出走表の印（新聞の予想）の種を、レースの種からずらす数。サーバーと同じ。 */
const MARKS_SEED_SHIFT = 7;
/** 観客の賭け（決勝のオッズ）の種を、レースの種からずらす数。サーバーと同じ。 */
const CROWD_SEED_SHIFT = 11;
/** 実況の欄に出す行の数（新しい順）。 */
const TALK_LINES = 3;
/** マッチング中の「...」の点の数の上限（1〜この数をくり返す）。 */
const MATCH_DOTS_MAX = 3;
/** ゴーストと比べるとき、1回の描画のあいだに比べる羽数。 */
const GHOST_STEP = 60;
/** ログインの案内を強めに出す、育てたカモの数（これ以上）。 */
const GUARD_NUDGE_RAISED = 10;
/** 気質の値の幅（-2〜2。答え合わせの目盛りの両はし。コアと同じ）。 */
const STAT_MAX = 2;

/** 送れなかった引退の記録を端末に覚えておく数（新しいものから）。 */
const PENDING_MAX = 5;
/** 見た21時の G1 の結果を端末に覚えておく組の数（新しいものから）。 */
const CUP_SEEN_MAX = 30;
/** ひとことに添える、いまの画面の見出しの文字数の上限。 */
const FEEDBACK_SCREEN_MAX = 40;
/** カモ図鑑で、育てたカモを出す数の上限（新しい順）。 */
const ALBUM_RAISED_SHOW = 60;
/** 引きつぎのコードを、見やすく2つに分けて出すときの前半の文字数。 */
const TRANSFER_CODE_HALF = 4;
/** 的中カードで「〇人中△人だけ」と言う、予想した人数の下限（これ未満は「〇人中△人が的中」。カードと同じ）。 */
const HIT_ONLY_MIN = 5;
/** 仲間内リーグの順位表に出す上位の数（あなたはその外でも出す）。 */
const LEAGUE_SHOW_TOP = 50;
/** 今日の順位に並ぶ上位の数（サーバーが返す数。あなたがその外なら「…」のあとに出す）。 */
const WEEK_TOP_ROWS = 20;
/** 珍しい実績とみる解除率（％。これ未満）。 */
const ACH_RARE_RATE = 10;
/** 実績の知らせに「全体の〇%が解除」と書くのは、これより少ないとき（%。みんなが解除している実績で珍しさを打ち消さない。仮想ユーザーのレビュー 2026-11-21）。 */
const ACH_SHOW_RATE = 50;
/** 引退したカモの活躍の欄に出す、最近のレースの数。 */
const NEWS_RECENT_SHOW = 3;
/** サーバーの不具合とみる HTTP の状態番号（これ以上なら、あとで送り直す）。 */
const SERVER_ERROR_STATUS = 500;

/** 英語の序数で、下2桁がこの範囲なら th（11th・12th・13th）。下限。 */
const ORDINAL_TEEN_MIN = 11;
/** 英語の序数で、下2桁がこの範囲なら th。上限。 */
const ORDINAL_TEEN_MAX = 13;
/** 10進の位取り（序数は下1桁で決まる）。 */
const DECIMAL_BASE = 10;

/** 一緒に見る部屋で、見る人の画面を遅らせる秒数の選択肢（サーバーの WATCH_DELAYS と同じ）。 */
const WATCH_DELAY_SEC = { none: 0, short: 5, long: 10 } as const;
/** 対戦の部屋で、手順を選ぶ時間の選択肢（秒。サーバーの ROOM_PREP_SECS と同じ）。 */
const ROOM_PREP_SEC = { short: 40, normal: 60, long: 90, longest: 120 } as const;

/** 印（◎・○・△）の札の色分けの番号（CSS の f1〜f3・g1〜g3・m1〜m3）。 */
const MARK_CLASS = { '◎': 1, '○': 2, '△': 3 } as const;
/** 調教の手ごたえの印ごとの、光る星の数。 */
const FEEL_STARS = { '◎': 3, '○': 2, '△': 1 } as const;
/** エサの反応ごとの、印の色分けの番号（CSS の m1〜m3）。 */
const MOOD_CLASS: Record<FoodMood, number> = { love: 1, normal: 2, sulk: 3 };
/** おまかせでレースを選ぶときの、合いそうの印ごとの点（大きいほど先に選ぶ。印がないときは1）。 */
const FIT_RANK: Partial<Record<string, number>> = { '◎': 3, '○': 2, '△': 0 };

applyPalette();
const app = document.getElementById('app')!;
// ボタンを押したときの小さな音（音のボタンそのものは除く。消音なら鳴らない）
app.addEventListener('click', (e) => {
  const b = (e.target as Element).closest('button');
  if (b && !b.disabled && !b.hasAttribute('data-se')) sfx('select');
});

/** 試作で使う「あなた」の鍵（端末に保存。消えてもよい）。 */
function playerKey(): string {
  try {
    let k = localStorage.getItem('duck_key');
    if (!k) {
      k = Math.random()
        .toString(KEY_RADIX)
        .slice(2, 2 + KEY_LEN);
      localStorage.setItem('duck_key', k);
    }
    return k;
  } catch {
    return 'guest';
  }
}
/** あなたの鍵。サーバーにつながれば、サーバーが決めた鍵に置きかえる（つながらなければ端末の鍵で遊べる）。 */
let KEY = playerKey();
/** サーバーに記録できるか（つながったときだけ）。 */
let online = false;
/** 運営者の名前と問い合わせ先（サーバーの環境変数から。規約のページに出す）。 */
let operator = '';
/** ベータの席（D184。サーバーが席を数えていなければ null）と、満席のときに案内する公式の SNS。 */
let beta: { seats: number; taken: number; mine: number | null } | null = null;
let snsUrl = '';
let contact = '';
/** Google・LINE でログイン（D120）: 使える提供元（サーバーにキーがあるもの）と、いまのプレイヤーがつないでいる提供元。 */
let login: { providers: string[]; linked: string[] } = { providers: [], linked: [] };
const PROVIDER_NAME: Record<string, string> = { google: 'Google', line: 'LINE' };
/** おかわりの卵の前の広告（サーバーの設定。既定は出さない）。 */
let adMode: AdMode = 'off';
/** ?date= で日付を決めたか（開発用。サーバーの今日より優先する）。 */
const dateParam = new URLSearchParams(location.search).get('date');
/** 遊ぶ日付（?date=YYYY-MM-DD。なければサーバーの今日。どちらもなければ端末の今日）。 */
let date = ((): string => {
  const d = dateParam;
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`))
    ? d
    : new Date(Date.now() + JST_OFFSET_MS).toISOString().slice(0, ISO_DATE_LEN);
})();
let career: Career | null = null;
/** 卵の番号（0 = 今週の卵（シーズン）、1 以上はその日のおかわり）。 */
let eggNo = 0;
let fast = false;

/** 共有・コピーの機能。型の上ではいつもあるが、古いブラウザやパソコンにはないことがあるので、ないかもしれないものとして見る。 */
function webShare(): Partial<Pick<Navigator, 'share' | 'canShare' | 'clipboard'>> {
  return navigator;
}

/** 出走前の手順の番号（data-step。1 レース・2 調教・3 エサ・4 出走表。D194）。 */
const PADDOCK_STEP = { race: 1, train: 2, food: 3, field: 4 } as const;

/** さわって使う端末（スマホ・タブレット）か。共有は、スマホは端末の共有の画面、パソコンはこのゲームの共有の欄にする（D194）。 */
const touchDevice = (): boolean => matchMedia('(pointer: coarse)').matches;

/**
 * シェアする（D194。持ち主の「パソコンで押すと Windows の共有の画面が出て、なにこれ」）。
 * スマホ: 端末の共有の画面に、文・リンク・（あれば）画像をいっしょに渡す。
 * パソコン: このゲームの共有の欄（X に投稿・LINE で送る・画像を保存・文とリンクをコピー）を重ねて開く。
 */
async function shareOut(text: string, url: string, file?: File | null): Promise<void> {
  const nav = webShare();
  if (touchDevice() && nav.share) {
    const data: ShareData = { title: 'KAMO CUP', text, url };
    if (file && nav.canShare?.({ files: [file] })) data.files = [file];
    await nav.share(data).catch(() => undefined);
    return;
  }
  const xUrl = `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
  const lineUrl = `https://social-plugins.line.me/lineit/share?url=${encodeURIComponent(url)}&text=${encodeURIComponent(text)}`;
  const el = openSheet(
    tr('シェアする'),
    `<div class="sheet-text share-sheet"><p>${tr('どこにシェアしますか？')}</p>
    <div class="btns"><a class="btn yellow dot" href="${esc(xUrl)}" target="_blank" rel="noopener">${tr('X に投稿')}</a><a class="btn dot" href="${esc(lineUrl)}" target="_blank" rel="noopener">${tr('LINE で送る')}</a></div>
    <div class="btns">${file ? `<button class="btn dot" data-share-save>${tr('画像を保存')}</button>` : ''}<button class="btn dot" data-share-copy>${tr('文とリンクをコピー')}</button></div>
    ${file ? `<p class="small muted">${tr('画像をつけて投稿するときは、保存した画像を投稿にそえてください')}</p>` : ''}<div class="small" data-share-msg role="status"></div></div>`,
  );
  el.querySelector('[data-share-save]')?.addEventListener('click', () => {
    if (!file) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(file);
    a.download = file.name;
    a.click();
  });
  el.querySelector('[data-share-copy]')?.addEventListener('click', async () => {
    await webShare()
      .clipboard?.writeText(`${text}\n${url}`)
      .catch(() => undefined);
    el.querySelector('[data-share-msg]')!.textContent = tr('コピーしました');
  });
}

/** 今週のシーズン（サーバーから。1週間7戦・1日1戦。D106）。 */
interface SeasonView {
  week: string;
  today: string;
  day: number;
  name: string | null;
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  /** 毎晩21時の G1 の組（組の番号 → 自分から見た組。D125）。 */
  cups: Record<string, FixedRace>;
  /** 今週の卵の親（D128）。 */
  lineage: Lineage | null;
  /** 3代の血統表（D142）。 */
  pedigree?: Pedigree | null;
  races: number;
  slots: { slot: number; how: string }[];
  owed: number;
  todayFree: boolean;
  preFree: number;
  missed: number;
  advance: boolean;
  /** 今夜のファイナルレースに申し込んでいる（D130）。 */
  lastEntry: boolean;
  /** G1 に上がって、今夜21時の KAMO CUP を待っている（D147）。 */
  g1Wait: boolean;
  joined: number;
  finished: boolean;
  runId: number | null;
  last: { week: string; name: string; turns: TurnChoice[]; matches: Record<string, Rival[]>; cups: Record<string, FixedRace>; lineage: Lineage | null } | null;
}
let season: SeasonView | null = null;
/** 卵を割る前に選んだ今週の卵の親（サーバーが決めた形。D128）。 */
let pendingLineage: Lineage | null = null;
/** 親の保存（割れたときは、これが終わってから親を読み直す）。 */
let parentsSaving: Promise<void> = Promise.resolve();
/** 卵が割れはじめた（ここからは親を変えない。割れたときに読む親と、サーバーの親をそろえるため。D136）。 */
let parentsLocked = false;

/** シーズンのようすを読む（つながらなければ null）。 */
async function fetchSeason(): Promise<SeasonView | null> {
  if (!online) return null;
  try {
    const res = await fetch('/api/kamo/season', { credentials: 'same-origin' });
    return res.ok ? ((await res.json()) as SeasonView) : null;
  } catch {
    return null;
  }
}

/** サーバーに POST して、シーズンのようすを受け取る（うまくいかなければ、画面に出せる文を返す）。 */
async function seasonPost(path: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    const r = (await res.json()) as SeasonView & { error?: unknown };
    if (!res.ok) return typeof r.error === 'string' ? trx(r.error) : tr('うまくいきませんでした');
    season = r;
    if ((r as { invite?: unknown }).invite) invitePt = 0;
    return null;
  } catch {
    return tr('通信できませんでした');
  }
}

/** サーバーに残った手順から、シーズンのカモを作りなおす（別の端末でも続きから）。 */
function seasonCareer(v: {
  week: string;
  name: string | null;
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  cups?: Record<string, FixedRace>;
  lineage?: Lineage | null;
}): Career {
  let c: Career = { ...newCareer(v.week, KEY, 0, v.lineage ?? undefined), name: v.name ?? '' };
  for (const t of v.turns)
    c = playTurn(c, KEY, t, false, t.match ? (v.matches[String(t.match)] ?? []) : [], t.cup ? v.cups?.[String(t.cup)] : undefined).career;
  return c;
}

/** おかわり（練習）の卵の、次の番号。 */
function nextPracticeEgg(): number {
  return Math.max(
    1,
    loadAlbum()
      .raised.filter((e) => e.date === date && e.eggNo > 0)
      .reduce((n, e) => Math.max(n, e.eggNo + 1), 1),
  );
}

/** はじめの画面へ: 先週のシーズンが残っていれば先に終え、今週のシーズンがあれば今週の画面、なければ今週の卵。 */
async function goHome(): Promise<void> {
  career = null;
  usedItems = [];
  if (!online) {
    eggNo = nextPracticeEgg();
    eggScreen();
    return;
  }
  season = await fetchSeason();
  if (season?.last?.turns.length) {
    lastSeasonScreen();
    return;
  }
  if (season?.name && season.turns.length) {
    eggNo = 0;
    career = seasonCareer(season);
    turnLog = [...season.turns];
    rivalLog = { ...season.matches };
    quizLog = null;
    return seasonHome(false);
  }
  eggNo = 0;
  eggScreen();
}

/** 次の1戦を始める（D147: 走れる状態なら続けて走る）。走れなければ今日のカモの画面。 */
async function startSeasonRace(): Promise<void> {
  season ??= await fetchSeason();
  // 今日の卵（D147）: 1日の枠はなく、走れる状態なら続けて走る
  if (season?.todayFree) {
    const err = await seasonPost('/api/kamo/season/slot', { kind: 'free' });
    if (!err) {
      paddock();
      return;
    }
    return seasonHome(false, err);
  }
  return seasonHome(false);
}

/** 昨日のカモが、読み当てをしないまま日が変わった: 走った分で引退して、引退カードにする（D147）。 */
function lastSeasonScreen(): void {
  const l = season!.last!;
  eggNo = 0;
  career = closeSeason(seasonCareer(l));
  turnLog = [...l.turns];
  rivalLog = { ...l.matches };
  quizLog = null;
  const c = career;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('昨日のカモが引退します')}</div>
    <div class="intro">${duck(c.look, 0, DUCK_SCALE_INTRO)}</div>
    <section class="frame small center"><b>${esc(c.name)}</b> ${c.races.length}${tr('戦')}　${stripHtml(c)}<br>${tr('日が変わったので、走った分で引退です。読み当てをして、引退カードにしましょう。そのあと今日の卵へ。')}</section>
    <div class="go-dock"><button class="go dot" data-go>${tr('読み当てへ')}</button></div>`);
  app.querySelector('[data-go]')!.addEventListener('click', () => quizScreen(null, c.races[c.races.length - 1]?.place ?? LAST_PLACE_UNKNOWN), { once: true });
}

/**
 * 今日のカモの画面（D106・D147）: カモ・クラス・戦績・引退の決まり・今日できること。
 * @param fresh サーバーから読み直す
 * @param msg 上に出す知らせ（枠が取れなかったときなど）
 */
async function seasonHome(fresh = true, msg = ''): Promise<void> {
  if (fresh) season = (await fetchSeason()) ?? season;
  const v = season;
  const c = career;
  if (!v || c?.eggNo !== 0) return goHome();
  const done = c.stage === 'retired' || v.finished;
  const nextNo = c.races.length + 1;
  // 夜の G1・ファイナルレースの結果で、まだ見ていないもの（見るまでは、いつもの1戦と同じ流れで見せる。D125）
  const lastT = v.turns[v.turns.length - 1];
  const unseenCup = lastT?.cup !== undefined && !cupSeen(lastT.cup) && !!v.cups[String(lastT.cup)];
  // G1 に上がって、今夜21時の KAMO CUP を待っている（出走表のあとに上がったなら、いつもの1戦で CPU の G1。D147）
  const cupMode = !done && c.stage === 'kessho' && v.g1Wait;
  // 今夜のファイナルレースに申し込んでいるあいだは、次の1戦の代わりにその欄（D130）
  const lastMode = !done && v.lastEntry && !unseenCup;
  const lastInvite = !done && !lastMode && !unseenCup && c.stage === 'maiden' && v.todayFree;
  const unseenFixed = unseenCup ? v.cups[String(lastT.cup)]! : null;
  const main = unseenFixed
    ? `<button class="go dot" data-cup-watch>${unseenFixed.title === LAST_TITLE ? tr('ファイナルレースの結果を見る') : unseenFixed.cup !== undefined ? tr('KAMO CUP の結果を見る') : tr('G1 メインレースの結果を見る')}</button>`
    : done
      ? v.runId
        ? `<a class="go dot" href="/k/${v.runId}">${tr('引退カードを見る')}</a>`
        : `<button class="go dot" data-quiz>${tr('読み当てと引退カードへ')}</button>`
      : v.todayFree
        ? `<button class="go dot" data-run>${c.stage === 'kessho' && !careerV2(c) ? tr('G1 を走る（CPU）') : tr('{n}戦目を走る', { n: nextNo })}</button>`
        : `<div class="go dot off">${tr('今夜のレースを待っています')}</div>`;
  const champion = c.endReason === 'kanso';
  const st = streak(loadAlbum().days, date);
  // 引退の決まり（今のクラスのもの。D147）
  const outN = DAY_OUT_STREAK[c.stage] ?? 0;
  const streakNow = (() => {
    let n = 0;
    const same = (s: string) => (c.stage === 'junkessho' ? s === 'junkessho' || s === 'g2' : s === c.stage);
    for (let k = c.races.length - 1; k >= 0 && same(c.races[k]!.stage) && c.races[k]!.place >= DAY_OUT_PLACE; k--) n++;
    return n;
  })();
  const rule = done
    ? tr('今日のカモは引退しました。明日の0時に、新しい卵。')
    : c.stage === 'maiden'
      ? tr('未勝利戦は1着で L へ。7戦で勝てなければ引退（あと{n}戦）。', { n: Math.max(0, SEASON_RACES - c.races.length) })
      : c.stage === 'kessho'
        ? careerV2(c)
          ? v.g1Wait
            ? tr('今夜21時の KAMO CUP に出ます。それまでも G2・G3 を走れます（G1 の札は、KAMO CUP のあと）。衰えきるか、自分で引退させるまで走れます。')
            : tr('G1・G2・G3 から選んで走れます。衰えきるか、自分で引退させるまで走れます。')
          : v.g1Wait
            ? tr('G1 は今夜21時の一発勝負（人のカモが5羽そろえば10羽立ての KAMO CUP、少なければ8羽立ての G1 メインレース）。1着なら優勝、これが最後の1戦。')
            : tr('今夜の出走表のあとに G1 に上がったので、CPU の G1 をすぐ走れます。1着なら優勝、これが最後の1戦。')
        : careerV2(c)
          ? tr('4着以下が{n}回続くと引退（いま{m}回）。衰えきったら引退。いつでも自分で引退させられます。', { n: outN, m: streakNow })
          : tr('4着以下が{n}回続くと引退（いま{m}回）。1日10戦まで。', { n: outN, m: streakNow });
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${lang === 'en' ? `Today's duck · ${jpDay(v.week)}` : `${jpDay(v.week)}の今日のカモ`}</div>
    ${msg ? `<div class="frame small center err">${esc(msg)}</div>` : ''}
    ${done ? '' : goingBar(v.week)}
    <section class="frame season-box">
      <div class="season-duck">${duck(c.look, 0, DUCK_SCALE_CARD, champion ? 'joy' : 'run1')}<div><b class="dot">${esc(c.name)}</b> <span class="small muted">${tr(SEX_LABEL[sexOf(c.look)])}</span>
        <div><span class="tag${champion ? ' yellow' : ''}">${champion ? tr('優勝') : done ? trx(careerHead(c)) : tr(CLASS_LABEL[c.stage])}</span> <span class="small">${c.races.length}${tr('戦')}・${tr('賞金')} ${c.prize} pt</span></div>
        ${c.lineage ? `<div class="small lineage">${lineageLine(c.lineage)}</div>` : ''}${v.pedigree ? pedigreeHtml(c.name, v.pedigree) : ''}
        <div class="small">${tr('やる気')} ${motivationTag(c.motivation)}</div>${!done && c.stage !== 'kessho' ? ptsHtml(c, null) : ''}</div></div>
      ${stripHtml(c)}
      <div class="small muted">${rule}</div>
    </section>
    ${cupMode && !unseenCup ? `<div data-cup><div class="boot">…</div></div>${careerV2(c) ? `<div class="go-dock">${main}</div>` : ''}` : lastMode ? '<div data-last><div class="boot">…</div></div>' : `<div class="go-dock">${main}</div>`}
    ${!done && careerV2(c) && c.races.length > 0 && !unseenCup ? `<div class="btns one"><button class="btn dot" data-retire>${tr('引退させる')}</button></div>` : ''}
    ${lastInvite ? '<div data-last></div>' : ''}
    ${
      done
        ? `<section class="frame small rest-box"><h2>${champion ? tr('優勝おめでとう！ 今日はこのあと') : tr('今日はこのあと')}</h2><div>${tr('{name}のまま、人のカモと対戦できます（今日の順位には入りません）', { name: esc(c.name) })}</div><div data-stable></div>
      <div class="btns tight"><button class="btn yellow dot" data-duel-new>${tr('挑戦状を作る')}</button><button class="btn dot" data-live>${tr('いっせいレース')}</button><button class="btn dot" data-room-new>${tr('招待レースを作る')}</button><button class="btn dot" data-again>${tr('おかわり（練習の卵）')}</button></div><div data-duels></div></section>`
        : ''
    }
    ${done ? `<section class="frame small tomorrow"><h2>${tr('明日の予告')}</h2>${tr('明日の卵：')}<b>${tr(eggTeaser(nextDay(v.week), KEY))}</b><br>${tr('{name}を親にすると、得意を受け継ぎやすくなります', { name: esc(c.name) })}</section>` : ''}
    ${done ? '<div data-install></div>' : ''}
    <div data-tonight></div>
    ${done ? '' : `<section class="frame vs-box"><button class="btn dot vs-open" data-versus>${tr('対戦する（人のカモと）')}</button><div class="small muted" data-vs-wait></div><div data-duels></div></section>`}
    <div data-news></div>
    <div data-hall></div>
    <div data-titlebar></div>
    <button class="album-bar" data-album><span class="dot">${px('tamago', 1)}${tr('連続')} <b>${dayCount(st.count)}</b>${st.count > 0 && !st.playedToday ? tr('（今日で続く）') : ''}</span><span class="dot">${tr('カモ図鑑')} <b>${loadAlbum().seen.length}</b>/${LOOK_TOTAL}</span></button>
    ${!done && (cupMode || lastMode) ? `<div class="btns one"><button class="btn dot" data-again>${tr('おかわり（練習の卵）で遊ぶ')}</button></div>` : ''}
    <div class="btns nav-small"><button class="btn dot" data-week>${tr('今日の順位')}</button><button class="btn dot" data-final>${tr('今夜の予想レース')}</button><button class="btn dot" data-league>${tr('仲間')}</button><button class="btn dot" data-shop>${tr('お店')} <span data-pt>${wallet ? `${wallet.pt} pt` : ''}</span></button></div>`);
  app.querySelector('[data-run]')?.addEventListener('click', () => void startSeasonRace(), { once: true });
  app.querySelector('[data-retire]')?.addEventListener('click', () => confirmRetire(c));
  app.querySelector('[data-cup-watch]')?.addEventListener('click', () => watchCup(v), { once: true });
  if (cupMode && !unseenCup) void fillCup();
  if (lastMode || lastInvite) void fillLast();
  void fillTonight();
  fillInstall();
  app.querySelector('[data-quiz]')?.addEventListener('click', () => quizScreen(null, c.races[c.races.length - 1]?.place ?? LAST_PLACE_UNKNOWN), { once: true });
  app.querySelector('[data-week]')!.addEventListener('click', () => void weekScreen());
  app.querySelector('[data-final]')!.addEventListener('click', () => void finalScreen());
  app.querySelector('[data-again]')?.addEventListener('click', () => practiceEgg());
  app.querySelector('[data-league]')!.addEventListener('click', () => void leagueScreen());
  app.querySelector('[data-shop]')!.addEventListener('click', () => void shopScreen());
  app.querySelector('[data-album]')!.addEventListener('click', () => albumScreen());
  app.querySelector('[data-versus]')?.addEventListener('click', () => versusMenuScreen(), { once: true });
  void fillTitleBar();
  bindVsButtons();
  if (done) void fillStablePicker();
  void fillVsBox();
  void showHall();
  void showNews();
  void refreshWallet().then(() => {
    const el = app.querySelector('[data-pt]');
    if (el && wallet) el.textContent = `${wallet.pt} pt`;
  });
}

// ---------------------------------------------------------------- 毎晩21時の KAMO CUP（D125）

/** 今夜の自分の KAMO CUP（src/server/kamocup.ts の CupMine）。 */
interface CupEntry {
  lane: number;
  name: string;
  look: number;
  owner: string;
  me: boolean;
  places: number[];
  note?: string;
}
interface CupMine {
  date: string;
  kind: NightKind;
  heats: number;
  entrants: number;
  /** 出走表が決まった（20時30分を過ぎた。D147）。 */
  planned: boolean;
  heat: number | null;
  heatName: string | null;
  prepCloseAt: string;
  startAt: string;
  prepClosed: boolean;
  settled: boolean;
  prep: { training: Training; food: Food; tactic: Tactic } | null;
  field: CupEntry[];
  course: string;
  weather: Weather;
  /** 走らせたあとの自分の組（見たかどうかを、組の番号で覚えている）。 */
  result?: { id: number } | null;
}

/** 組の名前（本戦・2組…）。 */
const heatLabel = (heat: number): string => (heat === 0 ? tr('本戦') : tr('{n}組', { n: heat + 1 }));

/** 見た21時の G1 の結果（組の番号。端末に覚える）。 */
function cupSeen(id: number): boolean {
  try {
    return (JSON.parse(localStorage.getItem('kamo_cup_seen') ?? '[]') as unknown[]).includes(id);
  } catch {
    return true;
  }
}
/** 21時の G1 の結果を見たと覚える（端末に。古いものは捨てて30組まで）。 */
function markCupSeen(id: number): void {
  try {
    const list = (JSON.parse(localStorage.getItem('kamo_cup_seen') ?? '[]') as unknown[]).filter((x): x is number => typeof x === 'number');
    localStorage.setItem('kamo_cup_seen', JSON.stringify([...list, id].slice(-CUP_SEEN_MAX)));
  } catch {
    /* 覚えられなくても見られる */
  }
}

/** 21時の G1 の結果を、いつもの1戦と同じ流れで見る（レース → 結果 → 勝ち上がり・引退）。 */
function watchCup(v: SeasonView): void {
  const t = v.turns[v.turns.length - 1];
  const fixed = t?.cup !== undefined ? v.cups[String(t.cup)] : undefined;
  if (!t || !fixed) return void seasonHome(true);
  markCupSeen(t.cup!);
  const before = seasonCareer({ ...v, turns: v.turns.slice(0, -1) });
  career = before;
  turnLog = [...v.turns];
  rivalLog = { ...v.matches };
  const out = playTurn(before, KEY, t, true, [], fixed);
  const title = fixed.title === LAST_TITLE ? tr('ファイナルレース') : fixed.cup !== undefined ? `KAMO CUP ${heatLabel(fixed.cup)}` : tr('G1 メインレース');
  raceScreen(out.prep.field, out.result, {
    outcome: out,
    title,
    course: fixed.course,
    weather: fixed.weather,
    training: t.training,
    food: t.food,
    marks: [],
    bet: null,
    odds: null,
    crowd: null,
    feel: out.prep.feel,
    loveSection: out.prep.loveSection,
    motivation: out.prep.motivation,
    ...(t.tactic ? { tactic: t.tactic } : {}),
  });
}

/** 時刻（日本時間の「20:30」）。 */
function jstTime(iso: string): string {
  const d = new Date(Date.parse(iso) + JST_OFFSET_MS);
  // 英語の人は日本の外にいることが多いので、日本時間と書く（D139）
  return `${d.getUTCHours()}:${String(d.getUTCMinutes()).padStart(2, '0')}${lang === 'en' ? ' JST' : ''}`;
}

/** 今週の画面の、今夜の KAMO CUP の欄を読む。 */
async function fillCup(): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-cup]');
  if (!box) return;
  let m: CupMine | null = null;
  try {
    const res = await fetch('/api/kamo/cup', { credentials: 'same-origin' });
    if (res.ok) m = (await res.json()) as CupMine;
  } catch {
    m = null;
  }
  if (!app.contains(box)) return;
  if (!m) {
    box.innerHTML = `<div class="go-dock"><div class="go dot off">${tr('通信できませんでした')}</div></div>`;
    return;
  }
  renderCup(box, m);
}

/** 今夜の KAMO CUP の欄（出るか・組・出走表・コース・調教とエサと作戦・締切）。 */
function renderCup(box: HTMLElement, m: CupMine, msg = ''): void {
  const course = COURSES.find((x) => x.id === m.course) ?? COURSES[0]!;
  if (m.heat === null) {
    // 今夜の出走表のあとに G1 に上がった（D147）: その場で CPU の G1 を走る（今週の画面のいつもの1戦のボタン）
    box.innerHTML = enPunct(
      `<section class="frame small center cup-box"><h2>KAMO CUP</h2>${tr('今夜の出走表のあとに G1 に上がったので、CPU の G1 をすぐ走れます。')}</section>`,
    );
    return;
  }
  const title = m.kind === 'cup' ? (m.planned ? `KAMO CUP ${heatLabel(m.heat)}` : 'KAMO CUP') : tr('G1 メインレース');
  // 結果を見たあとの夜は、明日の案内（まだ見ていなければ、結果を見るボタン。D144 で直した: 見たあとも同じボタンが出ていた）
  if (m.settled && m.result && cupSeen(m.result.id)) {
    box.innerHTML = enPunct(
      `<section class="frame small center cup-box"><h2>KAMO CUP</h2>${tr('今夜の KAMO CUP は終わりました。明日の夜21時にまた出ます')}</section>`,
    );
    return;
  }
  if (m.settled) {
    box.innerHTML = `<div class="go-dock"><button class="go dot" data-cup-reload>${tr('今夜の結果が出ました')}</button></div>`;
    box.querySelector('[data-cup-reload]')!.addEventListener('click', () => void seasonHome(true), { once: true });
    return;
  }
  const sel: { training: Training | null; food: Food | null; tactic: Tactic | null } = {
    training: m.prep?.training ?? null,
    food: m.prep?.food ?? null,
    tactic: m.prep?.tactic ?? null,
  };
  const fieldHtml = `<table class="entries cup-field">${m.field.map((e) => `<tr class="${e.me ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td><td>${esc(e.name)}${e.me ? tr('<span class="tag yellow">あなた</span>') : ''}<div class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : starByName(e.name) ? tr('名物のカモ') : tr('CPU のカモ')}${placeCells(e.places)}</div>${e.note ? `<div class="form-note">${esc(trx(e.note))}</div>` : ''}</td></tr>`).join('')}</table>`;
  const head = `<h2>${px('kuma', 2)}${tr('今夜21時')}　${esc(title)}</h2>
    <div class="small">${!m.planned ? tr('今夜の出走表は{t}に決まります（今のところ G1 のカモ {n}羽。5羽そろえば KAMO CUP、少なければ G1 メインレース）。', { t: jstTime(m.prepCloseAt), n: m.entrants }) : m.kind === 'cup' ? (m.heats === 1 ? tr('10羽立ての KAMO CUP。人のカモが足りない枠は、前の夜までの G1 のカモと名物のカモで埋めます（今夜は本戦だけ）。') : tr('10羽立ての KAMO CUP。人のカモが足りない枠は、前の夜までの G1 のカモと名物のカモで埋めます（今夜は{h}組。いちばん上の組が本戦）。', { h: m.heats })) : tr('今夜の G1 は8羽立てのメインレース。人のカモに、前の夜までの G1 のカモと名物のカモ（足りなければ CPU）が加わります。人のカモが5羽そろう夜は、10羽立ての KAMO CUP になります。')}</div>
    <div class="cup-course"><b>${esc(tr(course.name))}</b> ${weatherTag(m.weather)}</div>${courseBar(course)}${fieldHtml}`;
  if (m.prepClosed) {
    const p = m.prep;
    box.innerHTML =
      enPunct(`<section class="frame cup-box">${head}<div class="small">${p ? `${tr('調教')} ${tr(TRAINING_LABEL[p.training])}・${tr('エサ')} ${tr(FOOD_LABEL[p.food])}・${tr('作戦')} ${tr(TACTIC_LABEL[p.tactic])}` : tr('おまかせで出走します')}</div></section>
      <div class="go-dock"><div class="go dot off">${tr('締め切りました。21時に発走します')}</div></div>`);
    return;
  }
  const chips = (kind: 'ct' | 'cf' | 'cc', items: readonly { id: string; label: string }[], now: string | null) =>
    `<div class="train">${items.map((x) => `<button class="chip" data-${kind}="${x.id}" aria-pressed="${now === x.id}">${esc(x.label)}</button>`).join('')}</div>`;
  box.innerHTML = enPunct(`<section class="frame cup-box">${head}
    <div class="cup-pick"><div class="small dot">${tr('調教')}</div>${chips(
      'ct',
      TRAININGS.map((t) => ({ id: t, label: tr(TRAINING_LABEL[t]) })),
      sel.training,
    )}
      <div class="small dot">${tr('エサ')}</div>${chips(
        'cf',
        FOODS.map((f) => ({ id: f, label: tr(FOOD_LABEL[f]) })),
        sel.food,
      )}
      <div class="small dot">${tr('作戦')}</div>${chips(
        'cc',
        TACTICS.map((t) => ({ id: t, label: tr(TACTIC_LABEL[t]) })),
        sel.tactic,
      )}</div>
    <div class="small muted">${m.prep ? tr('決めました。{t}まで変えられます', { t: jstTime(m.prepCloseAt) }) : tr('{t}までに決めます。決めなければ、おまかせ（コースのいちばん長い区間を調教）で出走します', { t: jstTime(m.prepCloseAt) })}</div>
    <div class="small err" data-cup-err>${esc(msg)}</div></section>
    <div class="go-dock"><button class="go dot" data-cup-go disabled>${m.prep ? tr('決めなおす') : tr('これで出走する')}</button></div>`);
  const go = box.querySelector<HTMLButtonElement>('[data-cup-go]')!;
  const refresh = () => (go.disabled = !(sel.training && sel.food && sel.tactic));
  const bind = (attr: 'ct' | 'cf' | 'cc', set: (v: string) => void) =>
    box.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) =>
      b.addEventListener('click', () => {
        set(b.dataset[attr]!);
        box.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sfx('tap');
        refresh();
      }),
    );
  bind('ct', (v) => (sel.training = v as Training));
  bind('cf', (v) => (sel.food = v as Food));
  bind('cc', (v) => (sel.tactic = v as Tactic));
  refresh();
  go.addEventListener('click', async () => {
    if (go.disabled) return;
    go.disabled = true;
    try {
      const res = await fetch('/api/kamo/cup/prep', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(sel),
      });
      const r = (await res.json()) as CupMine & { error?: unknown };
      if (res.ok) {
        renderCup(box, r);
        return;
      }
      renderCup(box, m, typeof r.error === 'string' ? trx(r.error) : tr('うまくいきませんでした'));
    } catch {
      renderCup(box, m, tr('通信できませんでした'));
    }
  });
}

// ---------------------------------------------------------------- 今夜の番組（D141。人数と、カレンダーに入れる）

/** 今週の画面の「今夜の番組」: 21時のレースに出る人のカモの数・21時15分のファイナルレースの申し込みの数・カレンダーに入れるボタン。 */
async function fillTonight(): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-tonight]');
  if (!box) return;
  let cup: { kind: NightKind; entrants: number; heats: number } | null = null;
  let last: { entrants: number; open: boolean } | null = null;
  try {
    const [a, b] = await Promise.all([fetch('/api/kamo/cup', { credentials: 'same-origin' }), fetch('/api/kamo/last/race', { credentials: 'same-origin' })]);
    if (a.ok) cup = (await a.json()) as { kind: NightKind; entrants: number; heats: number };
    if (b.ok) last = (await b.json()) as { entrants: number; open: boolean };
  } catch {
    /* 番組が読めなくても、カレンダーのボタンは出す */
  }
  if (!app.contains(box)) return;
  const main = !cup
    ? ''
    : cup.kind === 'cup'
      ? tr('KAMO CUP（人のカモ {n}羽・{h}組）', { n: cup.entrants, h: cup.heats })
      : cup.kind === 'main'
        ? tr('G1 メインレース（人のカモ {n}羽）', { n: cup.entrants })
        : tr('みんなのカモのレース');
  const fin = !last
    ? ''
    : last.open
      ? last.entrants
        ? tr('ファイナルレース（人のカモ {n}羽）', { n: last.entrants })
        : tr('ファイナルレース（未勝利のカモたち）')
      : tr('ファイナルレース（今のところ申し込み {n}羽）', { n: last.entrants });
  box.innerHTML = enPunct(`<section class="frame small tonight"><h2>${tr('今夜の番組')}</h2>
    ${main ? `<div class="tn-row"><b class="dot">21:00</b>${esc(main)}</div>` : ''}${fin ? `<div class="tn-row"><b class="dot">21:15</b>${esc(fin)}</div>` : ''}
    <div class="btns tight"><button class="btn dot" data-tn-final>${tr('予想する')}</button><button class="btn dot" data-ics>${tr('カレンダーへ')}</button></div>
    <div class="small muted">${tr('毎晩20時20分のお知らせを、スマホのカレンダーに入れます（毎日くり返し）')}</div><div data-push-row></div></section>`);
  box.querySelector('[data-tn-final]')!.addEventListener('click', () => void finalScreen());
  void fillPush(box.querySelector<HTMLElement>('[data-push-row]')!);
  box.querySelector('[data-ics]')!.addEventListener('click', () => {
    sfx('tap');
    downloadIcs();
  });
}

/** 今夜の番組の、毎晩20時20分ごろの通知の行（D148。使えないブラウザでは出さない）。 */
async function fillPush(row: HTMLElement, state?: PushState, msg = ''): Promise<void> {
  const st = state ?? (await pushState(lang));
  if (!app.contains(row)) return;
  const note = msg ? `<div class="small err">${esc(msg)}</div>` : '';
  row.innerHTML = enPunct(
    st === 'off'
      ? `<div class="btns one"><button class="btn yellow dot" data-push-on>${tr('20時20分に通知を受け取る')}</button></div>${note}`
      : st === 'on'
        ? `<div class="small push-on">${px('kuma', 1)}${tr('毎晩20時20分ごろ、この端末に通知します')}</div><div class="btns one"><button class="btn dot" data-push-off>${tr('通知をやめる')}</button></div>${note}`
        : st === 'need-install'
          ? `<div class="small muted">${tr('ホーム画面に置くと、20時20分の通知も受け取れます（共有ボタン →「ホーム画面に追加」）')}</div>`
          : st === 'denied'
            ? `<div class="small muted">${tr('通知はブラウザの設定で止められています。受け取るときは、ブラウザの設定でこのサイトの通知を許可してください')}</div>`
            : '',
  );
  row.querySelector('[data-push-on]')?.addEventListener(
    'click',
    async (e) => {
      (e.currentTarget as HTMLButtonElement).disabled = true;
      sfx('tap');
      try {
        await fillPush(row, await pushOn(lang));
      } catch {
        await fillPush(row, 'off', tr('うまくいきませんでした'));
      }
    },
    { once: true },
  );
  row.querySelector('[data-push-off]')?.addEventListener(
    'click',
    async (e) => {
      (e.currentTarget as HTMLButtonElement).disabled = true;
      sfx('tap');
      await fillPush(row, await pushOff().catch((): PushState => 'on'));
    },
    { once: true },
  );
}

/** ホーム画面に置く案内（D148）。引退のあとの今日のカモの画面に1つ。置けない・置いた・あとでにした端末では出さない。 */
function fillInstall(): void {
  const box = app.querySelector<HTMLElement>('[data-install]');
  if (!box) return;
  const way = installWay();
  // 合図が遅れて来たら、そのとき出す
  whenInstallable(() => {
    if (app.contains(box) && !box.innerHTML) fillInstall();
  });
  if (!way) {
    box.replaceChildren();
    return;
  }
  box.innerHTML =
    enPunct(`<section class="frame small install-box"><div class="install-head">${duck(INSTALL_DUCK_LOOK, 0, 2, 'joy')}<h2>${tr('ホーム画面に置く')}</h2></div>
    <div>${tr('アプリのように1回で開けます。20時20分の通知も受け取れます。')}</div>
    ${way === 'ios' ? `<div class="small install-how">${tr(isIos() && /ipad/i.test(navigator.userAgent) ? '画面の上の共有ボタン → 「ホーム画面に追加」' : '画面の下の共有ボタン → 「ホーム画面に追加」')}</div>` : ''}
    <div class="btns tight">${way === 'prompt' ? `<button class="btn yellow dot" data-install-go>${tr('置く')}</button>` : ''}<button class="btn dot" data-install-later>${tr('あとで')}</button></div></section>`);
  box.querySelector('[data-install-go]')?.addEventListener(
    'click',
    async () => {
      sfx('tap');
      await promptInstall().catch(() => false);
      box.replaceChildren();
    },
    { once: true },
  );
  box.querySelector('[data-install-later]')?.addEventListener(
    'click',
    () => {
      chooseLater();
      box.replaceChildren();
    },
    { once: true },
  );
}

/** 毎晩20時30分（日本時間）のお知らせを、カレンダーのファイル（.ics）にして渡す。サーバーは使わない（月額を増やさない）。 */
function downloadIcs(): void {
  const now = new Date();
  const stamp = now
    .toISOString()
    .replace(/[-:]/g, '')
    .replace(/\.\d+Z$/, 'Z');
  const day = new Date(now.getTime() + JST_OFFSET_MS).toISOString().slice(0, ISO_DATE_LEN).replace(/-/g, '');
  const url = `${location.origin}/duck.html`;
  const lines = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    'PRODID:-//KAMO CUP//JP',
    'CALSCALE:GREGORIAN',
    'BEGIN:VTIMEZONE',
    'TZID:Asia/Tokyo',
    'BEGIN:STANDARD',
    'DTSTART:19700101T000000',
    'TZOFFSETFROM:+0900',
    'TZOFFSETTO:+0900',
    'TZNAME:JST',
    'END:STANDARD',
    'END:VTIMEZONE',
    'BEGIN:VEVENT',
    `UID:kamo-cup-night-${stamp}@kamo-cup`,
    `DTSTAMP:${stamp}`,
    `DTSTART;TZID=Asia/Tokyo:${day}T202000`,
    'DURATION:PT30M',
    'RRULE:FREQ=DAILY',
    `SUMMARY:${lang === 'en' ? 'KAMO CUP tonight (21:00 / 21:15 JST)' : 'KAMO CUP 今夜のレース（21時・21時15分）'}`,
    `DESCRIPTION:${lang === 'en' ? "Set your G1 plan by 20:30 and pick tonight's winners. " : '20時30分までに G1 の調教を決めて、今夜の予想を。'}${url}`,
    `URL:${url}`,
    'BEGIN:VALARM',
    'ACTION:DISPLAY',
    'DESCRIPTION:KAMO CUP',
    'TRIGGER:PT0M',
    'END:VALARM',
    'END:VEVENT',
    'END:VCALENDAR',
  ];
  const blob = new Blob([lines.join('\r\n') + '\r\n'], { type: 'text/calendar;charset=utf-8' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'kamo-cup.ics';
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, ICS_REVOKE_DELAY_MS);
}

// ---------------------------------------------------------------- 一緒に見る部屋（D143。配信でネタバレしない）

/** 一緒に見る部屋の様子（src/server/kamowatch.ts の WatchView）。 */
interface WatchView {
  code: string;
  date: string;
  race: 'main' | 'last';
  delay: number;
  host: boolean;
  ready: boolean;
  startedAt: string | null;
  now: string;
  heat: { field: Entrant[]; seed: number; course: string; weather: Weather; order: number[] } | null;
  finalSeed: number | null;
  title: string | null;
}

/** 一緒に見る部屋のリンク（配信のコメント欄に貼る）。 */
const watchUrl = (code: string) => `${location.origin}/duck.html?watch=${code}`;

/** 予想の画面の下の「一緒に見る部屋を作る」。 */
function watchNewButton(race: 'main' | 'last'): string {
  return `<div class="btns one watch-new"><button class="btn dot" data-watch-new="${race}">${tr('配信で一緒に見る部屋を作る')}</button></div>`;
}
/** 「一緒に見る部屋を作る」を押したら部屋を作って入る。作れなければボタンに理由を出す。 */
function bindWatchNew(): void {
  app.querySelector<HTMLButtonElement>('[data-watch-new]')?.addEventListener(
    'click',
    async (ev) => {
      const b = ev.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        const v = await api<WatchView>('/api/kamo/watch', { race: b.dataset.watchNew });
        watchScreen(v.code);
      } catch (e) {
        b.disabled = false;
        b.textContent = (e as Error).message;
      }
    },
    { once: true },
  );
}

/** 一緒に見る部屋（作った人はリンク・遅らせる秒数・スタート。見る人はスタートを待つ）。 */
function watchScreen(code: string): void {
  let v: WatchView | null = null;
  let played = false;
  let timer = 0;
  mount(`<div role="heading" aria-level="1" class="res-head dot">${tr('一緒に見る部屋')}</div><div data-watch><div class="boot">…</div></div>`);
  const box = app.querySelector<HTMLElement>('[data-watch]')!;
  const render = () => {
    if (!v || !app.contains(box)) return;
    const raceName = v.race === 'last' ? tr('21:15 ファイナルレース') : tr('21:00 メインレース');
    const head = `<section class="frame small center"><b>${esc(raceName)}</b>${v.title && v.title !== 'ファイナルレース' && v.title !== 'メインレース' ? `<br>${esc(trx(v.title))}` : ''}<br>${jpDay(v.date)}</section>`;
    if (v.startedAt) {
      const startAt = Date.parse(v.startedAt) + (v.host ? 0 : v.delay * SECOND_MS);
      const left = Math.ceil((startAt - (Date.now() + skew)) / SECOND_MS);
      box.innerHTML = enPunct(
        `${head}<section class="frame center"><div class="dot watch-count">${left > 0 ? tr('あと {n} 秒で発走', { n: left }) : tr('発走！')}</div></section>`,
      );
      if (left <= 0 && !played) play();
      return;
    }
    box.innerHTML = enPunct(`${head}
      ${
        v.host
          ? `<section class="frame small"><h2>${tr('この部屋のリンク（コメント欄に貼る）')}</h2><div class="share-url dot">${esc(watchUrl(v.code))}</div>
        <div class="btns tight"><button class="btn dot" data-watch-copy>${tr('リンクをコピー')}</button></div>
        <div class="small">${tr('配信の遅れに合わせて、見る人の画面を遅らせる')}</div>
        <div class="train">${Object.values(WATCH_DELAY_SEC)
          .map((d) => `<button class="chip" data-watch-delay="${d}" aria-pressed="${v!.delay === d}">${d ? tr('{n}秒', { n: d }) : tr('遅らせない')}</button>`)
          .join('')}</div></section>
        <div class="go-dock"><button class="go dot" data-watch-start ${v.ready ? '' : 'disabled'}>${v.ready ? tr('スタート（全員で見る）') : tr('締切のあと、レースが走ってから押せます')}</button></div>`
          : `<section class="frame small center">${tr('配信者がスタートを押すと、全員で同時にレースを見られます。この部屋では、スタートまで結果は出ません。')}${v.delay ? `<br>${tr('配信に合わせて {n} 秒遅れて始まります', { n: v.delay })}` : ''}</section>
        <div class="go-dock"><div class="go dot off">${tr('スタートを待っています…')}</div></div>`
      }
      <div class="small center muted">${tr('ほかの画面で結果を先に見ないでね')}</div>`);
    box.querySelector('[data-watch-copy]')?.addEventListener('click', () => {
      void webShare()
        .clipboard?.writeText(watchUrl(v!.code))
        .catch(() => undefined);
      sfx('tap');
    });
    box.querySelectorAll<HTMLButtonElement>('[data-watch-delay]').forEach((b) =>
      b.addEventListener('click', async () => {
        try {
          v = await api<WatchView>(`/api/kamo/watch/${code}/delay`, { delay: Number(b.dataset.watchDelay) });
          render();
        } catch {
          /* 次の読み直しで戻る */
        }
      }),
    );
    box.querySelector<HTMLButtonElement>('[data-watch-start]')?.addEventListener(
      'click',
      async (ev) => {
        (ev.currentTarget as HTMLButtonElement).disabled = true;
        try {
          v = await api<WatchView>(`/api/kamo/watch/${code}/start`, {});
          render();
        } catch {
          /* 次の読み直しで戻る */
        }
      },
      { once: true },
    );
  };
  /** 画面の時計とサーバーの時計のずれ（全員が同じ時刻に始めるため）。 */
  let skew = 0;
  const poll = async () => {
    if (!app.contains(box) || played) return;
    try {
      const res = await fetch(`/api/kamo/watch/${code}`, { credentials: 'same-origin' });
      if (res.ok) {
        v = (await res.json()) as WatchView;
        skew = Date.parse(v.now) - Date.now();
      } else if (!v) {
        box.innerHTML = `<section class="frame small center">${tr('その部屋は見つかりません')}</section>`;
        return;
      }
    } catch {
      /* 通信できなければ、次にもう一度 */
    }
    render();
    timer = window.setTimeout(() => void poll(), v?.startedAt ? WATCH_POLL_STARTED_MS : WATCH_POLL_WAIT_MS);
  };
  const play = () => {
    if (!v || played) return;
    played = true;
    window.clearTimeout(timer);
    const back = () => watchScreen(code);
    if (v.heat) {
      const course = COURSES.find((x) => x.id === v!.heat!.course) ?? COURSES[0]!;
      const field = v.heat.field.map((e) => ({ ...e, isPlayer: false }));
      raceScreen(field, simulateRace(field, v.heat.seed, course, v.heat.weather, true), {
        title: trx(v.title ?? ''),
        course,
        weather: v.heat.weather,
        training: null,
        food: null,
        marks: [],
        bet: null,
        odds: null,
        crowd: null,
        onDone: back,
      });
    } else if (v.finalSeed !== null) {
      const { field, option } = dailyFinal(v.date);
      raceScreen(field, simulateRace(field, v.finalSeed, option.course, option.weather, true), {
        title: tr('みんなのカモのレース'),
        course: option.course,
        weather: option.weather,
        training: null,
        food: null,
        marks: [],
        bet: null,
        odds: null,
        crowd: null,
        onDone: back,
      });
    }
  };
  void poll();
}

// ---------------------------------------------------------------- おかわりの組（D145。G1 に上がったおかわりのカモが、今夜21時の G1 に出る）

/** 今夜の自分のおかわりの組（src/server/kamoextra.ts の ExtraMine）。 */
interface ExtraMine {
  date: string;
  entered: boolean;
  eggNo: number | null;
  prep: { training: Training; food: Food; tactic: Tactic } | null;
  closeAt: string;
  startAt: string;
  closed: boolean;
  settled: boolean;
  course: string;
  weather: Weather;
  heatId: number | null;
  fixed: FixedRace | null;
}

/** おかわりの組の1戦（番号 → 自分から見た組）。続きの保存と再現に使う。 */
let practiceCups: Record<string, FixedRace> = {};

/** 今夜の自分のおかわりの組をサーバーに聞く（つながらなければ null）。 */
async function fetchExtra(): Promise<ExtraMine | null> {
  try {
    const res = await fetch('/api/kamo/extra', { credentials: 'same-origin' });
    return res.ok ? ((await res.json()) as ExtraMine) : null;
  } catch {
    return null;
  }
}

/** 出走前（おかわりの G1）の上の「今夜21時の G1 に出る」（締切の前で、まだ申し込んでいないとき）。 */
async function fillExtraOffer(): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-extra-offer]');
  if (!box) return;
  const m = await fetchExtra();
  if (!m || !app.contains(box) || m.closed) return;
  if (m.entered) {
    box.innerHTML = enPunct(
      `<section class="frame small extra-offer"><b>${tr('今夜21時の G1（おかわりの組）に申し込んでいます')}</b><div class="btns tight"><button class="btn dot" data-extra-wait>${tr('申し込みを見る')}</button></div></section>`,
    );
    box.querySelector('[data-extra-wait]')!.addEventListener('click', () => void extraWaitScreen(), { once: true });
    return;
  }
  box.innerHTML = enPunct(`<section class="frame small extra-offer"><h2>${px('kuma', 2)}${tr('今夜21時の G1 に出る？')}</h2>
    <div>${tr('おかわりのカモも、今夜21時の G1（おかわりの組）に出られます。人のカモと走ります（今日の卵の KAMO CUP とは別の組。順位には入りません）。申し込みは{t}まで。', { t: jstTime(m.closeAt) })}</div>
    <div class="btns tight"><button class="btn yellow dot" data-extra-open>${tr('今夜の G1 に出る')}</button></div>
    <div class="small muted">${tr('申し込まなければ、下でいつもどおり CPU の G1 をすぐ走れます')}</div></section>`);
  box.querySelector('[data-extra-open]')!.addEventListener('click', () => extraEntryScreen(m), { once: true });
}

/** おかわりの組に申し込む（調教・エサ・作戦を選ぶ）。 */
function extraEntryScreen(m: ExtraMine, msg = ''): void {
  const c = career!;
  const course = COURSES.find((x) => x.id === m.course) ?? COURSES[0]!;
  const sel: { training: Training | null; food: Food | null; tactic: Tactic | null } = {
    training: m.prep?.training ?? null,
    food: m.prep?.food ?? null,
    tactic: m.prep?.tactic ?? null,
  };
  const chips = (kind: 'xt' | 'xf' | 'xc', items: readonly { id: string; label: string }[], now: string | null) =>
    `<div class="train">${items.map((x) => `<button class="chip" data-${kind}="${x.id}" aria-pressed="${now === x.id}">${esc(x.label)}</button>`).join('')}</div>`;
  mount(
    enPunct(`<div role="heading" aria-level="1" class="res-head dot">${tr('今夜21時の G1（おかわりの組）')}</div>
    <section class="frame cup-box"><h2>${duck(c.look, 0, 2)}${esc(c.name)}</h2>
      <div class="cup-course"><b>${esc(tr(course.name))}</b> ${weatherTag(m.weather)}</div>${courseBar(course)}
      <div class="cup-pick"><div class="small dot">${tr('調教')}</div>${chips(
        'xt',
        TRAININGS.map((t) => ({ id: t, label: tr(TRAINING_LABEL[t]) })),
        sel.training,
      )}
        <div class="small dot">${tr('エサ')}</div>${chips(
          'xf',
          FOODS.map((f) => ({ id: f, label: tr(FOOD_LABEL[f]) })),
          sel.food,
        )}
        <div class="small dot">${tr('作戦')}</div>${chips(
          'xc',
          TACTICS.map((t) => ({ id: t, label: tr(TACTIC_LABEL[t]) })),
          sel.tactic,
        )}</div>
      <div class="small muted">${tr('{t}まで変えられます。21時を過ぎたら、この卵の続きから結果を見られます', { t: jstTime(m.closeAt) })}</div>
      <div class="small err">${esc(msg)}</div></section>
    <div class="go-dock"><button class="go dot" data-x-go disabled>${tr('これで申し込む')}</button></div>
    <div class="btns one"><button class="btn dot" data-x-back>${tr('やめて、CPU の G1 を走る')}</button></div>`),
  );
  const go = app.querySelector<HTMLButtonElement>('[data-x-go]')!;
  const refresh = () => (go.disabled = !(sel.training && sel.food && sel.tactic));
  const bind = (attr: 'xt' | 'xf' | 'xc', set: (v: string) => void) =>
    app.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) =>
      b.addEventListener('click', () => {
        set(b.dataset[attr]!);
        app.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sfx('tap');
        refresh();
      }),
    );
  bind('xt', (v) => (sel.training = v as Training));
  bind('xf', (v) => (sel.food = v as Food));
  bind('xc', (v) => (sel.tactic = v as Tactic));
  refresh();
  app.querySelector('[data-x-back]')!.addEventListener('click', () => paddock(), { once: true });
  go.addEventListener('click', async () => {
    if (go.disabled) return;
    go.disabled = true;
    try {
      await api<ExtraMine>('/api/kamo/extra/entry', { eggNo: c.eggNo, name: c.name, turns: turnLog, ...sel });
      saveProgress();
      void extraWaitScreen();
    } catch (e) {
      extraEntryScreen(m, (e as Error).message);
    }
  });
}

/** おかわりの組を待つ（21時を過ぎたら、結果を見る）。 */
async function extraWaitScreen(): Promise<void> {
  mount('<div class="boot">…</div>');
  const m = await fetchExtra();
  const c = career;
  if (!m || !c) return goHome();
  if (m.settled && m.fixed && m.heatId !== null && m.prep) {
    mount(
      enPunct(`<div role="heading" aria-level="1" class="res-head dot">${tr('今夜21時の G1（おかわりの組）')}</div>
      <section class="frame small center">${duck(c.look, 0, DUCK_SCALE_SMALL)}<br>${esc(c.name)}${tr('のレースが終わりました')}</section>
      <div class="go-dock"><button class="go dot" data-x-watch>${tr('結果を見る')}</button></div>`),
    );
    app.querySelector('[data-x-watch]')!.addEventListener(
      'click',
      () => {
        const t: TurnChoice = { option: 0, training: m.prep!.training, food: m.prep!.food, tactic: m.prep!.tactic, cup: m.heatId! };
        practiceCups[String(m.heatId)] = m.fixed!;
        const before = c;
        const out = playTurn(before, KEY, t, true, [], m.fixed!);
        turnLog.push(t);
        raceScreen(out.prep.field, out.result, {
          outcome: out,
          title: tr('G1（おかわりの組）'),
          course: m.fixed!.course,
          weather: m.fixed!.weather,
          training: t.training,
          food: t.food,
          marks: [],
          bet: null,
          odds: null,
          crowd: null,
          feel: out.prep.feel,
          loveSection: out.prep.loveSection,
          motivation: out.prep.motivation,
          tactic: t.tactic!,
        });
      },
      { once: true },
    );
    return;
  }
  if (!m.entered) {
    paddock();
    return;
  }
  mount(
    enPunct(`<div role="heading" aria-level="1" class="res-head dot">${tr('今夜21時の G1（おかわりの組）')}</div>
    <section class="frame small center">${duck(c.look, 0, DUCK_SCALE_SMALL)}<br>${tr('{name}は、今夜{t}の G1 に出走します。21時を過ぎたら、おかわりの卵の続きから結果を見られます。', { name: esc(c.name), t: jstTime(m.startAt) })}</section>
    ${m.closed ? `<div class="go-dock"><div class="go dot off">${tr('締め切りました。21時に発走します')}</div></div>` : `<div class="btns one"><button class="btn dot" data-x-cancel>${tr('申し込みをやめる（CPU の G1 を走る）')}</button></div>`}
    <div class="btns one"><button class="btn dot" data-x-home>${tr('はじめの画面へ')}</button></div>`),
  );
  app.querySelector('[data-x-cancel]')?.addEventListener(
    'click',
    async () => {
      try {
        await api<ExtraMine>('/api/kamo/extra/cancel', {});
      } catch {
        /* 締切のあとなど。待つ画面に戻る */
      }
      void extraWaitScreen();
    },
    { once: true },
  );
  app.querySelector('[data-x-home]')!.addEventListener('click', () => void goHome(), { once: true });
}

// ---------------------------------------------------------------- 毎晩21時15分のファイナルレース（D130）

/** 今夜の自分のファイナルレース（src/server/kamolast.ts の LastMine）。 */
interface LastMine {
  date: string;
  canEnter: boolean;
  why: string | null;
  entered: boolean;
  prep: { training: Training; food: Food } | null;
  entrants: number;
  closeAt: string;
  startAt: string;
  closed: boolean;
  settled: boolean;
  heats: number;
  heat: number | null;
  heatName: string | null;
  field: CupEntry[];
  course: string;
  weather: Weather;
}

/** 今日のカモの画面の、今夜のファイナルレースの欄を読む（申し込んでいれば次の1戦の代わり、まだなら誘いの欄）。 */
async function fillLast(): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-last]');
  if (!box) return;
  let m: LastMine | null = null;
  try {
    const res = await fetch('/api/kamo/last', { credentials: 'same-origin' });
    if (res.ok) m = (await res.json()) as LastMine;
  } catch {
    m = null;
  }
  if (!app.contains(box)) return;
  if (!m) {
    box.innerHTML = season?.lastEntry ? `<div class="go-dock"><div class="go dot off">${tr('通信できませんでした')}</div></div>` : '';
    return;
  }
  renderLast(box, m, false);
}

/**
 * ファイナルレースの欄。
 * @param open 誘いの欄で「出る」を押して、調教とエサを選んでいるところ
 */
function renderLast(box: HTMLElement, m: LastMine, open: boolean, msg = ''): void {
  const course = COURSES.find((x) => x.id === m.course) ?? COURSES[0]!;
  if (m.entered && m.settled) {
    box.innerHTML = `<div class="go-dock"><button class="go dot" data-last-reload>${tr('今夜の結果が出ました')}</button></div>`;
    box.querySelector('[data-last-reload]')!.addEventListener('click', () => void seasonHome(true), { once: true });
    return;
  }
  // 申し込んでいなくて、出られない（未勝利でない・7戦走った・締切を過ぎた）なら、欄を出さない
  if (!m.entered && !m.canEnter) {
    box.replaceChildren();
    return;
  }
  const head = `<h2>${px('kuma', 2)}${tr('今夜{t}', { t: jstTime(m.startAt) })}　${esc(m.heatName ? trx(m.heatName) : tr('ファイナルレース'))}</h2>
    <div class="small">${tr('未勝利のカモだけが出る、人どうしの夜のしめのレース。<b>1着なら L をとばして重賞へ</b>。負けたら、いつもの未勝利戦の負けと同じです。')}</div>
    <div class="cup-course"><b>${esc(tr(course.name))}</b> ${weatherTag(m.weather)}</div>${courseBar(course)}`;
  // まだ申し込んでいない: 誘い（押すと、調教とエサを選ぶ）
  if (!m.entered && !open) {
    box.innerHTML = enPunct(`<section class="frame last-box">${head}
      <div class="small muted">${tr('出ると、21時15分の結果が出るまで、次の1戦は走れません（{t}まではやめられます）。', { t: jstTime(m.closeAt) })}${m.entrants > 0 ? `<br>${tr('今のところ{n}羽が申し込んでいます', { n: m.entrants })}` : ''}</div>
      <div class="btns one"><button class="btn yellow dot" data-last-open>${tr('ファイナルレースに出る')}</button></div></section>`);
    box.querySelector('[data-last-open]')!.addEventListener(
      'click',
      () => {
        sfx('tap');
        renderLast(box, m, true);
      },
      { once: true },
    );
    return;
  }
  // 締切のあと: 出走表
  if (m.closed) {
    const p = m.prep;
    const fieldHtml = `<table class="entries cup-field">${m.field.map((e) => `<tr class="${e.me ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td><td>${esc(e.name)}${e.me ? tr('<span class="tag yellow">あなた</span>') : ''}<div class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : starByName(e.name) ? tr('名物のカモ') : tr('CPU のカモ')}${placeCells(e.places)}</div>${e.note ? `<div class="form-note">${esc(trx(e.note))}</div>` : ''}</td></tr>`).join('')}</table>`;
    box.innerHTML =
      enPunct(`<section class="frame last-box">${head}${fieldHtml}<div class="small">${p ? `${tr('調教')} ${tr(TRAINING_LABEL[p.training])}・${tr('エサ')} ${tr(FOOD_LABEL[p.food])}` : ''}${m.heats > 1 ? `<br>${tr('今夜は{h}組。どの組も1着なら重賞へ', { h: m.heats })}` : ''}</div></section>
      <div class="go-dock"><div class="go dot off">${tr('締め切りました。{t}に発走します', { t: jstTime(m.startAt) })}</div></div>`);
    return;
  }
  // 調教とエサを選ぶ（申し込み・決めなおし・やめる）
  const sel: { training: Training | null; food: Food | null } = { training: m.prep?.training ?? null, food: m.prep?.food ?? null };
  const chips = (kind: 'lt' | 'lf', items: readonly { id: string; label: string }[], now: string | null) =>
    `<div class="train">${items.map((x) => `<button class="chip" data-${kind}="${x.id}" aria-pressed="${now === x.id}">${esc(x.label)}</button>`).join('')}</div>`;
  box.innerHTML = enPunct(`<section class="frame last-box">${head}
    <div class="cup-pick"><div class="small dot">${tr('調教')}</div>${chips(
      'lt',
      TRAININGS.map((t) => ({ id: t, label: tr(TRAINING_LABEL[t]) })),
      sel.training,
    )}
      <div class="small dot">${tr('エサ')}</div>${chips(
        'lf',
        FOODS.map((f) => ({ id: f, label: tr(FOOD_LABEL[f]) })),
        sel.food,
      )}</div>
    <div class="small muted">${m.entered ? tr('申し込みました。{t}まで変えられます', { t: jstTime(m.closeAt) }) : tr('出ると、結果が出るまで次の1戦は走れません（{t}まではやめられます）', { t: jstTime(m.closeAt) })}${m.entrants > 0 ? `<br>${tr('今のところ{n}羽が申し込んでいます', { n: m.entrants })}` : ''}</div>
    <div class="small err">${esc(msg)}</div>
    ${m.entered ? `<div class="btns one"><button class="btn dot" data-last-cancel>${tr('申し込みをやめる')}</button></div>` : ''}</section>
    <div class="go-dock"><button class="go dot" data-last-go disabled>${m.entered ? tr('決めなおす') : tr('これで申し込む')}</button></div>`);
  const go = box.querySelector<HTMLButtonElement>('[data-last-go]')!;
  const refresh = () => (go.disabled = !(sel.training && sel.food));
  const bind = (attr: 'lt' | 'lf', set: (v: string) => void) =>
    box.querySelectorAll<HTMLButtonElement>(`[data-${attr}]`).forEach((b) =>
      b.addEventListener('click', () => {
        set(b.dataset[attr]!);
        box.querySelectorAll(`[data-${attr}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sfx('tap');
        refresh();
      }),
    );
  bind('lt', (v) => (sel.training = v as Training));
  bind('lf', (v) => (sel.food = v as Food));
  refresh();
  /** 送って、今日のカモの画面を読み直す（申し込むと次の1戦が止まり、やめると戻るので）。 */
  const send = async (path: string, body: unknown): Promise<void> => {
    try {
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const r = (await res.json()) as LastMine & { error?: unknown };
      if (!res.ok) {
        renderLast(box, m, open, typeof r.error === 'string' ? trx(r.error) : tr('うまくいきませんでした'));
        return;
      }
      sfx('tap');
      await seasonHome(true);
    } catch {
      renderLast(box, m, open, tr('通信できませんでした'));
    }
  };
  go.addEventListener('click', () => {
    if (go.disabled) return;
    go.disabled = true;
    void send('/api/kamo/last/entry', sel);
  });
  box.querySelector('[data-last-cancel]')?.addEventListener('click', () => void send('/api/kamo/last/cancel', {}), { once: true });
}

/** いまのカモの手順の記録（引退のとき、サーバーに送って再現してもらう）。 */
let turnLog: TurnChoice[] = [];
/** 読み当ての答え（同じく送る）。 */
let quizLog: QuizAnswer | null = null;
let stop: (() => void) | null = null;

/** 遊んでいる途中のカモ（手順だけを残す。開き直したら、同じ手順で再現して続きから）。 */
interface Progress {
  date: string;
  eggNo: number;
  key: string;
  name: string;
  turns: TurnChoice[];
  /** 自動マッチングの番号 → 相手。 */
  rivals?: Record<string, Rival[]>;
  /** おかわりの卵で使った道具。 */
  items?: ItemId[];
  /** おかわりの組の1戦（番号 → 自分から見た組。D145）。 */
  cups?: Record<string, FixedRace>;
}

/**
 * 引退カードのシェアの文（D203。持ち主の「文言がいまいち」）。1行目は日付と名前、2行目はどんな一生だったか（勝ったレースと、どこまで行ったか）、
 * 3行目は戦数・勝ち数と今日の珍しさ。着順の並び（6-6-4-1…）はカードの絵に任せて、文には書かない。
 */
function shareLines(o: {
  day: string;
  name: string;
  head: string;
  tag: string | null;
  win: string | null;
  races: number;
  wins: number;
  topPercent: number;
  title: string;
  myTitle: string | null;
  readHits: number;
}): string[] {
  const tag = o.tag ? `「${trx(o.tag)}」` : '';
  const reads = o.readHits >= 2 ? `${tr('　読み当て')} ${o.readHits}/3` : '';
  if (lang === 'en')
    return [
      `KAMO CUP ${o.day} | ${o.name}`,
      `${o.win ? `Won ${o.win}. ` : ''}${trx(o.head)}${o.tag ? ` "${trx(o.tag)}"` : ''}`,
      `${o.races} races, ${o.wins} wins · top ${o.topPercent}% today ("${tr(o.title)}")${reads}`,
      ...(o.myTitle ? [`${tr('実績')} "${trx(o.myTitle)}"`] : []),
      '#KAMOCUP',
    ];
  // どこまで行ったかを、文の終わりの形にする（「重賞まで」→「重賞まで勝ち上がった」、「G1 2着」→「G1 で2着」）
  const reach = o.head.endsWith('まで')
    ? `${o.head}勝ち上がった`
    : o.head.startsWith('G1 ') && o.head.endsWith('着')
      ? `G1 で${o.head.slice('G1 '.length)}`
      : o.head.endsWith(' 勝ち')
        ? ''
        : o.head;
  const story = o.win ? `${o.win}を勝った！${reach ? ` ${reach}` : ''}` : reach;
  return [
    `KAMO CUP ${o.day}｜${o.name}`,
    `${story}${tag}`,
    `${o.races}戦${o.wins}勝・今日のカモで上位${o.topPercent}%「${o.title}」${reads}`,
    ...(o.myTitle ? [`実績「${o.myTitle}」`] : []),
    '#KAMOCUP',
  ];
}

/** pt の財布（サーバーから。つながらないときは null）。D103 */
interface Wallet {
  pt: number;
  owned: string[];
  equip: { frame?: string; stage?: string };
  recent: { kind: string; ref: string; amount: number; note: string | null; at: string }[];
}
let wallet: Wallet | null = null;
/** このおかわりの卵で使った道具（割る前に選ぶ）。 */
let usedItems: ItemId[] = [];

/** 見出しの下の pt の帯（いつも出す。D203: 「いくら pt があるか分からない」）。財布をまだ読めていなければ空で出し、読めたら入れる。 */
function ptBarHtml(): string {
  return `<div class="pt-bar${wallet ? '' : ' hide'}"><button class="link dot" data-pt-bar aria-label="${tr('お店')}">${px('icon-coin', 2)}<span data-pt-bar-n>${wallet ? wallet.pt.toLocaleString() : ''}</span> pt</button></div>`;
}

/** pt の帯を押すとお店へ。財布をまだ読んでいなければ読む（1画面に1回まで）。 */
function bindPtBar(): void {
  app.querySelector('[data-pt-bar]')?.addEventListener('click', () => void shopScreen());
  if (!wallet && online) void refreshWallet();
}

/** pt の帯の数を、いまの財布に合わせる。 */
function showPtBar(): void {
  const bar = app.querySelector('.pt-bar');
  const n = app.querySelector('[data-pt-bar-n]');
  if (!bar || !n || !wallet) return;
  n.textContent = wallet.pt.toLocaleString();
  bar.classList.remove('hide');
}

/** 財布を読みなおす（今日の決勝の的中も、ここでサーバーが足す）。 */
async function refreshWallet(): Promise<void> {
  try {
    const res = await fetch('/api/kamo/wallet', { credentials: 'same-origin' });
    if (res.ok) {
      wallet = (await res.json()) as Wallet;
      showPtBar();
      // 払い戻しで解除した実績（D166）
      checkUnlocks();
    }
  } catch {
    /* つながらなければ前のまま */
  }
}

/** 自動マッチングで決まった相手（番号ごと。進み具合と一緒に残す）。 */
let rivalLog: Record<string, Rival[]> = {};

/** ヒント（調教の「効く・読める」、レースの合いそう度、読みメモの判定、クマの作戦の助言）を出すか。端末ごとに覚える。 */
function hintsOn(): boolean {
  try {
    return localStorage.getItem('kamo_hints') !== 'off';
  } catch {
    return true;
  }
}

/** ヒントを出すかを端末に覚える。 */
function setHints(on: boolean): void {
  try {
    localStorage.setItem('kamo_hints', on ? 'on' : 'off');
  } catch {
    /* 保存できない端末では、その場かぎり */
  }
}

/** 遊んでいる途中のカモを端末に残す（手順だけ。引退したら消す）。 */
function saveProgress(): void {
  try {
    if (!career || career.stage === 'retired') localStorage.removeItem('kamo_progress');
    else
      localStorage.setItem(
        'kamo_progress',
        JSON.stringify({
          date: career.date,
          eggNo: career.eggNo,
          key: KEY,
          name: career.name,
          turns: turnLog,
          rivals: rivalLog,
          items: usedItems,
          cups: practiceCups,
        } satisfies Progress),
      );
  } catch {
    /* 保存できない端末では、その場かぎり */
  }
}

/** 遊んでいる途中のカモを端末から読む（形がおかしければ null で、はじめから）。 */
function loadProgress(): Progress | null {
  try {
    const raw = localStorage.getItem('kamo_progress');
    if (!raw) return null;
    const p = JSON.parse(raw) as Partial<Progress>;
    if (typeof p.date !== 'string' || typeof p.eggNo !== 'number' || typeof p.key !== 'string' || typeof p.name !== 'string' || !Array.isArray(p.turns))
      return null;
    return p as Progress;
  } catch {
    return null;
  }
}

/** 送れなかった引退の記録（次に開いたとき送り直す。サーバーは同じ卵を2回数えない）。 */
function pendingRuns(): unknown[] {
  try {
    const v = JSON.parse(localStorage.getItem('kamo_pending') ?? '[]') as unknown;
    return Array.isArray(v) ? v.slice(-PENDING_MAX) : [];
  } catch {
    return [];
  }
}

/** 送れなかった引退の記録を端末に覚える（新しい5件まで。空なら消す）。 */
function setPendingRuns(list: unknown[]): void {
  try {
    if (list.length) localStorage.setItem('kamo_pending', JSON.stringify(list.slice(-PENDING_MAX)));
    else localStorage.removeItem('kamo_pending');
  } catch {
    /* 保存できない端末では、送り直さない */
  }
}

/** カモ図鑑を端末から読む（読めなければ空）。 */
function loadAlbum(): Album {
  try {
    const raw = localStorage.getItem('kamo_album');
    return raw ? parseAlbum(JSON.parse(raw) as unknown) : emptyAlbum();
  } catch {
    return emptyAlbum();
  }
}
/** カモ図鑑を端末に保存する（保存できなくても遊べる）。 */
function saveAlbum(a: Album): void {
  try {
    localStorage.setItem('kamo_album', JSON.stringify(a));
  } catch {
    /* 保存できない端末（プライベートブラウズなど）では、その場かぎり */
  }
}

/** 近走の着順をマスで（D175。競馬新聞の着順のマスのように。1着は黄・2着はクリーム・ほかは灰。直近5走）。 */
const placeCells = (places: readonly number[]): string =>
  places.length
    ? `<span class="pcells" title="${tr('近走')}">${places
        .slice(-RECENT_RUNS)
        .map((p) => `<i class="pc${p === 1 ? ' p1' : p === 2 ? ' p2' : ''}">${p}</i>`)
        .join('')}</span>`
    : '';
/** 枠の番号の札（枠の色で）。 */
const laneChip = (lane: number) => `<span class="lane l${lane} dot">${lane}</span>`;
/** カモのドット絵（見た目・枠・倍率・ポーズを選ぶ）。 */
const duck = (look: number, lane: number, scale: number, frame: Frame = 'run1') => `<span class="px">${duckSvg(look, lane, frame, COLORS, scale)}</span>`;
/** わざの札（名前。押さえると覚え方と効き目）。 */
const wazaChips = (ws: readonly Waza[]) => ws.map((w) => `<span class="tag waza" title="${esc(tr(WAZA_NOTE[w]))}">${esc(tr(WAZA_NAME[w]))}</span>`).join('');
/** わざの効き目だけ（説明の「→」より後ろ）。 */
const wazaEffect = (w: Waza) => {
  const n = tr(WAZA_NOTE[w]);
  const k = n.indexOf('→');
  return k < 0 ? n : n.slice(k + 1).trim();
};
/** コツの数を、2つの点で見せる（つかんだ分だけ明るい）。 */
const kotsuPips = (n: number) => Array.from({ length: KOTSU_NEED }, (_, k) => `<i class="${k < n ? 'on' : ''}"></i>`).join('');
/** 下見所のわざの行: 覚えたわざと、つかみかけのコツ。 */
function wazaRow(c: Career): string {
  const ws = c.waza ?? [];
  const ks = (Object.entries(c.kotsu ?? {}) as [Waza, number][]).filter(([, n]) => n > 0);
  return (
    `<span class="dot">${tr('わざ')}</span><span class="small muted">${ws.length}/${WAZA_MAX}</span>${ws.length ? wazaChips(ws) : ks.length ? '' : `<span class="small muted">${tr('まだない（調教のコツやレースの出来事で覚えます）')}</span>`}` +
    ks
      .map(
        ([w, n]) =>
          `<span class="tag kotsu" title="${esc(tr(WAZA_NOTE[w]))}">${tr('コツ')} ${esc(tr(WAZA_NAME[w]))}<span class="kotsu-pips">${kotsuPips(n)}</span></span>`,
      )
      .join('') +
    kuseChips(c.kuse ?? [])
  );
}

/** 悪いくせの札（赤。D113）。押すと効き目が見える（title）。 */
const kuseChips = (ks: readonly Kuse[]) => ks.map((k) => `<span class="tag kuse" title="${esc(tr(KUSE_NOTE[k]))}">${esc(tr(KUSE_NAME[k]))}</span>`).join('');

/** 見た目の名前（部品の名前を「・」でつないだもの）を今の言語に。 */
const lookLabel = (l: number): string =>
  lookName(l)
    .split('・')
    .filter(Boolean)
    .map((x) => tr(x))
    .join(lang === 'en' ? ', ' : '・');
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** 日付の見せ方（日本語は「11月12日」、英語は「Nov 12」）。 */
const jpDay = (d: string) => {
  const [, month = 0, day = 0] = d.slice(0, ISO_DATE_LEN).split('-').map(Number);
  return lang === 'en' ? `${MONTHS[month - 1]} ${day}` : `${month}月${day}日`;
};
const WEATHER_ICON: Record<Weather, string> = { hare: 'taiyou', ame: 'icon-ame', kaze: 'icon-kaze' };
/** 天気の札（ドット絵のアイコンと名前）。 */
const weatherTag = (w: Weather) => `<span class="wtag ${w} dot">${px(WEATHER_ICON[w], 1)}${tr(WEATHER_LABEL[w])}</span>`;
/** コースの区間の帯（長さに比例）。 */
const courseBar = (c: Course, marker = false) =>
  `<div class="secbar">${c.segments.map((s) => `<span class="sec ${s.kind} dot" style="flex:${s.len}">${tr(SECTION_LABEL[s.kind])}</span>`).join('')}${marker ? '<i class="marker" data-marker></i>' : ''}</div>`;

/** レースの絵の倍率と横幅（ドット）。どのスマホでも2倍以上で映し、横幅で画面に合わせる。 */
function raceView(): { scale: number; width: number } {
  const w = Math.min(window.innerWidth, streamMode() ? RACE_MAX_W_STREAM : RACE_MAX_W);
  const scale = streamMode() && w >= RACE_BIG_W ? RACE_SCALE_BIG : 2;
  // 横幅は偶数（ゴール前の2倍のカットインを、ちょうど整数倍にするため。D129）
  return { scale, width: Math.max(RACE_VIEW_MIN, Math.min(RACE_VIEW_MAX, Math.floor(w / scale))) & ~1 };
}
/**
 * 配信モード（配信の画面に映しやすいよう、画面を広く・字とレースの絵を大きくする）。?stream=1 か、配信のきまりのページのボタンで入る。端末ごとに覚える。
 */
function streamMode(): boolean {
  try {
    return localStorage.getItem('kamo_stream') === '1';
  } catch {
    return false;
  }
}

/** 配信の画面（横に広い・大きい）にするかを切りかえ、端末に覚える。 */
function setStreamMode(on: boolean): void {
  try {
    if (on) localStorage.setItem('kamo_stream', '1');
    else localStorage.removeItem('kamo_stream');
  } catch {
    /* 保存できない端末では、その場かぎり */
  }
  document.body.classList.toggle('stream', on);
}

/** 調教とエサのアニメの倍率（狭い画面では2倍）。 */
function miniScale(): number {
  return window.innerWidth < MINI_NARROW_W ? 2 : MINI_SCALE;
}
/** BGM のボタンの中身（音符のドット絵。切っているときは灰色。D195）。 */
function musicIcon(): string {
  return `${px('icon-ongaku', 2, { gray: !musicEnabled() })}<span class="dot">BGM</span>`;
}

/** 効果音のボタンの中身（スピーカーのドット絵。切っているときは、音の波のないスピーカー。D195）。 */
function seIcon(): string {
  return `${px(soundOn() ? 'icon-oto' : 'icon-oto-nashi', 2)}<span class="dot">${tr('効果音')}</span>`;
}

/**
 * 画面の上に重ねるシートを開く（D190。Modern Web Guidance の light-dismiss-a-dialog）。<dialog> を showModal で開くので、
 * 中にフォーカスがとどまり、うしろの画面は押せず、Esc・スマホの戻るの操作・外を押すで閉じる（closedby="any"）。
 * closedby がまだ使えないブラウザ（Safari）では、外を押したときに閉じる処理を足す。閉じたら取り除く。
 */
function openSheet(label: string, body: string): HTMLDialogElement {
  // 前のシートは、閉じる知らせ（close）を待たずに、すぐ取り除く（続けて開いたとき、2枚が重ならないように）
  document.querySelectorAll<HTMLDialogElement>('dialog.sheet').forEach((d) => {
    d.close();
    d.remove();
  });
  const el = document.createElement('dialog');
  el.className = 'sheet';
  el.setAttribute('closedby', 'any');
  el.setAttribute('aria-label', label);
  el.innerHTML = `<div class="sheet-head"><span class="dot">${label}</span><button class="btn mini" data-close>${tr('閉じる')}</button></div>${body}`;
  document.body.appendChild(el);
  el.addEventListener('close', () => el.remove());
  el.querySelector('[data-close]')!.addEventListener('click', () => {
    el.close();
    el.remove();
  });
  if (!('closedBy' in HTMLDialogElement.prototype)) {
    el.addEventListener('click', (e) => {
      // 外（うしろの暗いところ）を押したときは、シートそのものが押されたことになる。シートの枠の中なら閉じない
      if (e.target !== el) return;
      const r = el.getBoundingClientRect();
      const inside = r.top <= e.clientY && e.clientY <= r.bottom && r.left <= e.clientX && e.clientX <= r.right;
      if (!inside) el.close();
    });
  }
  el.showModal();
  return el;
}

/** 読みもののページを、いまの画面の上に重ねて開く（遊んでいる途中でも、閉じれば元にもどる）。 */
function openPage(kind: PageKind): void {
  const el = openSheet(tr(PAGE_TITLE[kind]), `<div class="sheet-text">${pageHtml(kind, esc(operator), esc(contact), lang === 'en')}</div>`);
  el.querySelector('[data-stream-toggle]')?.addEventListener('click', () => {
    setStreamMode(!streamMode());
    el.close();
  });
  el.querySelector<HTMLButtonElement>('[data-close]')!.focus();
}

/** ひとことを送る欄（D185）。いまの画面の上に重ねて開く。名前や連絡先は書かないよう頼む。 */
function openFeedback(): void {
  const screen = (app.querySelector('.res-head')?.textContent ?? '').trim().slice(0, FEEDBACK_SCREEN_MAX);
  const el = openSheet(
    tr('ひとことを送る'),
    `<div class="sheet-text feedback"><p>${tr('遊んでみての感想・分かりにくかったところ・ほしいものを、運営に送れます（500字まで）。名前や連絡先は書かないでください。')}</p>
    <textarea class="f" data-fb-text maxlength="500" rows="6" aria-label="${tr('ひとこと')}"></textarea>
    <div class="btns"><button class="btn yellow dot" data-fb-send>${tr('送る')}</button></div><div class="small" data-fb-msg role="status"></div></div>`,
  );
  const send = el.querySelector<HTMLButtonElement>('[data-fb-send]')!;
  const msg = el.querySelector<HTMLElement>('[data-fb-msg]')!;
  send.addEventListener('click', async () => {
    const text = el.querySelector<HTMLTextAreaElement>('[data-fb-text]')!.value.trim();
    if (!text) {
      msg.textContent = tr('ひとことを書いてください');
      return;
    }
    send.disabled = true;
    try {
      await api('/api/kamo/feedback', { text, screen });
      msg.textContent = tr('送りました。ありがとうございます');
      el.querySelector<HTMLTextAreaElement>('[data-fb-text]')!.value = '';
    } catch (e) {
      msg.textContent = (e as Error).message;
      send.disabled = false;
    }
  });
  el.querySelector<HTMLTextAreaElement>('[data-fb-text]')!.focus();
}

/** 字を大きくしているか（端末に覚える）。 */
function bigTextOn(): boolean {
  try {
    return localStorage.getItem('kamo_bigtext') === '1';
  } catch {
    return false;
  }
}

/** 画面を入れかえる（前の画面の動きを止め、曲を切りかえ、上の帯と下のリンクで包んで出す）。 */
function mount(html: string, music: 'home' | 'race' = 'home'): void {
  stop?.();
  stop = null;
  bgm(music);
  app.innerHTML = `<header class="top"><img class="kc-logo" src="/kamo-cup-header.png" alt="KAMO CUP" width="152" height="42"><span class="top-r"><button class="snd" data-bgm aria-label="BGM" aria-pressed="${musicEnabled()}">${musicIcon()}</button><button class="snd" data-se aria-label="${tr('効果音')}" aria-pressed="${soundOn()}">${seIcon()}</button>${dateParam ? tr('<span class="pt dot">試作</span>') : ''}</span></header>${ptBarHtml()}<main>${enPunct(html)}</main>
    <footer class="kc-foot">${(Object.keys(PAGE_TITLE) as PageKind[]).map((k) => `<button class="link" data-page="${k}">${tr(PAGE_TITLE[k])}</button>`).join('')}<button class="link" data-feedback>${tr('ひとことを送る')}</button><a class="link" href="/press">${tr('プレスキット')}</a><button class="link" data-lang>${lang === 'en' ? '日本語' : 'English'}</button><button class="link" data-bigtext aria-pressed="${bigTextOn()}">${bigTextOn() ? tr('字をもとに戻す') : tr('字を大きく')}</button><div class="credit">${tr('音楽：魔王魂　効果音：こんとどぅふぇ・イワシロ音楽素材')}</div></footer>`;
  app.querySelector('[data-lang]')!.addEventListener('click', () => setLang(lang === 'en' ? 'ja' : 'en'));
  bindPtBar();
  app.querySelector('[data-feedback]')!.addEventListener('click', () => openFeedback());
  // 字を大きく（小さい説明の字と薄い字を、大きく・明るく。D140）
  document.body.classList.toggle('big', bigTextOn());
  app.querySelector('[data-bigtext]')!.addEventListener('click', (ev) => {
    const on = !bigTextOn();
    try {
      localStorage.setItem('kamo_bigtext', on ? '1' : '0');
    } catch {
      /* 覚えられなくても、この画面では効く */
    }
    document.body.classList.toggle('big', on);
    const b = ev.currentTarget as HTMLButtonElement;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? tr('字をもとに戻す') : tr('字を大きく');
  });
  app.querySelectorAll<HTMLButtonElement>('[data-page]').forEach((b) => b.addEventListener('click', () => openPage(b.dataset.page as PageKind)));
  // BGM と効果音のボタン（べつべつに入れたり切ったりする。押されているときは入っている。D195）
  const mb = app.querySelector<HTMLButtonElement>('[data-bgm]')!;
  mb.addEventListener('click', () => {
    mb.setAttribute('aria-pressed', String(toggleMusic()));
    mb.innerHTML = musicIcon();
  });
  const eb = app.querySelector<HTMLButtonElement>('[data-se]')!;
  eb.addEventListener('click', () => {
    eb.setAttribute('aria-pressed', String(toggleSe()));
    eb.innerHTML = seIcon();
  });
  window.scrollTo(0, 0);
}
/** 次の日（YYYY-MM-DD）。 */
function nextDay(d: string): string {
  const x = new Date(`${d}T00:00:00Z`);
  x.setUTCDate(x.getUTCDate() + 1);
  return x.toISOString().slice(0, ISO_DATE_LEN);
}

// ---------------------------------------------------------------- 卵（今週の卵・おかわりの卵）

function eggScreen(): void {
  // ベータの席（D184）: 席がなく満席なら、今日の卵は割れない
  if (!eggNo && beta?.mine === null && beta.taken >= beta.seats) {
    betaFullScreen();
    return;
  }
  mount(`
    <div class="kc-title"><img src="/kamo-cup-title.png" alt="${tr('KAMO CUP カモカップ')}"></div>
    ${!eggNo && beta ? `<div class="beta-bar dot">${beta.mine !== null ? tr('ベータの席 No.{n}', { n: beta.mine }) : tr('ベータの席 あと{n}羽', { n: beta.seats - beta.taken })}</div>` : ''}
    <div role="heading" aria-level="1" class="res-head dot">${eggNo ? `${jpDay(date)}${tr('の')}${tr('おかわりの卵（')}${eggNo}${tr('個目）')}` : lang === 'en' ? `Today's egg · ${jpDay(date)}` : `${jpDay(date)}の今日の卵`}</div>
    <div class="egg-box"><canvas data-egg style="width:${HATCH_W * EGG_SCALE}px;height:${HATCH_H * EGG_SCALE}px"></canvas></div>
    <div class="center dot hatch-hint" data-hint>${tr('卵をタップして割ろう')}</div>
    ${eggNo && online ? `<section class="frame items-box"><h2>${tr('道具を使う（1つまで・おかわりの卵だけ）')}</h2><div class="train" data-items>${ITEMS.map((it) => `<button class="chip" data-item="${it.id}" aria-pressed="${usedItems.includes(it.id)}" ${usedItems.length ? 'disabled' : ''}>${tr(it.name)} <span class="small">${it.price}pt</span></button>`).join('')}</div><div class="small" data-item-msg>${usedItems.length ? `${tr(ITEMS.find((x) => x.id === usedItems[0])!.name)}${tr('を使いました。卵を割ると効きます')}` : tr('割る前に選ぶ。pt を使います')}</div></section>` : ''}
    ${!eggNo && online ? '<div data-parents></div>' : ''}
    <div data-news></div>
    <div data-hall></div>
    <div class="center small egg-line">${eggNo ? tr('おかわりの卵は、あなただけの練習の卵（7戦を続けて走れる。順位には入りません）') : tr('お金を賭けない、ドット絵のカモレース')}<br>${tr('毎日の卵を育てて、その日のうちに未勝利から G1 へ')}<div class="muted">${tr('毎晩21時 KAMO CUP（G1）')}<br>${tr('21時15分 ファイナルレース（未勝利）')}</div></div>
    <div class="event-bar"><span class="dot ev-tag">${tr('今週のイベント')}</span><b class="dot">${tr(weekEvent(date).name)}</b><span class="small">${tr(weekEvent(date).note)}</span></div>
    ${goingBar(date)}
    ${eggNo ? '' : '<div data-titlebar></div>'}
    ${(() => {
      const al = loadAlbum();
      const st = streak(al.days, date);
      return `<button class="album-bar" data-album><span class="dot">${px('tamago', 1)}${tr('連続')} <b>${dayCount(st.count)}</b>${st.count > 0 && !st.playedToday ? tr('（今日で続く）') : ''}</span><span class="dot">${tr('カモ図鑑')} <b>${al.seen.length}</b>/${LOOK_TOTAL}</span></button>`;
    })()}
    <div class="btns"><button class="btn dot" data-final>${tr('今夜の予想レース')}</button>${online ? `<button class="btn dot" data-week>${tr('今日の順位')}</button><button class="btn dot" data-league>${tr('仲間')}</button><button class="btn dot" data-shop>${tr('お店')} <span data-pt>${wallet ? `${wallet.pt} pt` : ''}</span></button>` : ''}${eggNo && online ? `<button class="btn dot" data-home>${tr('今日のカモへ')}</button>` : ''}${dateParam ? tr('<button class="btn dot" data-next-day>別の日の卵</button>') : ''}</div>
    <details class="frame tips"><summary class="dot">${tr('遊び方とコツ')}</summary>
      <div class="small">${tr('毎日新しい卵。その日のうちに続けて走る（最大10戦）。未勝利戦 → L は1着で上がる。重賞（G3・G2）で賞金をためると G1。G1 は夜21時の KAMO CUP で、1着なら優勝。L は4着以下3連続・重賞は2連続・未勝利は7戦で引退。引退のあと、読み当てと引退カード。')}</div>
      <ol class="guide"><li><b>${tr('得意な区間が長いコース')}</b>${tr('を選ぶ（読みメモの「合いそう」を見る）')}</li>
        <li>${tr('調教は、そのコースで')}<b>${tr('いちばん長い区間')}</b>${tr('が効きやすい')}</li>
        <li><b>${tr('好物')}</b>${tr('でやる気が上がる。同じエサが続くとすねる')}</li>
        <li>${tr('L からは出走表の')}<b>${tr('作戦')}</b>${tr('を見る。先行が多いと「差し」が届く')}</li>
        <li>${tr('実況と調教のようすに')}<b>${tr('性格')}</b>${tr('が出る。引退の前に当てよう')}</li></ol>
      <div class="small muted">${tr('順位に入るのは今日の卵だけ。おかわり（練習）の卵は1日1個、広告を見て遊べる。')}</div></details>`);
  // 何回で割れるかは、その日の卵で決まる（4〜6回）。今週の卵は週の月曜の日付
  const next = newCareer(date, KEY, eggNo);
  const taps = HATCH_TAPS_MIN + (next.look % HATCH_TAPS_SPREAD);
  const hint = app.querySelector<HTMLElement>('[data-hint]')!;
  const say = [tr('コツン'), tr('ピシッ'), tr('ゆらゆら'), tr('パキッ'), tr('もうすこし')];
  stop = startHatch(
    app.querySelector('[data-egg]')!,
    COLORS,
    next.look,
    taps,
    (left) => {
      hint.textContent = left === 0 ? tr('かえった！') : say[(taps - left - 1) % say.length]!;
      sfx(left === 0 ? 'hatch' : 'tap');
    },
    () => {
      // おかわりの卵の道具は、割ったときに効く（サーバーも同じ道具で再現する）
      const done = (): void => {
        career = eggNo ? applyStartItems(next, usedItems, KEY) : newCareer(date, KEY, 0, pendingLineage ?? undefined);
        turnLog = [];
        rivalLog = {};
        quizLog = null;
        count(eggNo ? 'again' : 'hatch');
        introScreen();
      };
      // 今週の卵: 親の保存が終わってから、サーバーが決めた親で作る（画面とサーバーで同じカモにする。D128）
      if (eggNo || !online) {
        done();
        return;
      }
      parentsLocked = true;
      void parentsSaving
        .then(() => api<{ lineage: Lineage | null }>('/api/kamo/parents'))
        .then((d) => {
          pendingLineage = d.lineage;
        })
        .catch(() => undefined)
        .finally(done);
    },
  );
  app.querySelector('[data-final]')!.addEventListener('click', () => void finalScreen());
  app.querySelector('[data-album]')!.addEventListener('click', () => albumScreen());
  if (!eggNo) void fillTitleBar();
  if (!eggNo && online) {
    // 親の欄を読むところから、割れたときに待つ（読み終わる前に割れても、画面とサーバーで同じ親になる。D136）
    parentsLocked = false;
    parentsSaving = fillParents();
  }
  void showHall();
  void showNews();
  app.querySelector('[data-week]')?.addEventListener('click', () => void weekScreen());
  app.querySelector('[data-league]')?.addEventListener('click', () => void leagueScreen());
  app.querySelector('[data-shop]')?.addEventListener('click', () => void shopScreen());
  app.querySelector('[data-home]')?.addEventListener('click', () => void goHome());
  if (online)
    void refreshWallet().then(() => {
      const el = app.querySelector('[data-pt]');
      if (el && wallet) el.textContent = `${wallet.pt} pt`;
    });
  app.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (usedItems.length) return;
      const msg = app.querySelector('[data-item-msg]')!;
      const id = b.dataset.item as ItemId;
      try {
        const res = await fetch('/api/kamo/item/use', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ date, eggNo, item: id }),
        });
        const r = (await res.json()) as { pt?: unknown; error?: unknown };
        if (!res.ok) {
          msg.textContent = typeof r.error === 'string' ? trx(r.error) : tr('使えませんでした');
          return;
        }
        usedItems = [id];
        if (wallet && typeof r.pt === 'number') wallet.pt = r.pt;
        app.querySelectorAll<HTMLButtonElement>('[data-item]').forEach((x) => {
          x.disabled = true;
          x.setAttribute('aria-pressed', String(x === b));
        });
        msg.textContent = `${tr(ITEMS.find((x) => x.id === id)!.name)}${tr('を使いました。卵を割ると効きます')}`;
        const el = app.querySelector('[data-pt]');
        if (el && wallet) el.textContent = `${wallet.pt} pt`;
        sfx('reward');
      } catch {
        msg.textContent = tr('通信できませんでした');
      }
    }),
  );
  app.querySelector('[data-next-day]')?.addEventListener('click', () => {
    date = nextDay(date);
    eggNo = 0;
    eggScreen();
  });
}

// ---------------------------------------------------------------- 血統（D128）

/** 親にできるカモ（サーバーの parentCandidates）。 */
interface ParentCand extends Parent {
  sex: 'm' | 'f';
  date: string;
  head: string;
  owner?: string;
  note?: string;
}

/** 血統表に載せる父母（それぞれの父母は名前だけ）。 */
interface Pedigree {
  sire?: { name: string; look: number; sire?: string; dam?: string };
  dam?: { name: string; look: number; sire?: string; dam?: string };
}
/** 3代の血統表（今週の画面。たためる。D142）。 */
function pedigreeHtml(self: string, p: Pedigree): string {
  const cell = (x: string | undefined, cls: string) => `<div class="pd ${cls}">${x ? esc(x) : '—'}</div>`;
  const parent = (x: Pedigree['sire'], label: string) =>
    `<div class="pd-row"><div class="pd p1">${x ? `${duck(x.look, 0, 1)}${esc(x.name)}` : '—'}<span class="pd-l">${label}</span></div><div class="pd-g">${cell(x?.sire, 'g')}${cell(x?.dam, 'g')}</div></div>`;
  return `<details class="pedigree"><summary class="small">${tr('血統表（3代）')}</summary><div class="pd-grid"><div class="pd self dot">${esc(self)}</div><div>${parent(p.sire, tr('父'))}${parent(p.dam, tr('母'))}</div></div></details>`;
}

/** 血統の1行（「3代目・父 〇〇・母 〇〇」）。 */
function lineageLine(l: Lineage): string {
  const parts = [tr('{n}代目', { n: genOf(l) }), ...(l.sire ? [`${tr('父')} ${esc(l.sire.name)}`] : []), ...(l.dam ? [`${tr('母')} ${esc(l.dam.name)}`] : [])];
  return parts.join(lang === 'en' ? ' · ' : '・');
}

/** 卵の画面の「親を選ぶ」欄（今週の卵。自分が育てたカモから、父はオス・母はメス。はじめは前回のカモ）。 */
async function fillParents(): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-parents]');
  if (!box) return;
  let data: { candidates: ParentCand[]; studs?: ParentCand[]; lineage: Lineage | null; chosen: boolean };
  try {
    data = await api('/api/kamo/parents');
  } catch {
    return;
  }
  // 親を選ぶ欄は、自分のカモを1羽でも育てた人だけ（初めての人には出さない。種カモだけでは出さない）
  if (!app.contains(box) || !data.candidates.length) return;
  let sel: { sire: number | null; dam: number | null } = { sire: data.lineage?.sire?.id ?? null, dam: data.lineage?.dam?.id ?? null };
  // まだ選んでいなければ、前回のカモを親にしておく（あとで変えられる）
  // 自分のカモがいなければ（種カモだけのとき）、はじめは親なし
  if (!data.chosen && data.candidates.length) {
    const last = data.candidates[0]!;
    sel = last.sex === 'm' ? { sire: last.id, dam: null } : { sire: null, dam: last.id };
  }
  const save = async (): Promise<void> => {
    try {
      const r = await api<{ lineage: Lineage | null }>('/api/kamo/season/parents', sel);
      pendingLineage = r.lineage;
    } catch (e) {
      const el = box.querySelector('[data-par-err]');
      if (el) el.textContent = (e as Error).message;
    }
  };
  const render = () => {
    const row = (slot: 'sire' | 'dam', sex: 'm' | 'f') => {
      // 父は、自分のオスのあとに種カモ（ほかの人の優勝したオス。D142）
      const list = [...data.candidates.filter((c) => c.sex === sex), ...(slot === 'sire' ? (data.studs ?? []) : [])];
      return `<div class="small dot">${slot === 'sire' ? tr('父（オス）') : tr('母（メス）')}</div><div class="par-list">${list.length ? [`<button class="chip" data-par="${slot}:" aria-pressed="${sel[slot] === null}">${tr('なし')}</button>`, ...list.map((c) => `<button class="chip par" data-par="${slot}:${c.id}" aria-pressed="${sel[slot] === c.id}">${duck(c.look, 0, 2)}<span>${esc(c.name)}${c.owner || c.note ? `<span class="tag yellow stud-tag">${tr('種カモ')}</span>` : ''}<span class="owner">${c.note ? esc(trx(c.note)) : `${c.owner ? `${esc(c.owner)}${tr('さんのカモ')}・` : ''}${jpDay(c.date)}${tr('の週')}・${esc(trx(c.head))}${c.gen >= 2 ? `・${tr('{n}代目', { n: c.gen })}` : ''}`}</span></span></button>`)].join('') : `<span class="small muted">${sex === 'm' ? tr('オスのカモをまだ育てていません') : tr('メスのカモをまだ育てていません')}</span>`}</div>`;
    };
    box.innerHTML = enPunct(`<section class="frame parents-box"><h2>${tr('親を選ぶ（血統）')}</h2>
      <div class="small">${tr('育てたカモを親にすると、親の得意な区間と天気を受け継ぎやすくなります（強さの合計は全員おなじ）。父には、ほかの人が育てた優勝したオス（種カモ）も選べます。名物のカモは何も受け継がず、名前と代だけ。親の得意を知っているほど、読みやすい。')}</div>
      ${row('sire', 'm')}${row('dam', 'f')}
      <div class="small err" data-par-err></div></section>`);
    box.querySelectorAll<HTMLButtonElement>('[data-par]').forEach((b) =>
      b.addEventListener('click', () => {
        const [slot, id] = b.dataset.par!.split(':') as ['sire' | 'dam', string];
        if (parentsLocked) return;
        sel = { ...sel, [slot]: id ? Number(id) : null };
        sfx('tap');
        render();
        // 続けて押しても、送った順にサーバーに届くように、前の保存のあとに送る
        parentsSaving = parentsSaving.then(save);
      }),
    );
  };
  render();
  await save();
}

/**
 * 親の名前を受け継いだ名前の案（D147。愛着のため。「ガー子二世」「ガー子ジュニア」）。名前の長さに収まるものだけ。
 * 代が進むと「三世」「四世」…（十世まで）。
 */
function lineageNames(c: Career): string[] {
  if (!c.lineage) return [];
  const gen = genOf(c.lineage);
  const num = ['', '', '二', '三', '四', '五', '六', '七', '八', '九', '十'][gen] ?? '';
  const out: string[] = [];
  for (const p of [c.lineage.dam, c.lineage.sire]) {
    if (!p) continue;
    for (const n of [num ? `${p.name}${num}世` : '', `${p.name}ジュニア`, `${p.name}の子`])
      if (n && Array.from(n).length <= DUCK_NAME_MAX && !out.includes(n)) out.push(n);
  }
  return out;
}

/** 卵がかえった画面。カモに名前をつける（親がいれば、はじめは親の名前を受け継ぐ）。 */
function introScreen(): void {
  const c0 = career!;
  // 親がいれば、はじめの名前は親の名前を受け継いだもの（D147。変えられる）
  const inherited = lineageNames(c0);
  if (inherited.length && c0.eggNo === 0) career = { ...c0, name: inherited[0]! };
  const c = career!;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('かえった！')}</div>
    <div class="intro">${duck(c.look, 0, DUCK_SCALE_HERO)}</div>
    <form data-name-form>
    <section class="frame"><h2>${tr('名前をつける')}</h2>
      <div class="name-row"><input class="f dot" data-name name="duck-name" maxlength="${DUCK_NAME_MAX}" value="${esc(c.name)}" aria-label="${tr('カモの名前')}" aria-describedby="name-rule name-err" autocomplete="off" enterkeyhint="go"><button type="button" class="btn mini" data-suggest>${tr('ほかの案')}</button></div>
      <div class="small muted" id="name-rule">${DUCK_NAME_MAX}${tr('文字まで（かな・漢字・英字）。そのままでもOK')}</div>
      <div class="err" id="name-err" data-err aria-live="polite"></div></section>
    <div class="center">
      <div class="small">${tr('見た目 #')}${String(c.look).padStart(LOOK_DIGITS, '0')}　${esc(lookLabel(c.look) || tr('ふつう'))}</div>
      <div class="small muted">${tr('見た目は1000種類（強さとは関係なし）')}</div></div>
    ${(c.kuse ?? []).length ? `<section class="frame small kuse-box"><h2>${tr('生まれつきのくせ')}</h2>${(c.kuse ?? []).map((k) => `<div>${kuseChips([k])}　${esc(tr(KUSE_NOTE[k]))}</div>`).join('')}<div class="muted">${tr('くせがあるぶん、得意な区間が速い（くせ1つで +1）。くせが出る場面を避けるのが腕の見せどころ')}</div></section>` : ''}
    <button type="submit" class="go dot" data-go>${c.eggNo === 0 ? tr('1戦目へ') : tr('未勝利戦へ')}</button>
    </form>`);
  const input = app.querySelector<HTMLInputElement>('[data-name]')!;
  // ほかの案: 親の名前を受け継いだ案を先に、そのあとはふつうの名前
  const pool = [...inherited, ...DUCK_NAMES];
  let k = pool.indexOf(c.name);
  app.querySelector('[data-suggest]')!.addEventListener('click', () => {
    k = (k + 1) % pool.length;
    input.value = pool[k]!;
  });
  // 名前を決める（「1戦目へ」と、名前の欄の Enter の両方。<form> の送信で受けるので、IME の変換を決める Enter では送られない）
  app.querySelector<HTMLFormElement>('[data-name-form]')!.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    const { missingChars } = await import('../../pixel/text.ts');
    const res = checkDuckName(input.value, (wordsJson as { ng: string[] }).ng, missingChars);
    if (!res.ok) {
      app.querySelector('[data-err]')!.textContent = trx(res.reason);
      input.setAttribute('aria-invalid', 'true');
      return;
    }
    input.removeAttribute('aria-invalid');
    career = { ...c, name: res.name };
    saveProgress();
    if (c.eggNo === 0 && pendingRoom) {
      const code = pendingRoom;
      pendingRoom = null;
      return void liveScreen({ kind: 'join', code });
    }
    if (c.eggNo === 0 && pendingDuel) {
      const code = pendingDuel;
      pendingDuel = null;
      return void duelScreen(code);
    }
    if (c.eggNo === 0 && beta?.mine === null && online) {
      try {
        beta = parseBeta(await api<unknown>('/api/kamo/beta/claim', {})) ?? beta;
      } catch (e) {
        if (/満席|full/i.test((e as Error).message)) {
          betaFullScreen();
          return;
        }
        app.querySelector('[data-err]')!.textContent = (e as Error).message;
        return;
      }
    }
    if (c.eggNo === 0) return void startSeasonRace();
    paddock();
  });
}

/** サーバーから来たベータの席のようすを確かめる（形がちがえば null）。 */
function parseBeta(x: unknown): { seats: number; taken: number; mine: number | null } | null {
  const b = x as { seats?: unknown; taken?: unknown; mine?: unknown } | null;
  if (!b || typeof b.seats !== 'number' || typeof b.taken !== 'number' || b.seats <= 0) return null;
  return { seats: b.seats, taken: b.taken, mine: typeof b.mine === 'number' ? b.mine : null };
}

/** ベータの席が満席の画面（D184）。次の募集は公式の SNS で知らせる。 */
function betaFullScreen(): void {
  mount(`
    <div class="kc-title"><img src="/kamo-cup-title.png" alt="${tr('KAMO CUP カモカップ')}"></div>
    <section class="frame beta-full"><h2>${tr('ベータの席は満席です')}</h2>
      <p>${tr('ベータの{n}羽の席は、すべて埋まりました。次の募集は、公式の SNS で知らせます。', { n: beta?.seats ?? 0 })}</p>
      <p class="small muted">${tr('お金を賭けない、ドット絵のカモレース')}</p></section>
    ${snsUrl ? `<div class="go-dock"><a class="go dot" href="${esc(snsUrl)}" target="_blank" rel="noopener">${tr('次の募集を見る')}</a></div>` : ''}`);
}

// ---------------------------------------------------------------- 出走前（レースを選ぶ → 調教 → エサ → 出走表）

/** やる気の札（5段階。顔のかわりに色と矢印）。 */
function motivationTag(m: Motivation): string {
  const arrow = m >= 2 ? '↑↑' : m === 1 ? '↑' : m === 0 ? '→' : m === -1 ? '↓' : '↓↓';
  return `<span class="mot m${m + 2} dot">${arrow} ${tr(MOTIVATION_LABEL[m])}</span>`;
}

/**
 * 上のクラスへの進み具合（D112）。未勝利戦・L は「1着で〇〇へ」。重賞は G1 までの収得賞金（●●○ あと1）。
 * @param gained このレースで入った収得賞金（出さないときは null）
 */
function ptsHtml(c: Career, gained: number | null): string {
  const stage = c.stage;
  if (stage === 'maiden' || stage === 'yosen')
    return `<div class="small pts-row"><span class="dot">${tr('昇級')}</span><span>${tr('1着で {cls} へ', { cls: tr(CLASS_LABEL[CLASS_ORDER[classIndex(stage) + 1]!]) })}</span></div>`;
  if (stage !== 'junkessho') return '';
  const e = Math.min(G1_LINE, c.earn ?? 0);
  const pips = Array.from({ length: G1_LINE }, (_, k) => `<i class="${k < e ? 'on' : ''}"></i>`).join('');
  return `<div class="small pts-row"><span class="dot">${tr('G1 まで')}</span><span class="pips">${pips}</span>${gained !== null ? `<b class="${gained > 0 ? 'hit' : 'muted'}">+${gained}</b>` : ''}<span>${tr('あと{n}（G3 1着 2・G2 1着 3・2着 1）', { n: G1_LINE - e })}</span></div>`;
}

/** そのレースの名前（L・重賞・G1。未勝利戦は null。D116）。 */
const titleOf = (stage: Stage, title: number | undefined): string | null => raceTitle(stage, title, lang === 'en');
/** レース名と格（「さざなみ記念（G2）」）。名前がなければ格だけ。 */
const titleWithGrade = (stage: Stage, title: number | undefined): string => {
  const t = titleOf(stage, title);
  return t ? (stage === 'kessho' ? `${t}（G1）` : `${t}（${STAGE_LABEL[stage]}）`) : tr(STAGE_LABEL[stage]);
};

/** これまでの着順を1戦1マスで並べる（押さえるとレースの名前）。 */
function stripHtml(c: Career): string {
  const cells = c.races.map(
    (r) => `<span class="cell p${Math.min(r.place, STRIP_PLACE_CLASSES)} dot" title="${esc(titleWithGrade(r.stage, r.title))}">${r.place}</span>`,
  );
  return `<div class="strip">${cells.join('') || tr('<span class="muted small">まだ走っていません</span>')}</div>`;
}

/** 下見所の見出し（何戦目と、いまのクラス）。 */
function stageTitle(c: Career): string {
  const n = c.races.length + 1;
  // 今日の卵（D147）は戦数の上限をクラスで変えるので、見出しには出さない
  const head =
    c.eggNo === 0 ? `${tr('今日の')}${n}${tr('戦目')}` : `${tr('おかわり')} ${Math.min(SEASON_RACES, n)}${tr('戦目')}（${SEASON_RACES}${tr('戦まで）')}`;
  return `${head}　${tr(CLASS_LABEL[c.stage === 'retired' ? 'kessho' : c.stage])}`;
}

/**
 * 自動マッチング: このレースの相手を、サーバーに決めてもらう（同じ段を走ったほかの人のカモ）。
 * サーバーにつながらない・3秒で返事がないときは、相手なし（CPU だけ）。
 */
async function fetchMatch(c: Career): Promise<{ id: number; rivals: Rival[] } | null> {
  if (!online) return null;
  try {
    const signal = AbortSignal.timeout(MATCH_TIMEOUT_MS);
    const res = await fetch('/api/kamo/match', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({ date: c.date, eggNo: c.eggNo, raceNo: c.races.length, stage: c.stage }),
    });
    if (!res.ok) return null;
    const m = (await res.json()) as { id?: unknown; rivals?: unknown };
    return typeof m.id === 'number' && Array.isArray(m.rivals) ? { id: m.id, rivals: m.rivals as Rival[] } : null;
  } catch {
    return null;
  }
}

/** 下見所。出るレース・調教・エサを選んで、出走表を見てから走らせる（相手はサーバーに先に聞いておく）。 */
function paddock(): void {
  const c = career!;
  const opts = raceOptions(c, KEY);
  // 自動マッチング: 開いたらすぐサーバーに相手を聞いておき、出走表を初めて出すときに「マッチング中」の演出で見せる
  let match: { id: number; rivals: Rival[] } | null = null;
  let matched = false;
  let revealing = false;
  // 調教のコツを足したカモ（コツがそろえば、そのわざがこのレースから効く）
  let cr: Career = c;
  const matchP = fetchMatch(c);
  const foodHistory = c.races.map((r) => r.food).filter((f): f is Food => !!f);
  let option: RaceOption | null = opts.length === 1 ? opts[0]! : null;
  let training: Training | null = null;
  /** いっしょに走る調教の相手（D160。今日の卵だけ）。 */
  let partner: Partner | null = null;
  let food: Food | null = null;
  let mood: FoodMood | null = null;
  let mot: Motivation = c.motivation;
  const lastTraining = c.races.length ? c.races[c.races.length - 1]!.training : null;
  /** 出走表の下見に使うカモ（エサでその1戦だけ変わる気質。サーバーの prepareTurn と同じ。D158）。 */
  const prepCareer = (): Career => (food ? { ...cr, ability: foodRaceEffect(cr.ability, food).ability } : cr);
  /** エサと相手で、その1戦だけ変わる調子（D158・D160）。 */
  const extraCond = (): number =>
    (food ? foodRaceEffect(cr.ability, food).cond : 0) + (training && trainedSection(training) ? partnerEffect(c, partner ?? undefined).cond : 0);
  /** 調教の効き目（速＝今日の速さ・伸＝能力の伸び・気＝やる気。シンプルな作戦の手がかり。D163）。 */
  const trainFx = (t: Training): Fx => {
    if (!option) return [];
    if (t === 'rest')
      return [
        ['速', 1],
        ['気', 1],
      ];
    // ふれあう（D196）: 速さも伸びもないが、信頼が上がる（読みメモが増える）
    if (t === 'fureai')
      return t === lastTraining
        ? [
            ['信', 1],
            ['気', -1],
          ]
        : [['信', 1]];
    const rec = recommendedTraining(option.course);
    const on = option.course.segments.some((g) => g.kind === t);
    const out: Fx = [];
    if (on) out.push(['速', rec === t ? 2 : 1]);
    out.push(['伸', 1]);
    if (t === lastTraining) out.push(['気', -1]);
    return out;
  };
  /** いま選んでいるもので、今日のレースがどうなるかの見通し（D163）。 */
  const showOutlook = () => {
    const el = app.querySelector<HTMLElement>('[data-outlook]');
    if (!el) return;
    if (!option || !training) {
      el.replaceChildren();
      return;
    }
    const pe = trainedSection(training) ? partnerEffect(c, partner ?? undefined) : null;
    const spd =
      (trainFx(training).find((x) => x[0] === '速')?.[1] ?? 0) +
      (food ? (foodFx(food, lovedFoods.has(food), foodStreak(food)).find((x) => x[0] === '速')?.[1] ?? 0) : 0) +
      (pe && pe.cond < 0 ? -1 : 0);
    const grow = !trainedSection(training) ? 0 : Math.min(GROW_RATE_MAX, growRate(food ?? undefined) * (pe?.grow ?? 1));
    const m = mot - c.motivation;
    const arrow = (v: number) => (v > 0 ? '↑'.repeat(Math.min(ARROW_MAX, v)) : v < 0 ? '↓'.repeat(Math.min(ARROW_MAX, -v)) : '→');
    el.innerHTML = enPunct(
      `<b class="dot">${tr('見通し')}</b>　${tr('今日の速さ')} <b class="${spd > 0 ? 'up' : spd < 0 ? 'down' : ''}">${arrow(spd)}</b>　${tr('伸び')} <b>${grow ? `×${grow}` : tr('なし')}</b>　${tr('やる気')} <b class="${m > 0 ? 'up' : m < 0 ? 'down' : ''}">${arrow(m)}</b>`,
    );
  };
  /** いっしょに走る相手の欄（カモ小屋の引退したカモ。今日もう走った相手は出さない。段の高い順に6羽。D160）。 */
  const fillPartners = async () => {
    const box = app.querySelector('[data-partner]');
    if (!box) return;
    const used = new Set(c.races.map((r) => r.partner?.id).filter((x): x is number => x !== undefined));
    const list = (await loadStable()).filter((d) => !used.has(d.id)).slice(0, PARTNER_SHOW);
    if (!list.length) return;
    const now = careerStep(c);
    const effect = (step: number) =>
      step > now ? tr('格上：調教の伸び1.5倍。ついていくのに疲れる') : step === now ? tr('同じ段：調教の伸び1.25倍') : tr('格下：伸びはふつう');
    box.innerHTML = enPunct(
      `<div class="small dot">${tr('いっしょに走る相手（カモ小屋のカモ。なくてもよい）')}</div><div class="train partner-row"><button class="chip" data-pt="" aria-pressed="true">${tr('なし')}</button>${list
        .map(
          (d) =>
            `<button class="chip partner" data-pt="${d.id}:${d.hcap}" aria-pressed="false">${duck(d.look, 0, 1)}${esc(d.name)}<span class="small">${hcapLabel(d.hcap)}</span><span class="fx">${fxHtml(
              d.hcap > now
                ? [
                    ['速', -1],
                    ['伸', 1],
                  ]
                : d.hcap === now
                  ? [['伸', 1]]
                  : [],
            )}</span></button>`,
        )
        .join('')}</div><div class="small muted" data-pt-note></div>`,
    );
    box.querySelectorAll<HTMLButtonElement>('[data-pt]').forEach((b) =>
      b.addEventListener('click', () => {
        if (training) return;
        const [id, step] = (b.dataset.pt ?? '').split(':').map(Number);
        partner = id && step !== undefined ? { id, step } : null;
        box.querySelectorAll('[data-pt]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        const note = box.querySelector('[data-pt-note]');
        if (note) note.textContent = partner ? `${effect(partner.step)}${tr('（休む日は、いっしょに走れません）')}` : '';
        sfx('tap');
        showOutlook();
      }),
    );
  };
  /** 版2（D204）: 夜の KAMO CUP を待っているあいだは、G1 の札は選べない（G2・G3 は走れる）。 */
  const g1Blocked = (k: number): boolean => c.eggNo === 0 && !!season?.g1Wait && opts[k]?.grade === 'kessho';
  /** カモとの信頼（ふれあうをした数。読みメモの中身が増える。D196）。 */
  const trust = trustOf(c.races);
  const memo = readMemo(
    c.races.map((r) => r.clues ?? {}),
    trust,
  );
  let feel: Clues['feel'] = null;
  let loveSection: Clues['loveSection'] = null;
  let traitSeen: Quirk | null = null;
  // 作戦を選べるか（L から。版2からは未勝利戦の2戦目から。D202）
  const tournament = canPickTactic(c);
  let tactic: Tactic = 'jizai';
  /** 「おすすめで決める」を押した（出走表がそろったら、作戦も目安のとおりにする）。 */
  let autoTactic = false;
  /** おすすめで選ぶエサ（調教のアニメーションが終わってから選ぶ。調教とエサのようすを順に見せる。D194）。 */
  let autoFood: Food | null = null;
  /** 次に選ぶところへ画面を送る（もう見えていれば動かさない）。 */
  let lastStep: string | null = 'start';
  const nextStep = (sel: string | null) => {
    if (sel === lastStep) return;
    // 開いたときは動かさない（上の「おすすめで決める」とヒントのスイッチを見せる）
    const opening = lastStep === 'start';
    lastStep = sel;
    if (opening) return;
    if (sel) app.querySelector(sel)?.closest('section')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  };
  // 最初のレースは、読むものがまだないので、読みメモとレースの合いそう度を出さず、選ぶのは調教とエサだけ
  const first = c.races.length === 0;
  // はじめての人の1戦目（D183）: 卵 → 名前 → 出走の3タップ。レース・調教・エサはおすすめで決めて、選ぶ欄はしまう（2戦目から出す）
  const album0 = loadAlbum();
  const easy = first && album0.days.length === 0 && album0.raised.length === 0;
  /** 見出しの番号（はじめての1戦目はレースの欄をしまうので、調教から 1 にする。仮想ユーザーのレビュー 2026-11-21）。 */
  const stepNo = (k: number): number => (easy ? k - 1 : k);
  const hints = hintsOn();
  const waitText = opts.length > 1 ? tr('レース・調教・エサを選ぶと出走') : tr('調教とエサを選ぶと出走');
  const lovedFoods = new Set(c.races.filter((x) => x.food && x.clues?.loveSection).map((x) => x.food!));
  const foodStreak = (f: Food) => {
    let n = 0;
    for (let k = foodHistory.length - 1; k >= 0 && foodHistory[k] === f; k--) n++;
    return n;
  };
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${esc(stageTitle(c))}</div>
    <div class="hint-toggle adv"><span class="small dot">${tr('ヒント')}</span><button class="hint-sw dot" data-hints aria-pressed="${!hints}" aria-label="${hints ? tr('ヒントをなしにする') : tr('ヒントをありにする')}"><span class="${hints ? 'cur' : ''}">ON</span><span class="${hints ? '' : 'cur'}">OFF</span></button><span class="small muted">${hints ? tr('おすすめの札が出ます') : tr('自分で読む（引退カードに「自力読み」の印）')}</span></div>
    ${c.eggNo > 0 && c.stage === 'kessho' && online ? '<div data-extra-offer></div>' : ''}
    ${hints ? `<div class="auto-pick adv"><button class="btn yellow dot" data-auto>${tr('おすすめで決める')}</button><span class="small muted">${tr('ヒントのとおりに選びます。あとは「出走！」を押すだけ')}</span></div>` : ''}
    ${
      first
        ? `<section class="frame first-run"><h2>${duck(c.look, 0, 2)}${esc(c.name)}${tr('、はじめての出走')}</h2>
      <div class="mot-row">${tr('やる気')} <span data-mot>${motivationTag(c.motivation)}</span><span class="small muted" data-mot-note></span></div>
      <div class="first-guide">${easy ? `${tr('はじめは、おすすめの調教とエサで走ります。')}<b>${tr('出走！')}</b>${tr('を押すだけ。走りを見れば、得意なことが分かってきます')}` : `${tr('調教とエサを選んで、')}<b>${tr('出走！')}</b>　${tr('走りを見れば、得意なことが分かってきます')}`}</div></section>`
        : `<section class="frame"><h2>${duck(c.look, 0, 2)}${esc(c.name)}${tr('のこれまで')}</h2>${stripHtml(c)}
      <div class="mot-row">${tr('やる気')} <span data-mot>${motivationTag(c.motivation)}</span><span class="small muted" data-mot-note>${tr('好物・休み・勝利で上がる')}</span></div>
      <div class="waza-row" data-waza-row>${wazaRow(c)}</div>
      <div class="small muted">${lang === 'en' ? `Race ${c.races.length + 1} · Prize` : `${c.races.length + 1}レース目　賞金`} ${c.prize} pt${foodHistory.length ? `${lang === 'en' ? ' · ' : '　'}${tr('エサ：')}${foodHistory.map((f) => tr(FOOD_LABEL[f])).join(lang === 'en' ? ', ' : '・')}` : ''}${lastTraining ? `${lang === 'en' ? ' · ' : '　'}${tr('前の調教：')}${tr(TRAINING_LABEL[lastTraining])}` : ''}</div></section>`
    }
    ${first ? '' : memoHtml(memo, hints, trust, growthNote(c, trust))}
    <section class="frame step-box adv" data-step="1"><h2><span class="stepno dot">1</span>${opts.length > 1 ? tr('出るレースを選ぶ') : tr('このレースに出ます')}</h2>
      <div class="opts-list">${opts
        .map(
          (
            o,
            i,
          ) => `<button class="race-opt" data-o="${i}" aria-pressed="${opts.length === 1}"${g1Blocked(i) ? ' disabled' : ''}>${o.grade && classIndex(o.grade) > classIndex(c.stage) ? `<span class="tag up-tag dot">${tr('格上挑戦')}</span>` : ''}${g1Blocked(i) ? `<span class="small muted">${tr('G1 は今夜21時の KAMO CUP のあと')}</span>` : ''}
        ${titleOf(o.grade ?? c.stage, o.title) ? `<span class="race-name dot">${esc(titleOf(o.grade ?? c.stage, o.title))}</span>` : ''}<span class="ro-head">${o.grade || c.stage === 'yosen' || c.stage === 'kessho' ? `<span class="tag grade ${o.grade ?? c.stage}">${STAGE_LABEL[o.grade ?? c.stage]}</span>` : ''}<b>${esc(tr(o.course.name))}</b>${weatherTag(o.weather)}${goingTag(o.going)}</span>${courseBar(o.course)}${
          first
            ? ''
            : !hints
              ? `<span class="small muted">${esc(tr(o.course.note))}</span>`
              : (() => {
                  const fit = optionFit(memo, o);
                  return `<span class="fit f${fit.mark === '？' ? 0 : MARK_CLASS[fit.mark]} dot">${tr(fit.label)}</span><span class="small muted">${esc(tr(o.course.note))}。${esc(trx(fit.why))}</span>`;
                })()
        }</button>`,
        )
        .join('')}</div></section>
    <section class="frame step-box" data-step="2"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.train)}</span>${easy ? tr('調教（おすすめ）') : tr('調教（1つ選ぶ）')}</h2>
      <div class="small muted fx-legend adv">${tr(first ? '速＝今日のレースの速さ　伸＝能力の伸び　気＝やる気' : '速＝今日のレースの速さ　伸＝能力の伸び　気＝やる気　信＝信頼（読みメモが増える）')}</div>
      ${c.eggNo === 0 && online ? '<div class="adv" data-partner></div>' : ''}
      <div class="train adv">${(first ? (['run', 'swim', 'fly', 'rest'] as Training[]) : (['run', 'swim', 'fly', 'rest', 'fureai'] as Training[])).map((t) => `<button class="chip big" data-t="${t}" aria-pressed="false" ${option ? '' : 'disabled'}>${tr(TRAINING_LABEL[t])}<span class="fx" data-fx></span></button>`).join('')}</div>
      ${hints ? `<div class="small tag-legend adv"><span class="lg rec dot">${tr('効く')}</span>${tr('今日のレースで速くなる')}<span class="lg ex dot">${tr('読める')}</span>${tr('得意・苦手がはっきり分かる（次のレース選びに）')}</div>` : ''}
      <div class="small train-hint adv" data-train-hint>${tr('レースを選ぶと、おすすめが出ます')}</div>
      <div class="mini-box hide" data-mini-train><canvas data-c-train style="width:${MINI_W * miniScale()}px;height:${MINI_H * miniScale()}px"></canvas></div>
      <div class="feel" data-feel-train></div></section>
    <section class="frame step-box" data-step="3"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.food)}</span>${tr('エサをあげる')}</h2>
      <div class="train adv">${foodChoices(c)
        .map((f) => foodChip(c, f, !!option, fxHtml(foodFx(f, lovedFoods.has(f), foodStreak(f)))))
        .join('')}</div>
      <div class="small adv">${tr('パンは空・小魚は水・青菜は陸が得意なカモの好物になりやすい。同じエサが続くとすねる')}</div>
      <div class="adv">${foodNotes(c)}</div>
      <div class="mini-box hide" data-mini-food><canvas data-c-food style="width:${MINI_W * miniScale()}px;height:${MINI_H * miniScale()}px"></canvas></div>
      <div class="feel" data-feel-food></div></section>
    <div data-field></div>
     <div class="outlook small adv" data-outlook></div>
     <div class="go-dock"><button class="go dot" data-start disabled>${waitText}</button></div><div class="small center err" data-go-err></div>`);
  const goBtn = app.querySelector<HTMLButtonElement>('[data-start]')!;
  if (app.querySelector('[data-extra-offer]')) void fillExtraOffer();
  app.querySelector<HTMLDetailsElement>('[data-memo]')?.addEventListener('toggle', (ev) => setMemoOpen((ev.currentTarget as HTMLDetailsElement).open));
  let fieldInfo: { field: Entrant[]; option: RaceOption; marks: string[]; odds: number[] | null; crowd: number[] | null } | null = null;
  let betLane: number | null = null;
  let trained = false;
  let fed = false;

  /** やる気を出し直す（調教とエサが決まったら）。 */
  const showMot = () => {
    const r0 = motivationPrep(c.motivation, trained ? training : null, lastTraining, fed ? mood : null, fed ? food : null, c.ability);
    // いっしょに走る調教（D160）: 調教を終えたら、性格でやる気が動く（サーバーの prepareTurn と同じ）
    const pe = trained ? partnerEffect(c, partner ?? undefined) : null;
    const r = { m: clampMotivation(r0.m + (pe?.mot ?? 0)), notes: pe?.note ? [...r0.notes, pe.note] : r0.notes };
    mot = r.m;
    app.querySelector('[data-mot]')!.innerHTML =
      motivationTag(mot) +
      (mot !== c.motivation ? `<span class="mot-change ${mot > c.motivation ? 'up' : 'down'} dot">${mot > c.motivation ? 'UP!' : '↓'}</span>` : '');
    if (r.notes.length) app.querySelector('[data-mot-note]')!.textContent = r.notes.map(trx).join(lang === 'en' ? '. ' : '。');
  };
  // エサの札（分かっている好物と、続けたときにすねる確率）。札の効き目の印にも使うので、画面を描く前に
  app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => {
    const f = b.dataset.f as Food;
    const st = foodStreak(f);
    const tag = st >= 2 ? `${tr('すねる')}${st >= SULK_STREAK_HIGH ? SULK_TENTHS_HIGH : SULK_TENTHS_LOW}${tr('割')}` : lovedFoods.has(f) ? tr('好物') : '';
    if (tag) b.dataset.tag = tag;
    b.classList.toggle('risk', st >= 2);
    b.classList.toggle('rec', !st && lovedFoods.has(f));
  });
  const refresh = () => {
    if (option) {
      // 調教は「今日のレースに効く」か「まだ分からない区間を読む」かを選ぶ（答えを1つにしない）
      const rec = hints ? recommendedTraining(option.course) : null;
      // まだ調教していない区間（調教の手ごたえで、得意・苦手がいちばんはっきり分かる）
      const trainedBefore = new Set(c.races.map((x) => x.training));
      const unread = first || !hints ? [] : SECTIONS.filter((x) => !trainedBefore.has(x) && x !== rec);
      app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => {
        const t = b.dataset.t as Training;
        const tag = rec && t === rec ? tr('効く') : (unread as string[]).includes(t) ? tr('読める') : '';
        b.classList.toggle('rec', tag === tr('効く'));
        b.classList.toggle('explore', tag === tr('読める'));
        if (tag) b.dataset.tag = tag;
        else delete b.dataset.tag;
        const fx = b.querySelector('[data-fx]');
        if (fx) fx.innerHTML = fxHtml(trainFx(t));
      });
      const hint = app.querySelector('[data-train-hint]')!;
      const lines: string[] = [];
      if (!hints) lines.push(tr('ヒントなし。コースの帯と読みメモを見て、自分で選ぶ'));
      else if (!rec) lines.push(tr('3つの区間が同じ長さ。今日の効き目はどれも同じ'));
      else {
        const len = option.course.segments.filter((g) => g.kind === rec).reduce((a, g) => a + g.len, 0);
        lines.push(
          `<b>${tr('効く')}</b> ${tr(TRAINING_LABEL[rec])}（${tr(SECTION_LABEL[rec])}${tr('がいちばん長い')} ${len}m）${rec === lastTraining ? tr('。ただし前と同じなので、やる気が下がる') : ''}`,
        );
      }
      if (unread.length)
        lines.push(
          `<b class="ex">${tr('読める')}</b> ${unread.map((x) => tr(TRAINING_LABEL[x])).join('・')}（${unread.map((x) => tr(SECTION_LABEL[x])).join('・')}${tr('はまだ調教していない。手ごたえで得意・苦手がはっきり分かり、次のレース選びに効く）')}`,
        );
      hint.innerHTML = enPunct(lines.join('<br>'));
    }
    const ready = option && training && food && trained && fed && matched;
    showOutlook();
    goBtn.disabled = !ready;
    const missing = [!option ? tr('レース') : '', !training ? tr('調教') : '', !food ? tr('エサ') : ''].filter(Boolean);
    goBtn.textContent = ready
      ? tr('出走！')
      : missing.length
        ? tr('{x}を選ぶと出走', { x: missing.join(lang === 'en' ? ' & ' : '・') })
        : !trained || !fed
          ? tr('ようすを見ています…')
          : tr('マッチング中');
    // 次に選ぶところを光らせる（D194。いま何を選ぶかが分かるように）。全部決まったら「出走！」を光らせる
    const nowSel = !option ? '[data-o]' : !training ? '[data-t]' : !food ? '[data-f]' : null;
    // 出走前を1つずつに（D194。持ち主の「一画面に全部入れる必要ある？」）: まだの欄はしまい、済んだ欄は選んだものだけに縮める（アニメーションが終わってから縮める）
    const stepNow = !option ? PADDOCK_STEP.race : !trained ? PADDOCK_STEP.train : !fed ? PADDOCK_STEP.food : PADDOCK_STEP.field;
    app.querySelectorAll<HTMLElement>('.step-box[data-step]').forEach((sec) => {
      const k = Number(sec.dataset.step);
      sec.classList.toggle('later', k > stepNow);
      sec.classList.toggle('done', k < stepNow);
    });
    app.querySelectorAll('.step-box.now').forEach((x) => x.classList.remove('now'));
    if (nowSel) app.querySelector(nowSel)?.closest('section')?.classList.add('now');
    goBtn.classList.toggle('now', !!ready);
    // 選んだら、次に選ぶところへ画面を送る（下に隠れて迷わないように。D137）
    if (!ready) nextStep(!option ? null : !training ? '[data-t]' : !food ? '[data-f]' : null);
    if (!option || !training) {
      app.querySelector('[data-field]')!.replaceChildren();
      return;
    }
    if (!matched) {
      // 調教とエサが済んでから、マッチングの演出を見せる（その前は出走表を出さない）
      if (!trained || !fed) {
        app.querySelector('[data-field]')!.replaceChildren();
        return;
      }
      if (!revealing) void revealMatch(option, training);
      return;
    }
    const { field } = nextField(prepCareer(), KEY, training, option, mot * MOTIVATION_SPEED + extraCond(), tactic, match?.rivals ?? []);
    // パドックの気配の種（D157）
    const pdSeed = option.seed;
    const marks = newspaperMarks(field, option.seed + MARKS_SEED_SHIFT, option.course);
    const final = c.stage === 'kessho';
    const bets = final ? crowdBets(marks, option.seed + CROWD_SEED_SHIFT) : null;
    const odds = bets ? parimutuelOdds(bets.stakes) : null;
    fieldInfo = { field, option, marks, odds, crowd: bets?.counts ?? null };
    const advice = tournament && hints ? tacticAdvice(field, memo) : null;
    if (advice && autoTactic) {
      autoTactic = false;
      tactic = advice.pick;
      refresh();
      return;
    }
    app.querySelector('[data-field]')!.innerHTML = `
      <section class="frame"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.field)}</span>${tr('出走表')}　${esc(tr(option.course.name))} ${weatherTag(option.weather)}</h2>
        <table class="entries">${field
          .map(
            (e, i) => `<tr class="${e.isPlayer ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${lookDuck(e, pdSeed, field.length, 2)}</td>
          <td>${esc(e.name)}${e.isPlayer ? tr('<span class="tag yellow">あなた</span>') : ''}${e.nemesis ? `<span class="tag red">${tr('宿敵')}</span>` : ''}${e.mate ? `<span class="tag sky">${tr('仲間')}</span>` : ''}${paddockTagHtml(e, pdSeed)}<div class="owner">${e.isPlayer ? tr('あなたのカモ') : e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : tr('CPU のカモ')}</div></td>
          ${tournament ? `<td class="tac dot ${e.tactic === 'senko' ? 'senko' : ''}">${tr(TACTIC_LABEL[e.tactic ?? 'jizai'])}</td>` : ''}<td class="mark dot">${markIcon(marks[i])}</td>${odds ? `<td class="r dot">${odds[i]!.toFixed(1)}${tr('倍')}</td>` : ''}</tr>`,
          )
          .join('')}</table>
        ${paddockHtml(field, pdSeed)}
        <details class="paddock"><summary class="small dot">${tr('見かた')}</summary><div class="small muted">${markLegend()}${tr('持ち主のいるカモは、ほかの人が同じ段で走らせたカモ（自動マッチング）。持ち主のないカモは CPU。')}${final ? tr('倍率は見物人300人（試作の仮の人たち）の賭けから。') : ''}</div></details></section>
      ${
        tournament
          ? `<section class="frame step-box"><h2><span class="stepno dot">5</span>${tr('作戦')}</h2>
        <div class="train">${TACTICS.map((t) => `<button class="chip big tac-btn" data-tac="${t}" aria-pressed="${t === tactic}">${tr(TACTIC_LABEL[t])}<span class="tac-plain">${tr(TACTIC_PLAIN[t])}</span></button>`).join('')}</div>
        <div class="small">${esc(tr(TACTIC_LABEL[tactic]))}${tr('：')}${esc(tr(TACTIC_NOTE[tactic]))}</div>
        ${advice ? `<div class="small train-hint">${px('kuma', 1)}${esc(trx(advice.text))}</div>` : ''}</section>`
          : ''
      }
      ${
        final
          ? `<section class="frame bet"><h2>${tr('KAMO CUP（G1）を予想する')}</h2>${formGuide(field)}
        <div class="final-forms">${field.map((e) => `<div class="ff"><span class="dot">${laneChip(e.lane)} ${esc(e.name)}${e.isPlayer ? tr('<span class="tag yellow">あなた</span>') : ''}</span>${e.isPlayer ? '' : formHtml(pastRuns(e, `${c.date}:${c.eggNo}:${c.races.length}`), e)}</div>`).join('')}</div>
        <div class="train">${field.map((e) => `<button class="chip big" data-b="${e.lane}" aria-pressed="${betLane === e.lane}">${e.lane} ${esc(e.name)}</button>`).join('')}</div>
        <div class="small muted">${tr('当てた人が少ないほど、もらえる pt が多い（1日1回、100pt 分の予想。外れても減らない）。')}</div></section>`
          : ''
      }`;
    app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
      b.addEventListener('click', () => {
        betLane = Number(b.dataset.b);
        app.querySelectorAll('[data-b]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }),
    );
    app.querySelectorAll<HTMLButtonElement>('[data-tac]').forEach((b) =>
      b.addEventListener('click', () => {
        tactic = b.dataset.tac as Tactic;
        refresh();
      }),
    );
  };

  app.querySelectorAll<HTMLButtonElement>('[data-o]').forEach((b) =>
    b.addEventListener('click', () => {
      option = opts[Number(b.dataset.o)]!;
      app.querySelectorAll('[data-o]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (!training) app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((x) => (x.disabled = false));
      if (!food) app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((x) => (x.disabled = x.dataset.locked === '1'));
      refresh();
    }),
  );
  // 調教は1回だけ（選び直しで手ごたえを何度も見られないようにする）
  app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) =>
    b.addEventListener('click', () => {
      if (training) return;
      const t = b.dataset.t as Training;
      training = t;
      if (!trainedSection(t)) partner = null;
      app.querySelectorAll<HTMLButtonElement>('[data-pt]').forEach((x) => (x.disabled = true));
      app.querySelector<HTMLButtonElement>('[data-hints]')!.disabled = true;
      const auto = app.querySelector<HTMLButtonElement>('[data-auto]');
      if (auto) auto.disabled = true;
      app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((x) => {
        x.setAttribute('aria-pressed', String(x === b));
        x.disabled = x !== b;
      });
      const feelEl = app.querySelector<HTMLElement>('[data-feel-train]')!;
      app.querySelector<HTMLElement>('[data-mini-train]')!.classList.remove('hide');
      playMini(app.querySelector('[data-c-train]')!, { type: 'train', t }, c.look, COLORS, () => {
        const f = trainingFeel(c.ability, t, hashFor(c, 'train'));
        const sec = trainedSection(t);
        feel = sec ? { section: sec, mark: f.mark } : null;
        // 手ごたえの星は、文字の星の記号（スマホで絵文字になることがある）ではなく、ドット絵の星を3つ（光らない星は灰色。D177）
        const lit = FEEL_STARS[f.mark];
        const stars = [0, 1, 2].map((k) => px('star', 2, { gray: k >= lit })).join('');
        // ときどき、練習のようすに性格がのぞく（読みメモの性格の手がかり）
        const th = traitHint(c.ability, hashFor(c, 'trait'));
        traitSeen = th?.trait ?? null;
        feelEl.innerHTML = enPunct(
          `<span class="feel-mark stars dot m${MARK_CLASS[f.mark]}">${t === 'rest' ? 'zzz' : t === 'fureai' ? px('heart', 2) : stars}</span><span>${esc(trx(f.text))}${sec ? `<br><span class="spark dot">＋ ${tr(SECTION_LABEL[sec])}${tr('が少し身についた')}</span>` : t === 'fureai' ? `<br>${trustUpText(trust)}` : ''}${th ? `<br><span class="peek">${tr('性格のかけら：')}${esc(trx(th.text))}</span>` : ''}</span>`,
        );
        // 調教のコツ（2つそろうと、わざを覚える）
        const ks = trainKotsu(c, KEY, t, f.mark);
        cr = ks.ready;
        if (ks.kotsu) {
          const name = esc(tr(WAZA_NAME[ks.kotsu.waza]));
          feelEl.insertAdjacentHTML(
            'beforeend',
            enPunct(
              ks.learnedNow
                ? `<div class="kotsu learned"><span class="dot">${tr('わざを覚えた！')}</span> <b>${name}</b><div class="small">${esc(wazaEffect(ks.kotsu.waza))}${tr('（このレースから効く）')}</div></div>`
                : `<div class="kotsu"><span class="dot">${tr('コツをつかんだ！')}</span> <b>${name}</b> <span class="kotsu-pips">${kotsuPips(ks.kotsu.count)}</span><div class="small muted">${tr('同じコツをもう1つつかむと覚える')}</div></div>`,
            ),
          );
          const row = app.querySelector('[data-waza-row]');
          if (row) row.innerHTML = wazaRow(cr);
        }
        trained = true;
        sfx(ks.learnedNow ? 'levelup' : 'reward');
        showMot();
        refresh();
        // おすすめで決めたときは、調教のようすを見せ終わってから、エサを選ぶ（D194）
        if (autoFood) {
          const next = autoFood;
          autoFood = null;
          window.setTimeout(() => app.querySelector<HTMLButtonElement>(`[data-f="${next}"]`)?.click(), AUTO_FOOD_DELAY_MS);
        }
      });
      refresh();
    }),
  );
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
      mood = r.mood;
      loveSection = r.hint;
      const feelEl = app.querySelector<HTMLElement>('[data-feel-food]')!;
      app.querySelector<HTMLElement>('[data-mini-food]')!.classList.remove('hide');
      playMini(app.querySelector('[data-c-food]')!, { type: 'food', f, mood: r.mood }, c.look, COLORS, () => {
        const mark = r.mood === 'love' ? px('heart', HEART_SCALE) : r.mood === 'sulk' ? '×' : '○';
        const effect = r.mood === 'love' ? tr('＋ やる気が上がった') : r.mood === 'sulk' ? tr('－ やる気が下がった') : tr('おなかいっぱい');
        feelEl.innerHTML = enPunct(
          `<span class="feel-mark dot m${MOOD_CLASS[r.mood]}">${mark}</span><span>${esc(trx(r.text))}<br><span class="spark dot ${r.mood === 'sulk' ? 'down' : ''}">${effect}</span></span>`,
        );
        fed = true;
        sfx(r.mood === 'sulk' ? 'sulk' : 'eat');
        showMot();
        refresh();
      });
      refresh();
    }),
  );
  app.querySelector<HTMLButtonElement>('[data-hints]')!.addEventListener('click', () => {
    if (training || food) return;
    setHints(!hints);
    paddock();
  });
  // おすすめで決める（D137）: ヒントの札のとおりに、レース（合いそうがいちばん高い）→ 調教（効く）→ エサ（好物。分からなければ、いちばん長い区間に合うエサ。すねるものはさける）→ 作戦（目安）を選ぶ
  /** おすすめで決める（ボタンと、はじめての人の1戦目の両方から呼ぶ）。 */
  const autoPick = () => {
    if (training || food) return;
    const btn = app.querySelector<HTMLButtonElement>('[data-auto]');
    if (btn) btn.disabled = true;
    if (!option) {
      const rank = (k: number) => {
        const m = first ? '' : optionFit(memo, opts[k]!).mark;
        return FIT_RANK[m] ?? 1;
      };
      let best = opts.findIndex((_, k) => !g1Blocked(k));
      for (let k = best + 1; k < opts.length; k++) if (!g1Blocked(k) && rank(k) > rank(best)) best = k;
      app.querySelector<HTMLButtonElement>(`[data-o="${best}"]`)?.click();
    }
    const o = option ?? opts[0]!;
    const rec = recommendedTraining(o.course) ?? o.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
    const t: Training = rec;
    const longest = o.course.segments.reduce((x, g) => (g.len > x.len ? g : x)).kind;
    const ok = (f: Food) => foodStreak(f) < 2;
    const f =
      BASE_FOODS.find((x) => lovedFoods.has(x) && ok(x)) ??
      BASE_FOODS.find((x) => FOOD_SECTION[x] === longest && ok(x)) ??
      BASE_FOODS.find((x) => foodStreak(x) === 0)!;
    autoTactic = true;
    autoFood = f;
    app.querySelector<HTMLButtonElement>(`[data-t="${t}"]`)?.click();
  };
  app.querySelector<HTMLButtonElement>('[data-auto]')?.addEventListener('click', () => {
    sfx('tap');
    autoPick();
  });
  // はじめての人の1戦目: 選ぶ欄をしまって、おすすめで決める（出走表とやる気は見える。D183）
  if (easy) {
    app.querySelectorAll('.adv').forEach((el) => el.classList.add('hide'));
    app.querySelector('.first-run')?.setAttribute('data-easy', '');
    autoPick();
  }
  goBtn.addEventListener('click', async () => {
    if (!fieldInfo || !training || !food || goBtn.dataset.done) return;
    goBtn.dataset.done = '1';
    const o = fieldInfo.option;
    const choice: TurnChoice = {
      option: opts.indexOf(o),
      training,
      food,
      ...(partner && trainedSection(training) ? { partner } : {}),
      ...(tournament ? { tactic } : {}),
      ...(match ? { match: match.id } : {}),
      ...(hints ? {} : { nohint: true }),
    };
    if (match) rivalLog[String(match.id)] = match.rivals;
    if (c.races.length === 1 && c.eggNo === 0) count('race2');
    // 今週の卵: サーバーが同じ手順で再現して残す（枠がない・通信できないときは走らない）
    if (c.eggNo === 0) {
      const err = await seasonPost('/api/kamo/season/turn', { week: c.date, name: c.name, turn: choice });
      if (err) {
        app.querySelector('[data-go-err]')!.textContent = err;
        delete goBtn.dataset.done;
        return;
      }
      saveAlbum(addDay(loadAlbum(), season?.today ?? date));
      // pt のエサを使ったら、財布を読み直す（D158）
      if (PREMIUM_FOODS.includes(choice.food)) void refreshWallet();
    }
    const out = playTurn(c, KEY, choice, true, match?.rivals ?? []);
    turnLog.push(choice);
    raceScreen(out.prep.field, out.result, {
      outcome: out,
      ...(o.going ? { going: o.going } : {}),
      title: titleOf(o.grade ?? c.stage, o.title) ? titleWithGrade(o.grade ?? c.stage, o.title) : stageTitle(c),
      course: o.course,
      weather: o.weather,
      training,
      food,
      marks: fieldInfo.marks,
      bet: betLane,
      odds: fieldInfo.odds,
      crowd: fieldInfo.crowd,
      feel,
      loveSection,
      motivation: mot,
      tactic: tournament ? tactic : undefined,
      traitSeen,
    });
  });
  refresh();
  void fillPartners();
  /**
   * マッチングの演出: 6つの枠に自分と「？」の影を並べ、相手が見つかったら1羽ずつ見せる（最低1.2秒は見せる）。
   * 終わったら、ふつうの出走表にする。
   */
  async function revealMatch(o: RaceOption, tr0: Training): Promise<void> {
    revealing = true;
    const box = app.querySelector<HTMLElement>('[data-field]')!;
    // 枠の並び（自分の枠は相手によらず決まる）
    const base = nextField(prepCareer(), KEY, tr0, o, mot * MOTIVATION_SPEED + extraCond(), tactic).field;
    box.innerHTML =
      enPunct(`<section class="frame matching"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.field)}</span>${tr('出走表')}　<span class="dot match-title" data-mtitle>${tr('マッチング中')}</span></h2>
      <table class="entries">${base
        .map(
          (e) => `<tr class="${e.isPlayer ? 'me' : 'waiting'}" data-lane="${e.lane}"><td>${laneChip(e.lane)}</td>
        <td>${e.isPlayer ? duck(e.look, e.lane, 2) : `<span class="shadow">${duck(0, e.lane, 2)}</span>`}</td>
        <td>${e.isPlayer ? `${esc(e.name)}<span class="tag yellow">${tr('あなた')}</span>` : `<span class="muted">${tr('探しています…')}</span>`}</td></tr>`,
        )
        .join('')}</table>
      <div class="small muted" data-msum>${tr('同じ段を走った、ほかの人のカモを探しています')}</div></section>`);
    box.scrollIntoView({ block: 'center' });
    const dots = window.setInterval(() => {
      const el = app.querySelector('[data-mtitle]');
      if (el) el.textContent = tr('マッチング中') + '.'.repeat((Math.floor(Date.now() / MATCH_DOTS_STEP_MS) % MATCH_DOTS_MAX) + 1);
    }, MATCH_DOTS_STEP_MS);
    const [m] = await Promise.all([matchP, new Promise((r) => setTimeout(r, MATCH_MIN_MS))]);
    if (!app.contains(box)) {
      window.clearInterval(dots);
      return;
    }
    match = m;
    const field = nextField(prepCareer(), KEY, tr0, o, mot * MOTIVATION_SPEED + extraCond(), tactic, m?.rivals ?? []).field;
    // 1羽ずつ見せる
    for (const e of field) {
      if (e.isPlayer) continue;
      await new Promise((r) => setTimeout(r, MATCH_ROW_STEP_MS));
      const row = app.querySelector<HTMLElement>(`[data-lane="${e.lane}"]`);
      if (!row) {
        window.clearInterval(dots);
        return;
      }
      row.className = 'found';
      row.innerHTML = enPunct(
        `<td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td><td>${esc(e.name)}${e.nemesis ? `<span class="tag red">${tr('宿敵')}</span>` : ''}${e.mate ? `<span class="tag sky">${tr('仲間')}</span>` : ''}<div class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : tr('CPU のカモ')}</div></td>`,
      );
      sfx('talk');
    }
    window.clearInterval(dots);
    const n = field.filter((e) => e.owner).length;
    const title = app.querySelector('[data-mtitle]');
    if (title) title.textContent = tr('そろいました！');
    const sum = app.querySelector('[data-msum]');
    if (sum)
      sum.textContent = enPunct(
        n === field.length - 1
          ? tr('ほかの人のカモが {n}羽。全員そろいました', { n })
          : n
            ? tr('ほかの人のカモが {n}羽。足りない枠は CPU', { n })
            : tr('いまは、ほかの人のカモがいません。CPU と走ります'),
      );
    sfx('reward');
    await new Promise((r) => setTimeout(r, MATCH_DONE_PAUSE_MS));
    matched = true;
    if (app.contains(goBtn)) {
      refresh();
      (app.querySelector('[data-tac]')?.closest('section') ?? goBtn).scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    }
  }
}

/** その日のそのレースの、調教・エサのくじの種。 */
/**
 * 成績表（近走3走）。1走1行で「坂の町・雨 3着　陸1 空5 水2」。区間の順位が1〜2番目なら黄色（得意そう）、5〜6番目なら灰色。
 */
function formHtml(runs: readonly PastRun[], e: Entrant): string {
  const cell = (s: Section, n: number) => `<span class="fk ${n <= 2 ? 'good' : n >= FORM_BAD_RANK ? 'bad' : ''}">${tr(SECTION_LABEL[s])}${n}</span>`;
  const lines = runs.map((p) => {
    const c = COURSES.find((x) => x.id === p.courseId)!;
    return `<span class="fl"><span class="fc">${tr(COURSE_SHORT[p.courseId] ?? '')}・${tr(WEATHER_LABEL[p.weather])}</span><b class="fp">${p.place}${tr('着')}</b>${SECTIONS.filter(
      (k) => c.segments.some((g) => g.kind === k),
    )
      .map((k) => cell(k, p.ranks[k] ?? FORM_RANK_UNKNOWN))
      .join('')}</span>`;
  });
  const wz = e.waza?.length ? `<span class="fl fw">${tr('わざ')} ${e.waza.map((w) => esc(tr(WAZA_NAME[w]))).join('・')}</span>` : '';
  return `<span class="form">${lines.join('')}${wz}</span>`;
}

/** 成績表の読み方（決勝の予想の上に1回）。先行の数も書く。 */
function formGuide(field: readonly Entrant[]): string {
  const senko = field.filter((x) => x.tactic === 'senko').length;
  const pace =
    senko >= SENKO_CROWD
      ? tr('先行が多い。前がばてて、差しが届きそう')
      : senko === 1
        ? tr('先行は1羽だけ。逃げ切りに注意')
        : senko === 0
          ? tr('先行がいない。差しは届きにくい')
          : tr('先行は2羽。展開は五分');
  return `<div class="small form-guide">${tr('近走（成績表）は、区間ごとの順位。')}<span class="fk good">${tr('黄色')}</span>${tr('は得意そうな区間。今日のコースの長い区間と天気に合うカモを探そう')}<br>${tr('ペース：')}${pace}（${tr('先行')} ${senko}${tr('羽')}）</div>`;
}

/** 作戦の、ふつうの言葉（競馬の言葉が分からない人向け）。 */
const TACTIC_PLAIN: Record<Tactic, string> = { senko: '前の方で粘る', sashi: '後ろから追いこむ', jizai: 'おまかせ' };

/** 記者の予想の印のドット絵（D175。フォントの ◎○▲△ はなめらかな線で、ドットの画面で浮くので、9×9 の絵にする）。 */
const MARK_SPRITE: Record<string, string> = { '◎': 'mark-honmei', '○': 'mark-taiko', '▲': 'mark-tanana', '△': 'mark-renka' };
/** 印をドット絵で出す（絵のない印は文字のまま）。 */
const markIcon = (m: string | undefined): string => (m && MARK_SPRITE[m] ? px(MARK_SPRITE[m], 2, { title: m }) : (m ?? ''));

/** 出走表の印の意味（1行）。 */
function markLegend(): string {
  const item = (m: string, w: string) => `<span class="ml">${markIcon(m)}${tr(w)}</span>`;
  return `<span class="mark-legend">${tr('記者の予想の印：')}${item('◎', 'いちばん強そう')}${item('○', '2番手')}${item('▲', '3番手')}${item('△', '穴')}</span><br>`;
}

/**
 * どこでやめているかを数える出来事を送る（D099。返事は待たない。送れなくても遊びは止めない）。
 * 1人1日1回だけ数えるので、何度呼んでもよい。
 */
function count(
  name: 'open' | 'land' | 'land_play' | 'hatch' | 'race1' | 'race2' | 'retire' | 'share' | 'again' | 'final_pick' | 'league_join' | 'duel_run' | 'live_join',
): void {
  try {
    void fetch('/api/kamo/ev', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
      keepalive: true,
    }).catch(() => undefined);
  } catch {
    /* 数えられなくても遊びは続ける */
  }
}

/** レースの再生の速さ（1 で計算どおり。少しゆっくり見せて、追い上げや競り合いを見やすくする。D098）。 */
const RACE_PLAY_SPEED = 0.8;

/** 読みメモの判定を、言葉の札にする。 */
const gradeHtml = (g: Grade) =>
  `<span class="grade g${g === '？' ? 0 : MARK_CLASS[g]} dot">${g === '◎' ? tr('得意') : g === '○' ? tr('ふつう') : g === '△' ? tr('苦手') : '？'}</span>`;

/** 信頼の段ごとに、読めるようになるもの（D196）。 */
const TRUST_UNLOCK: { at: number; what: string }[] = [
  { at: TRUST_FOR.sections, what: '区間の得意・苦手' },
  { at: TRUST_FOR.weather, what: '天気の得意・苦手' },
  { at: TRUST_FOR.traits, what: '性格と気質' },
];

/** 信頼の段のハート（TRUST_MAX こ。まだのハートは灰色）。 */
function trustHearts(trust: number): string {
  return Array.from({ length: TRUST_MAX }, (_, k) => px('heart', 2, { gray: k >= trust })).join('');
}

/** ふれあったあとのひとこと（上がった信頼のハートと、読めるようになったもの。HTML）。trust は、ふれあう前の信頼。 */
function trustUpText(trust: number): string {
  if (trust >= TRUST_MAX) return `<span class="small">${tr('信頼はもういちばん上。いっしょにいるだけで、うれしそう')}</span>`;
  const now = trust + 1;
  const got = TRUST_UNLOCK.find((u) => u.at === now);
  return `<span class="spark dot trust-up">${tr('信頼が上がった')}<span class="hearts">${trustHearts(now)}</span></span>${got ? `<br><span class="small">${tr('読みメモで「')}${tr(got.what)}${tr('」が読めるように')}</span>` : ''}`;
}

/** 読みメモの信頼の行（ハートと、次に読めるようになるもの。D196）。 */
function trustRow(trust: number): string {
  const next = TRUST_UNLOCK.find((u) => u.at > trust);
  return `<div class="memo-trust small" data-trust="${trust}"><span class="dot">${tr('信頼')}</span><span class="hearts">${trustHearts(trust)}</span>${next ? `<span>${tr('調教「ふれあう」で上がる。次は「')}${tr(next.what)}${tr('」が読める')}</span>` : `<span>${tr('メモが全部読める')}</span>`}</div>`;
}

/**
 * 読みメモの成長の行（版2。D204）: 衰えはじめたら「体が重そう」（いつでも見える手がかり）。信頼3なら成長の型（早熟・ふつう・晩成）。
 */
function growthNote(c: Career, trust: number): string {
  if (!careerV2(c)) return '';
  const g = growthOf(c);
  const lines = [
    ...(trust >= TRUST_FOR.traits ? [`${tr('成長')}：<b>${tr(GROWTH_LABEL[g])}</b>`] : []),
    ...(c.races.length >= GROWTH[g].peak ? [tr('このごろ、体が重そう（衰えが見えてきた）')] : []),
  ];
  return lines.length ? `<div class="small memo-growth">${lines.join('<br>')}</div>` : '';
}

/**
 * 読みメモ。分かったものだけマスで見せ、まだ分からないものは1行にまとめる（最初から10マス並べない）。
 * ヒントなしのときは、判定（得意・苦手）を書かず、見えた手がかりだけを並べる。trust（信頼）で、印や性格が見えるようになる（D196）。
 */
function memoHtml(memo: Memo, hints: boolean, trust: number, growth = ''): string {
  const ws = ['hare', 'ame', 'kaze'] as Weather[];
  const traitsRow = memo.traits.length
    ? `<div class="memo-traits"><span class="dot">${tr('性格')}</span>${memo.traits.map((t) => `<span class="tag yellow">${tr(QUIRK_NAME[t.trait])}${t.count > 1 ? ` ×${t.count}` : ''}</span>`).join('')}</div>`
    : '';
  // 気質は、手がかりが2つそろってからマスに出す（1つだけのものは、くわしく見るの中に）
  const knownStats = STATS.filter((s) => Math.abs(memo.stats[s]) >= 2);
  const faintStats = STATS.filter((s) => memo.stats[s] !== 0 && Math.abs(memo.stats[s]) < 2);
  const statsRow = knownStats.length
    ? `<div class="memo-stats">${knownStats.map((s) => `<span class="memo-cell"><span class="dot">${tr(STAT_NAME[s])}</span><span class="grade g2 dot">${tr(STAT_ENDS[s][memo.stats[s] < 0 ? 0 : 1])}</span></span>`).join('')}</div>`
    : '';
  const notes = [
    ...SECTIONS.flatMap((s) => memo.sections[s].notes.map(trx)),
    ...ws.filter((w) => memo.weather[w].places.length).map((w) => `${tr(WEATHER_LABEL[w])}${tr('の日の着順：')}${memo.weather[w].places.join('・')}`),
    ...faintStats.map((s) => `${tr(STAT_NAME[s])}${tr('：')}${tr(STAT_ENDS[s][memo.stats[s] < 0 ? 0 : 1])}${tr('の手がかりが1つ（もう1つで確か）')}`),
  ];
  if (!hints) {
    return `<section class="frame memo"><h2>${tr('読みメモ（ヒントなし：見えた手がかりだけ）')}</h2>${trustRow(trust)}${growth}
      ${notes.length ? `<ul class="memo-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul>` : `<div class="small">${tr('まだ手がかりがありません。区間の順位と調教の手ごたえを見ましょう。')}</div>`}${statsRow}${traitsRow}</section>`;
  }
  const knownW = ws.filter((w) => memo.weather[w].grade !== '？');
  const unknown = [
    ...ws.filter((w) => !knownW.includes(w)).map((w) => tr(WEATHER_LABEL[w])),
    ...STATS.filter((s) => !knownStats.includes(s)).map((s) => tr(STAT_NAME[s])),
    ...(memo.traits.length ? [] : [tr('性格')]),
  ];
  // たたんだときの1行（区間と、分かった天気の印だけ）。レースの「合いそう」にも同じ読みが出ているので、はじめはたたんでおく（D138）
  const word = (g: Grade) => (g === '◎' ? tr('得意') : g === '○' ? tr('ふつう') : g === '△' ? tr('苦手') : '？');
  const mini = [
    ...SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${word(memo.sections[s].grade)}`),
    ...knownW.map((w) => `${tr(WEATHER_LABEL[w])} ${word(memo.weather[w].grade)}`),
  ].join(lang === 'en' ? ', ' : '・');
  return `<details class="frame memo memo-fold" data-memo ${memoOpen() ? 'open' : ''}><summary><h2>${tr('読みメモ')}<span class="fold-mark dot" aria-hidden="true"></span></h2><div class="small memo-mini">${esc(mini)}</div></summary>
    <div class="small muted memo-lead">${tr('見えた手がかりから自動で書きます')}</div>
    ${trustRow(trust)}${growth}
    <div class="memo-row">${SECTIONS.map((s) => `<span class="memo-cell"><span class="dot">${tr(SECTION_LABEL[s])}</span>${gradeHtml(memo.sections[s].grade)}</span>`).join('')}${knownW.map((w) => `<span class="memo-cell"><span class="dot">${tr(WEATHER_LABEL[w])}</span>${gradeHtml(memo.weather[w].grade)}</span>`).join('')}</div>
    ${statsRow}${traitsRow}
    ${unknown.length ? `<div class="small memo-unknown">${tr('まだ分からない：')}${unknown.join(lang === 'en' ? ', ' : '・')}${tr('（走って、ふれあうと見えてきます）')}</div>` : ''}
    ${notes.length ? `<details class="memo-more"><summary class="small">${tr('手がかりをくわしく見る')}</summary><ul class="memo-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}</details>`;
}

/** 読みメモをひらいておくか（一度ひらいた人は、次からもひらいたまま。はじめはたたむ。D138）。 */
function memoOpen(): boolean {
  try {
    return localStorage.getItem('kamo_memo_open') === '1';
  } catch {
    return false;
  }
}
/** 読みメモを開いておくかを端末に覚える。 */
function setMemoOpen(open: boolean): void {
  try {
    localStorage.setItem('kamo_memo_open', open ? '1' : '0');
  } catch {
    /* 覚えられなくても遊べる */
  }
}

/** 日数（英語は 1 day / 2 days）。 */
function dayCount(n: number): string {
  return lang === 'en' ? `${n} day${n === 1 ? '' : 's'}` : `${n}日`;
}

/** その日の何戦目かと、何を決めるかで決まる数（乱数のかわり。開き直しても同じ結果にする）。 */
function hashFor(c: Career, what: string): number {
  return turnSeed(KEY, c, what);
}

// ---------------------------------------------------------------- レース

interface RaceCtx {
  title: string;
  course: Course;
  weather: Weather;
  going?: Going;
  training: Training | null;
  food: Food | null;
  marks: string[];
  bet: number | null;
  odds: number[] | null;
  crowd: number[] | null;
  feel?: Clues['feel'];
  loveSection?: Clues['loveSection'];
  motivation?: Motivation;
  /** 選んだ作戦（トーナメント）と、調教で見えた性格。 */
  tactic?: Tactic;
  traitSeen?: Quirk | null;
  /** 今夜の予想レースの結果のとき、どの夜のどのレースか（当てたら、的中カードを作れる。D167）。 */
  hitOf?: { date: string; race: 'main' | 'last' };
  /** 予想した人たちの呼び名（既定は「見物人」。今日の決勝では「予想した」本物の人数）。 */
  crowdName?: string;
  /** 自分のレースなら、コアの playTurn の結果（記録を足したカモを含む）。 */
  outcome?: TurnOutcome;
  /** 結果の画面のかわりに呼ぶ（人と人の対戦。D107）。 */
  onDone?: () => void;
}

/** レースの画面。決まった結果をアニメで見せ、実況を添える。 */
function raceScreen(field: Entrant[], result: RaceResult, rc: RaceCtx): void {
  const { scale, width } = raceView();
  mount(
    `
    <div class="hud">
      <div class="hud-title dot">${esc(rc.title)}　${esc(tr(rc.course.name))} ${weatherTag(rc.weather)}</div>
      ${courseBar(rc.course, true)}
      <div class="order" data-order></div>
    </div>
    <div class="race-wrap"><canvas data-canvas style="width:${width * scale}px;height:${VIEW_H * scale}px"></canvas>
      <div class="photo dot hide" data-photo>${tr('写真判定')}</div></div>
    <div class="talk" data-talk></div>
    <div class="btns"><button class="btn dot" data-speed>${fast ? tr('ふつうの速さ') : tr('2倍で見る')}</button><button class="btn dot" data-skip>${tr('結果へ')}</button></div>`,
    'race',
  );
  const talk = app.querySelector<HTMLElement>('[data-talk]')!;
  const orderEl = app.querySelector<HTMLElement>('[data-order]')!;
  const marker = app.querySelector<HTMLElement>('[data-marker]')!;
  const lines: string[] = [];
  let left = false;
  const done = () => {
    if (left) return;
    left = true;
    if (rc.onDone) rc.onDone();
    else resultScreen(field, result, rc);
  };
  const play = playRace({
    canvas: app.querySelector('[data-canvas]')!,
    field,
    result,
    course: rc.course,
    weather: rc.weather,
    ...(rc.going ? { going: rc.going } : {}),
    colors: COLORS,
    width,
    speed: () => (fast ? RACE_PLAY_SPEED * 2 : RACE_PLAY_SPEED),
    onOrder: (order) => {
      orderEl.innerHTML = order
        .map(
          (i) =>
            `<span class="ochip ${field[i]!.isPlayer ? 'mine' : ''}">${laneChip(field[i]!.lane)}${field[i]!.isPlayer ? tr('<span class="you dot">あなた</span>') : ''}</span>`,
        )
        .join('');
    },
    onLeader: (leaderPos) => {
      marker.style.left = `${Math.min(100, (leaderPos / RACE_LEN) * 100)}%`;
    },
    onEvent: (e) => {
      // ハプニングの実況は、赤い札をつけて目立たせる（D198）
      lines.unshift(
        `<div class="line${e.hap ? ' hap' : ''}">${px(e.who, 2, { flip: e.who === 'kitsune' })}<span>${e.hap ? `<span class="hap-tag dot">${tr('ハプニング')}</span>` : ''}${esc(trx(e.text))}</span></div>`,
      );
      talk.innerHTML = lines.slice(0, TALK_LINES).join('');
      // 自分のカモが転んだら「ずっこけ」の音（D198）。ほかの実況は短い文字送りの音
      if (e.hap === 'trip' && e.i !== undefined && field[e.i]?.isPlayer) sfx('trip');
      else if (e.tick > 0) sfx('talk');
    },
    onPhoto: (on) => app.querySelector('[data-photo]')?.classList.toggle('hide', !on),
    onEnd: () => {
      const meIdx = field.findIndex((x) => x.isPlayer);
      sfx(meIdx >= 0 && result.order[0] === meIdx ? 'win' : 'finish');
      setTimeout(done, RACE_END_PAUSE_MS);
    },
  });
  stop = play.stop;
  sfx('start');
  app.querySelector('[data-speed]')!.addEventListener('click', (ev) => {
    fast = !fast;
    (ev.target as HTMLElement).textContent = fast ? tr('ふつうの速さ') : tr('2倍で見る');
  });
  app.querySelector('[data-skip]')!.addEventListener('click', done);
}

// ---------------------------------------------------------------- 結果

function resultScreen(field: Entrant[], result: RaceResult, rc: RaceCtx): void {
  if (career?.races.length === 1 && career.eggNo === 0) count('race1');
  const me = field.findIndex((e) => e.isPlayer);
  const place = me >= 0 ? result.order.indexOf(me) + 1 : 0;
  const kinds = SECTIONS.filter((s) => rc.course.segments.some((g) => g.kind === s));
  const best = kinds.map((s) => Math.min(...result.splits.map((x) => x[SECTIONS.indexOf(s)]!)));
  const rows = result.order.map((i, k) => {
    const e = field[i]!;
    return `<tr class="${e.isPlayer ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${laneChip(e.lane)}</td><td>${esc(e.name)}</td>${kinds
      .map((s, j) => {
        const v = result.splits[i]![SECTIONS.indexOf(s)]!;
        return `<td class="r dot ${v === best[j] ? 'best' : ''}">${v.toFixed(1)}</td>`;
      })
      .join('')}</tr>`;
  });
  let betText = '';
  if (rc.odds && rc.crowd) {
    const winIdx = result.order[0]!;
    const winner = field[winIdx]!;
    const losers = rc.crowd.reduce((a, b) => a + b, 0) - rc.crowd[winIdx]!;
    const meCrowd = me >= 0 ? rc.crowd[me]! : 0;
    betText = `<section class="frame"><h2>${tr('予想の結果')}</h2><div class="small">
      ${rc.bet === null ? tr('予想はしませんでした。') : rc.bet === winner.lane ? `<b class="hit">${tr('的中！')}</b> ${winner.lane}${tr('番に100pt →')} ${Math.floor(100 * rc.odds[winIdx]!)}pt${rc.hitOf && online ? `<br><button class="btn yellow dot hit-btn" data-hitcard>${tr('的中カードをシェア')}</button>` : ''}` : `${tr('はずれ（')}${rc.bet}${tr('番）。')}`}<br>
      ${rc.crowdName ?? tr('見物人')}${rc.crowd.reduce((a, b) => a + b, 0)}${tr('人のうち、当てたのは')} ${rc.crowd[winIdx]}${tr('人。')}${losers}${tr('人は外れました。')}<br>
      ${me >= 0 && place !== 1 && meCrowd > 0 ? `${tr('あなたのカモを選んだ')} ${meCrowd}${tr('人は、泣きました。')}` : ''}${me >= 0 && place === 1 ? `${tr('あなたのカモを選んだ')} ${meCrowd}${tr('人が当てました。')}` : ''}</div></section>`;
  }
  const c = career;
  const demo = !c || me < 0;
  const up = !demo && !!rc.outcome && (rc.outcome.career.peak ?? 0) > (c.peak ?? 0);
  // 昇級ポイント（D109）: 1着でなくても、このレースで何点たまり、あと何点で上がるか（どのレースにも意味がある）
  const lastRec = rc.outcome?.career.races[rc.outcome.career.races.length - 1];
  const ptsLine =
    !demo && rc.outcome && c.stage !== 'kessho' && !up
      ? ptsHtml(rc.outcome.career, c.stage === 'junkessho' ? (GRADE_EARN[lastRec?.stage === 'g2' ? 'g2' : 'junkessho'][place - 1] ?? 0) : null)
      : '';
  const gap = me >= 0 && place > 1 ? (result.finish[me]! - result.finish[result.order[0]!]!) / TICKS_PER_SEC : 0;
  const before = rc.motivation ?? c?.motivation ?? 0;
  const after = motivationAfterRace(before, place, up, field.length, c && lastRec ? { ability: c.ability, rec: lastRec } : undefined);
  const happy = place === 1 || up;
  // G1 で1着（シーズンの優勝）。いちばんの見せ場なので、見出しをそのまま出す（D139）
  const champ = !demo && rc.outcome?.career.endReason === 'kanso';
  if (up) sfx('levelup');
  // 的中カード（D167）: 当てたら作ってシェア
  if (rc.hitOf) {
    const h = rc.hitOf;
    setTimeout(() => app.querySelector('[data-hitcard]')?.addEventListener('click', () => void hitCardScreen(h.date, h.race), { once: true }), 0);
  }
  // 一緒に走ったカモを図鑑に入れる（新しく出会った数を見せる）
  let albumLine = '';
  if (!demo) {
    const { album, fresh } = addSeen(
      loadAlbum(),
      field.map((e) => e.look),
    );
    saveAlbum(album);
    if (fresh.length) albumLine = `<div class="small album-new">${tr('カモ図鑑 +')}${fresh.length}（${album.seen.length}/${LOOK_TOTAL}）</div>`;
  }
  // このレースで覚えたわざ
  const learned = rc.outcome?.career.races[rc.outcome.career.races.length - 1]?.learned ?? [];
  const learnedLine = learned.length
    ? `<div class="waza-new"><span class="dot">${tr('わざを覚えた！')}</span>${learned.map((w) => `<div class="small"><b>${esc(tr(WAZA_NAME[w]))}</b>　${esc(wazaEffect(w))}</div>`).join('')}</div>`
    : '';
  if (learned.length) sfx('levelup');
  // 宿敵がいたレースなら、勝ち負けを大きく出す
  const nemIdx = field.findIndex((e) => e.nemesis);
  const nemesisLine =
    me >= 0 && nemIdx >= 0
      ? result.order.indexOf(me) < result.order.indexOf(nemIdx)
        ? `<div class="dot nemesis-win">${tr('宿敵に勝った！')}</div>`
        : `<div class="dot nemesis-lose">${tr('宿敵に負けた…')}</div>`
      : '';
  if (nemIdx >= 0 && me >= 0 && result.order.indexOf(me) < result.order.indexOf(nemIdx)) sfx('levelup');
  // このレースで見えた性格（実況で触れられたもの＋調教のようす）
  const seenTraits = rc.outcome
    ? rc.outcome.seenTraits
    : [...new Set<Quirk>([...result.events.filter((e) => e.i === me && e.trait).map((e) => e.trait!), ...(rc.traitSeen ? [rc.traitSeen] : [])])];
  // 勝ったほかの人のカモ（ゴースト）の数
  const beat = rc.outcome ? rc.outcome.beat : me >= 0 ? result.order.slice(place).filter((i) => field[i]!.owner).length : 0;
  const senkoN = field.filter((e) => e.tactic === 'senko').length;
  const extraReview = [
    ...(rc.tactic
      ? [
          `${tr('作戦は「')}${tr(TACTIC_LABEL[rc.tactic])}${tr('」。このレースの先行は')}${senkoN}${tr('羽')}${senkoN >= SENKO_CROWD ? tr('（前が競り合ってばてやすい）') : ''}`,
        ]
      : []),
    // 性格の名前は、信頼が上がってから（D201。信頼が低いうちは、かけらが見えたことだけ。くわしくは実況と読みメモの手がかりで）
    ...(trustOf((rc.outcome?.career ?? c)?.races ?? []) >= TRUST_FOR.traits
      ? seenTraits.map((q) => `${tr('性格が見えた：')}${tr(QUIRK_LABEL[q])}`)
      : seenTraits.length
        ? [tr('性格のかけらが見えた（信頼が上がると、名前が分かる）')]
        : []),
  ];
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${esc(rc.title)} ${tr('結果')}</div>
    ${
      demo
        ? ''
        : `<div class="result-hero"><span class="hop-${happy ? 'up' : 'down'}">${duck(c.look, 0, DUCK_SCALE_CARD, happy ? 'joy' : place >= SAD_PLACE ? 'sad' : 'run1')}</span>
      <div><div class="badge dot ${happy ? '' : 'gray'}">${place}${tr('着')}</div>
        <div class="dot hero-line${champ ? ' champ' : ''}">${champ ? `${trx(careerHead(rc.outcome!.career))}${lang === 'en' ? '!' : '！'}` : happy ? (up ? (rc.outcome!.career.stage === 'retired' ? `${tr(CLASS_LABEL[CLASS_ORDER[rc.outcome!.career.peak ?? 0]!])}${tr('に届いた！（今日はここまで）')}` : `${tr(CLASS_LABEL[CLASS_ORDER[rc.outcome!.career.peak ?? 0]!])}${tr('へ昇級！')}`) : tr('やったー！')) : `${tr('1着まで あと')} ${gap.toFixed(1)}${tr('秒')}`}</div>
        ${ptsLine}${beat > 0 ? `<div class="small">${tr('ほかの人のカモに')} <b class="hit">${beat}${tr('羽')}</b> ${tr('勝った')}</div>` : ''}${nemesisLine}${learnedLine}${albumLine}
        <div class="mot-row">${tr('やる気')} ${motivationTag(after.m)}${after.m !== before ? `<span class="mot-change ${after.m > before ? 'up' : 'down'} dot">${after.m > before ? 'UP!' : '↓'}</span>` : ''}</div>${after.note ? `<div class="small mot-note">${esc(tr(after.note))}</div>` : ''}</div></div>`
    }
    ${demo ? betText : ''}
    ${!demo ? `<section class="frame review"><h2>${px('kuma', 2)}${tr('ふりかえり')} <span class="small muted">${tr('→ 読みメモへ')}</span></h2>${[...raceReview(field, result, me, rc.course, rc.weather, rc.training), ...extraReview].map((l) => `<div class="small">・${esc(trx(l))}</div>`).join('') || tr('<div class="small">目立った区間はなし。別のコースや天気も試そう</div>')}</section>` : ''}
    <details class="frame splits-box" ${demo ? 'open' : ''}><summary class="dot">${tr('着順と区間タイム（秒）')}　${esc(tr(rc.course.name))} ${weatherTag(rc.weather)}</summary>
      <table class="final splits"><tr><td></td><td></td><td></td>${kinds.map((s) => `<td class="r dot">${tr(SECTION_LABEL[s])}</td>`).join('')}</tr>${rows.join('')}</table>
      <div class="small muted">${tr('黄色は区間でいちばん速かったカモ')}</div></details>
    ${demo ? '' : betText}
    <div class="go-dock"><button class="go dot" data-next>${demo ? tr('卵にもどる') : tr('次へ')}</button></div>`);
  app.querySelector('[data-next]')!.addEventListener('click', (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    if (btn.dataset.done) return;
    btn.dataset.done = '1';
    if (demo || !rc.outcome) return void goHome();
    career = rc.outcome.career;
    saveProgress();
    if (career.stage === 'retired') quizScreen(rc.crowd && me >= 0 ? rc.crowd[me]! : null, place);
    else if (career.stage !== c.stage) stageScreen(c.stage, place, rc.motivation ?? c.motivation);
    else if (career.eggNo === 0) void seasonHome();
    else paddock();
  });
}

/** 勝ち上がり・負けの合間の画面。 */
function stageScreen(prev: string, place: number, before: Motivation): void {
  const c = career!;
  const up = c.stage !== prev;
  const motLine =
    c.motivation !== before
      ? `<div class="mot-row center">${tr('やる気')} ${motivationTag(before)} → ${motivationTag(c.motivation)}</div><div class="small center">${c.motivation > before ? tr('勝って、やる気が上がった') : tr('大きく負けて、少ししょんぼり。好物・ひと休み・勝利で戻ります')}</div>`
      : `<div class="mot-row center">${tr('やる気')} ${motivationTag(c.motivation)}</div>`;
  // デビュー戦で勝つと、残りの6戦をすべて上のクラスで走れる（早く上がるほど G1 に届きやすく、順位の点にも入る）
  const debut = up && prev === 'maiden' && c.races.length === 1;
  // 今日の卵（D147）: 未勝利は7戦まで、上のクラスは10戦まで（4着以下が続くと、その前に引退）
  // 版2（D204）は1日の上限がない（衰えるまで走れる）ので、L からは数えない
  const left = careerV2(c) && c.stage !== 'maiden' ? 0 : (c.eggNo === 0 && c.stage !== 'maiden' ? DAY_RACES_MAX : SEASON_RACES) - c.races.length;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${debut ? tr('デビュー勝ち！') : up ? tr('勝ち上がり！') : tr('次のレースへ')}</div>
    <div class="intro">${duck(c.look, 0, DUCK_SCALE_INTRO, up ? 'joy' : 'run1')}</div>
    <section class="frame small center">${
      up
        ? `${(() => {
            const r = c.races[c.races.length - 1];
            const t = r ? titleOf(r.stage, r.title) : null;
            return t ? `<b class="race-name-won">${esc(titleWithGrade(r!.stage, r!.title))}</b> ` : '';
          })()}${placeStr(place)}${tr('で')}<b>${tr(CLASS_LABEL[c.stage])}</b>${tr('へ。賞金')} ${c.prize} pt${left > 0 ? `<br>${tr('残り {n} 戦を、このクラスから走れます', { n: left })}` : ''}`
        : `${placeStr(place)}${tr('。')}${tr(CLASS_LABEL[c.stage])}${left > 0 ? `${tr('のまま。あと')} ${left} ${tr('戦')}` : tr('のまま。')}${ptsHtml(c, null)}`
    }</section>
    <section class="frame">${motLine}</section>
    <button class="go dot" data-go>${c.eggNo === 0 ? tr('今日のカモへ') : `${tr(CLASS_LABEL[c.stage])}${tr('へ')}`}</button>`);
  app.querySelector('[data-go]')!.addEventListener('click', () => (c.eggNo === 0 ? void seasonHome() : paddock()), { once: true });
}

// ---------------------------------------------------------------- 引退カード

/** 引退の前の「読み当て」。得意な区間・得意な天気・性格を予想する（当たった数はシェアに載る。答えは載らない）。 */
function quizScreen(backers: number | null, lastPlace: number): void {
  const c = career!;
  let sec: Section | null = null;
  let wea: Weather | null = null;
  let trait: Quirk | null = null;
  const choices = traitChoices(c.ability, hashFor(c, 'quiz'));
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('引退の前に、読み当て')}</div>
    <div class="intro">${duck(c.look, 0, DUCK_SCALE_INTRO)}</div>
    <section class="frame"><h2>${esc(c.name)}${tr('が得意だったのは？')}</h2>
      <div class="train">${SECTIONS.map((x) => `<button class="chip big" data-qs="${x}" aria-pressed="false">${tr(SECTION_LABEL[x])}</button>`).join('')}</div></section>
    <section class="frame"><h2>${tr('得意な天気は？')}</h2>
      <div class="train">${WEATHERS.map((x) => `<button class="chip big" data-qw="${x}" aria-pressed="false">${tr(WEATHER_LABEL[x])}</button>`).join('')}</div></section>
    <section class="frame"><h2>${tr('性格は？（1つ選ぶ。性格が2つあるカモは、どちらでも当たり）')}</h2>
      <div class="train two">${choices.map((x) => `<button class="chip big" data-qt="${x}" aria-pressed="false">${tr(QUIRK_NAME[x])}</button>`).join('')}</div></section>
    <div class="go-dock"><button class="go dot" data-answer disabled>${tr('3つ選ぶと答え合わせ')}</button></div>`);
  const go = app.querySelector<HTMLButtonElement>('[data-answer]')!;
  const sync = () => {
    go.disabled = !(sec && wea && trait);
    go.textContent = sec && wea && trait ? tr('答え合わせ') : tr('3つ選ぶと答え合わせ');
  };
  app.querySelectorAll<HTMLButtonElement>('[data-qt]').forEach((b) =>
    b.addEventListener('click', () => {
      trait = b.dataset.qt as Quirk;
      app.querySelectorAll('[data-qt]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      sync();
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-qs]').forEach((b) =>
    b.addEventListener('click', () => {
      sec = b.dataset.qs as Section;
      app.querySelectorAll('[data-qs]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      sync();
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-qw]').forEach((b) =>
    b.addEventListener('click', () => {
      wea = b.dataset.qw as Weather;
      app.querySelectorAll('[data-qw]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      sync();
    }),
  );
  go.addEventListener(
    'click',
    () => {
      if (!sec || !wea || !trait) return;
      quizLog = { section: sec, weather: wea, trait };
      const hits = quizHits(c, quizLog);
      retireScreen(backers, lastPlace, hits);
    },
    { once: true },
  );
}

/** 引退の画面。同じ卵から生まれたカモ500羽と比べて、上位何%かを出す。 */
function retireScreen(backers: number | null, lastPlace: number, readHits: number): void {
  const c = career!;
  // サーバーの GHOST_TRIALS と同じ数（D129。スマホでも数秒で終わるように）
  const TRIALS = 500;
  const saved = submitRun(c);
  mount(`<div role="heading" aria-level="1" class="res-head dot">${tr('引退')}</div><div class="intro">${duck(c.look, 0, DUCK_SCALE_INTRO)}</div>
    <div class="boot" data-progress>${tr('同じ卵から生まれた')} ${TRIALS.toLocaleString()}${tr('羽と比べています…')}</div>`);
  // 画面が固まらないよう、少しずつ回して進み具合を見せる
  let better = 0;
  let k = 0;
  let alive = true;
  stop = () => {
    alive = false;
  };
  let shown = false;
  const show = (top: number, trials: number, real: boolean, rec: Saved | null) => {
    if (shown || !alive) return;
    shown = true;
    showCard(top, trials, real, rec);
  };
  void saved.then((r) => {
    if (r) show(r.topPercent, r.trials, r.real, r);
  });
  const step = () => {
    if (!alive || shown) return;
    const next = Math.min(TRIALS, k + GHOST_STEP);
    better += ghostsBetter(c, k, next);
    k = next;
    const el = app.querySelector('[data-progress]');
    if (el) el.textContent = `${tr('同じ卵から生まれた')} ${TRIALS.toLocaleString()}${tr('羽と比べています…')} ${k.toLocaleString()}${tr('羽')}`;
    if (k < TRIALS) setTimeout(step, 0);
    else {
      const ghostTop = topPercentOf(better, TRIALS);
      // サーバーの返事（4秒で切る）を待ってから、手元のゴーストの順位で出す
      void saved.then((r) => (r ? show(r.topPercent, r.trials, r.real, r) : show(ghostTop, TRIALS, false, null)));
    }
  };
  setTimeout(step, 0);

  const showCard = (topPercent: number, trials: number, real: boolean, rec: Saved | null) => {
    // カモ小屋に1羽ふえた（D154）。引退で解除した実績を知らせる（D166）
    stableList = null;
    if (rec) checkUnlocks();
    const pt = rarityPoints(topPercent);
    // 見出しは、サーバーと同じ日本語の文（careerHead）を元にして、見せるときに訳す
    const head = careerHead(c);
    // ひとこと（D109。弱くても貼りたくなるように）
    const tagJa = careerTag(c.races, c.endReason);
    const tag = tagJa ? trx(tagJa) : null;
    const bars = (['run', 'swim', 'fly', 'stamina'] as const)
      .map((key) => {
        const v = Math.round(c.ability[key]);
        const label = key === 'stamina' ? tr('持久') : tr(SECTION_LABEL[key]);
        return `<div class="abar"><span class="dot">${label}</span><span class="track">${Array.from({ length: 10 }, (_, i) => `<i class="${i < v ? 'on' : ''}"></i>`).join('')}</span><span class="dot">${v}</span></div>`;
      })
      .join('');
    const traitNames = [c.ability.quirk, ...(c.ability.quirk2 ? [c.ability.quirk2] : [])].map((q) => tr(QUIRK_NAME[q])).join(lang === 'en' ? ', ' : '・');
    const today = c.eggNo === 0;
    const strip = c.races.map((x) => x.place).join('-');
    const titleJa = rarityTitle(topPercent);
    const title = tr(titleJa);
    const beatAll = c.races.reduce((a, x) => a + (x.beat ?? 0), 0);
    const losers = backers !== null && lastPlace !== 1 ? backers : null;
    const before = loadAlbum();
    const wasStreak = streak(before.days, date);
    const album = addDay(
      addRaised(before, { date: c.date, eggNo: c.eggNo, look: c.look, name: c.name, head, topPercent, title: titleJa, strip, ...(rec ? { id: rec.id } : {}) }),
      date,
    );
    saveAlbum(album);
    const nowStreak = streak(album.days, date);
    const streakUp = !wasStreak.playedToday;
    const dayName =
      (today ? jpDay(c.date) : `${jpDay(c.date)}${tr('の')}${tr('おかわり')}`) +
      (today && c.lineage ? (lang === 'en' ? ` · Gen ${genOf(c.lineage)}` : `・${genOf(c.lineage)}代目`) : '');
    const bestWin = [...c.races]
      .filter((x) => x.place === 1 && titleOf(x.stage, x.title))
      .sort((x, y) => classIndex(y.stage) - classIndex(x.stage) || (y.stage === 'g2' ? 1 : 0) - (x.stage === 'g2' ? 1 : 0))[0];
    const shareText = enPunct(
      shareLines({
        day: dayName,
        name: c.name,
        head,
        tag: tagJa,
        win: bestWin ? titleWithGrade(bestWin.stage, bestWin.title) : null,
        races: c.races.length,
        wins: c.races.filter((x) => x.place === 1).length,
        topPercent,
        title: titleJa,
        myTitle,
        readHits,
      }).join('\n'),
    );
    // 記録できたら、引退カードの絵つきの着地ページ。できなければ遊ぶページ
    const url = rec ? `${location.origin}/k/${rec.id}` : `${location.origin}/duck.html`;
    const traitsHtml = [c.ability.quirk, ...(c.ability.quirk2 ? [c.ability.quirk2] : [])]
      .map(
        (q) =>
          `<b>${tr(QUIRK_NAME[q])}</b>　${esc(
            tr(QUIRK_LABEL[q])
              .replace(tr(QUIRK_NAME[q]), '')
              .replace(/^（|）$/g, ''),
          )}`,
      )
      .join('<br>');
    mount(`
      <div role="heading" aria-level="1" class="res-head dot">${tr('引退カード')}</div>
      <section class="retire card-img"><div data-prev class="boot">${tr('カードを描いています…')}</div></section>
      <div class="btns"><button class="btn yellow dot" data-share>${tr('シェアする')}</button><button class="btn dot" data-save>${tr('画像を保存')}</button><button class="btn dot" data-copy>${tr('文をコピー')}</button><button class="btn dot" data-tall>${tr('縦の画像（ストーリー用）')}</button></div>
      <div class="small muted center saved-line" data-saved></div>
      ${rec ? guardNudge(c.races.some((x) => x.stage === 'kessho') || album.raised.length >= GUARD_NUDGE_RAISED) : ''}
      <section class="frame small tomorrow"><h2>${tr('明日の予告')}</h2>${tr('明日の卵：')}<b>${tr(eggTeaser(nextDay(c.date), KEY))}</b><br>${tr('今週のイベント：')}<b>${tr(weekEvent(nextDay(c.date)).name)}</b></section>
      ${streakUp ? `<div class="streak-up dot">${tr('連続')} <b>${dayCount(nowStreak.count)}</b>${nowStreak.count >= 2 ? tr('　続いています！') : tr('　明日も来ると、連続2日')}</div>` : ''}
      ${beatAll > 0 || (losers !== null && losers > 0) ? `<section class="frame small center">${duck(c.look, 0, 2)}${beatAll > 0 ? `${esc(c.name)}${tr('は、ほかの人のカモに')} <b class="hit">${beatAll}${tr('羽')}</b> ${tr('勝ちました')}` : ''}${losers !== null && losers > 0 ? `${beatAll > 0 ? tr('。') : ''}${tr('KAMO CUP であなたのカモを選んだ見物人')} ${losers}${tr('人が、泣きました')}` : ''}</section>` : ''}
      <section class="frame"><h2>${tr('答え合わせ（隠れていた能力）')}${today ? tr('<span class="muted">（シェアには載りません）</span>') : ''}</h2>${bars}
        <div class="small">${tr('得意な天気：')}<b>${tr(WEATHER_LABEL[c.ability.weather])}</b>　${tr('性格：')}<b>${traitNames}</b></div>${(c.waza ?? []).length ? `<div class="waza-row"><span class="dot">${tr('わざ')}</span>${wazaChips(c.waza ?? [])}</div>` : ''}${(c.kuse ?? []).length ? `<div class="waza-row"><span class="dot">${tr('くせ')}</span>${kuseChips(c.kuse ?? [])}</div>` : ''}
        <details class="tips ans-more"><summary class="dot">${tr('くわしく（性格と気質）')}</summary><div class="small traits-ans">${traitsHtml}</div>
        <div class="stat-ans"><div class="small muted">${tr('気質（生まれつき。両はしに得と損がある）')}</div>${STATS.map((s) => `<div class="sbar"><span class="dot">${tr(STAT_NAME[s])}</span><span class="small end">${tr(STAT_ENDS[s][0])}</span><span class="strack">${[-STAT_MAX, -1, 0, 1, STAT_MAX].map((x) => `<i class="${x === statOf(c.ability, s) ? 'on' : ''}"></i>`).join('')}</span><span class="small end">${tr(STAT_ENDS[s][1])}</span></div>`).join('')}</div></details></section>
      <section class="frame small">${tr('賞金')} ${c.prize} ${tr('pt ＋ 珍しさ')} ${pt} ${tr('pt（上位')}${topPercent}%）<div class="muted">${!today ? tr('おかわりの卵は順位と pt に入りません') : real ? tr('今日の卵を育てた{t}人と比べた順位', { t: trials.toLocaleString() }) : tr('まだ{n}人なので、同じ卵をでたらめに育てた{t}羽と比べた順位', { n: rec ? rec.total : 0, t: trials.toLocaleString() })}</div></section>
      <div class="go-dock"><button class="go dot" data-home>${online ? tr('今日のカモへ') : tr('もう1つ（おかわり）')}</button></div>
      <div class="btns">${online ? `<button class="btn dot" data-again>${tr('おかわり（練習の卵）')}</button>` : ''}<button class="btn dot" data-final>${tr('今夜の予想レースへ')}</button></div>
      <div class="small muted center" style="margin:6px 16px 0">${tr('おかわりの卵は毎回ちがう練習の卵です。広告を見て遊べ、順位には入りません。')}</div>`);
    app.querySelector('[data-guard-later]')?.addEventListener('click', () => app.querySelector('[data-guard]')?.remove());
    // サーバーへの記録（送れたら番号を出す。送れなくても、カードとシェアはそのまま使える）
    {
      const el = app.querySelector('[data-saved]');
      if (el)
        el.textContent = rec
          ? `${tr('記録しました（No.')}${rec.id}）`
          : online
            ? tr('記録できませんでした（カードとシェアはそのまま使えます）')
            : tr('オフラインのため、この端末だけの記録です');
    }
    // カードの画像（1200×630。シェアと保存に使う）
    let blob: Blob | null = null;
    /** 動くカード（GIF。D104）。できたら、共有と保存はこちらを使う。 */
    let gif: Blob | null = null;
    let cardData: KamoCardData | null = null;
    const fileName = `kamo-cup-${c.date}-${c.eggNo}`;
    void (async () => {
      const [{ renderKamoCard }, { encodePng }] = await Promise.all([import('../../pixel/kamo-card.ts'), import('../../pixel/raster.ts')]);
      cardData = {
        tag,
        name: c.name,
        look: c.look,
        lookName: lookLabel(c.look),
        en: lang === 'en',
        dayLabel: dayName,
        head: trx(head),
        tone: c.endReason === 'mishori' ? 'bad' : c.endReason === 'haitai' ? 'good' : lastPlace === 1 ? 'win' : 'good',
        races: c.races.map((x) => ({ stage: x.stage, place: x.place })),
        topPercent,
        trials,
        title,
        readHits,
        readOf: 3,
        losers,
        waza: (c.waza ?? []).map((w) => tr(WAZA_NAME[w])),
        kuse: (c.kuse ?? []).map((k) => tr(KUSE_NAME[k])),
        nohint: turnLog.length > 0 && turnLog.every((t) => t.cup !== undefined || t.nohint === true),
        ...(wallet?.equip.frame ? { frame: wallet.equip.frame } : {}),
        ...(wallet?.equip.stage ? { stage: wallet.equip.stage } : {}),
      };
      blob = new Blob([await encodePng(renderKamoCard(cardData), COLORS)], { type: 'image/png' });
      const prev = app.querySelector('[data-prev]');
      sfx('card');
      if (prev)
        prev.outerHTML = `<a data-card-link href="${URL.createObjectURL(blob)}" target="_blank" rel="noopener" title="${tr('原寸で開く')}"><img class="card-png" data-card-img src="${URL.createObjectURL(blob)}" alt="${esc(c.name)}${tr('の引退カード')}" width="1200" height="630"></a>`;
      // 動くカードは、少し待ってから作る（先に止まったカードを見せる）
      await new Promise((r) => setTimeout(r, CARD_GIF_DELAY_MS));
      const { kamoCardGif } = await import('../../pixel/kamo-card-gif.ts');
      gif = new Blob([kamoCardGif(cardData, COLORS)], { type: 'image/gif' });
      const src = URL.createObjectURL(gif);
      const img = app.querySelector<HTMLImageElement>('[data-card-img]');
      const link = app.querySelector<HTMLAnchorElement>('[data-card-link]');
      if (img) img.src = src;
      if (link) link.href = src;
    })();
    /** 共有・保存するカードのファイル（動くカードができていれば GIF）。 */
    const cardFile = (): File | null =>
      gif ? new File([gif], `${fileName}.gif`, { type: 'image/gif' }) : blob ? new File([blob], `${fileName}.png`, { type: 'image/png' }) : null;
    const saveFile = (f: File) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(f);
      a.download = f.name;
      a.click();
    };
    app.querySelector('[data-share]')!.addEventListener('click', async () => {
      count('share');
      await shareOut(shareText, url, cardFile());
    });
    app.querySelector('[data-save]')!.addEventListener('click', () => {
      count('share');
      const f = cardFile();
      if (!f) return;
      saveFile(f);
    });
    app.querySelector('[data-copy]')!.addEventListener('click', () => {
      count('share');
      void navigator.clipboard.writeText(`${shareText}\n${url}`).catch(() => undefined);
    });
    // 縦長の動くカード（インスタのストーリー・TikTok 用）。押したときに作り、共有できる端末は共有の画面、できなければ保存
    app.querySelector('[data-tall]')!.addEventListener('click', async (ev) => {
      count('share');
      if (!cardData) return;
      const btn = ev.currentTarget as HTMLButtonElement;
      const label = btn.textContent;
      btn.disabled = true;
      btn.textContent = tr('作っています…');
      await new Promise((r) => setTimeout(r, PAINT_WAIT_MS));
      const { kamoCardGif } = await import('../../pixel/kamo-card-gif.ts');
      const file = new File([kamoCardGif(cardData, COLORS, true)], `${fileName}-tall.gif`, { type: 'image/gif' });
      btn.disabled = false;
      btn.textContent = label;
      // スマホは共有の画面（インスタのストーリーへ）、パソコンは保存（D194）
      if (touchDevice() && webShare().canShare?.({ files: [file] })) {
        await navigator.share({ files: [file] }).catch(() => undefined);
        return;
      }
      saveFile(file);
    });
    app.querySelector('[data-final]')!.addEventListener(
      'click',
      () => {
        usedItems = [];
        career = null;
        void finalScreen();
      },
      { once: true },
    );
    app.querySelector('[data-home]')!.addEventListener('click', () => (online ? void goHome() : practiceEgg()), { once: true });
    app.querySelector('[data-again]')?.addEventListener('click', () => practiceEgg(), { once: true });
  };
}

// ---------------------------------------------------------------- デモ（レースだけ）

/** おかわりの卵（練習）へ。広告のあと（広告を出さない設定なら、すぐ）。 */
function practiceEgg(): void {
  // おかわりの卵は1日1個まで（D145）。途中の卵があれば続きから
  if (resume()) return;
  if (online && loadAlbum().raised.some((e) => e.date === date && e.eggNo > 0)) {
    mount(
      enPunct(
        `<div role="heading" aria-level="1" class="res-head dot">${tr('おかわりの卵')}</div><section class="frame small center">${tr('おかわりの卵は1日1個までです。また明日どうぞ')}</section><div class="go-dock"><button class="go dot" data-back>${tr('はじめの画面へ')}</button></div>`,
      ),
    );
    app.querySelector('[data-back]')!.addEventListener('click', () => void goHome(), { once: true });
    return;
  }
  practiceCups = {};
  eggNo = nextPracticeEgg();
  usedItems = [];
  career = null;
  if (adMode === 'off') eggScreen();
  else adScreen(tr('おかわりの卵'), tr('おかわりの卵は、広告を見ると割れます。順位と pt には入りません。'), tr('おかわりの卵へ'), () => eggScreen());
}

/** 広告を見たあとに進む画面（R13。おかわりの卵と、シーズンの1戦の取り戻し・前倒し。今週の卵の毎日の1戦には出さない）。 */
function adScreen(title: string, note: string, label: string, next: () => void): void {
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${title}</div>
    <section class="frame small center">${note}</section>
    <section class="frame" data-ad></section>
    <div class="go-dock"><button class="go dot" data-skip-ad disabled>${tr('あと5秒')}</button></div>`);
  const btn = app.querySelector<HTMLButtonElement>('[data-skip-ad]')!;
  stop = showRewardedAd(
    app.querySelector('[data-ad]')!,
    (left) => {
      btn.textContent = left > 0 ? `${tr('あと')}${left}${tr('秒')}` : label;
    },
    () => {
      btn.disabled = false;
    },
    `${tr('広告の枠')}<br><span class="small">${tr('（公開のときは、ここに動画広告が入ります）')}</span>`,
  );
  btn.addEventListener('click', () => next(), { once: true });
}

// ---------------------------------------------------------------- 人と人の対戦（挑戦状・いっせいレース。D107）

/** 挑戦状のようす（サーバーから）。 */
interface DuelView {
  code: string;
  owner: string;
  duck: { name: string; look: number; stage: string; hcap: number | null; stable: boolean };
  course: string;
  weather: Weather;
  ready: boolean;
  mine: boolean;
  expired: boolean;
  tries: { nick: string; duck: string; won: boolean }[];
  wins: number;
  losses: number;
  myTry: { place: number; ownerPlace: number; tries: number; left: number } | null;
}
/** 対戦の結果（サーバーが決めた着順と、レースの絵を作るための出走表と種）。 */
interface VersusRace {
  field: Entrant[];
  seed: number;
  course: string;
  weather: Weather;
  order: number[];
  me: number;
  place: number;
}
/** いっせいレースの部屋のようす（サーバーから）。 */
interface LiveView {
  id: number;
  status: 'lobby' | 'prep' | 'done' | 'solo';
  now: number;
  lockAt: number;
  prepUntil: number | null;
  course: string;
  weather: Weather;
  code: string | null;
  host: boolean;
  members: { nick: string; duck: string; look: number; stage: string; hcap: number | null; ready: boolean; me: boolean; host: boolean }[];
  race:
    | (VersusRace & {
        pt: number;
        heats: number;
        overall: { nick: string; duck: string; look: number; time: number; heat: number; me: boolean }[];
        overallPlace: number;
      })
    | null;
  nextId: number | null;
}

/** 卵を割ってから受ける挑戦状（リンクから来た人が、まだカモを持っていないとき）。 */
let pendingDuel: string | null = null;
/** シェアのリンクから、はじめて来た人なら、1戦走ると入る pt（D152。0 なら対象外）。 */
let invitePt = 0;

/** シェアのリンク（引退カード・挑戦状）から来たことを送る（D152）。 */
async function landInvite(from: string): Promise<void> {
  try {
    const r = await api<{ invited?: unknown; pt?: unknown }>('/api/kamo/invite/land', { from });
    invitePt = r.invited === true && typeof r.pt === 'number' ? r.pt : 0;
  } catch {
    invitePt = 0;
  }
}

/** リンクから来た、はじめての人への案内（1戦走ると pt。シェアした人にも入ることは、どこにも前もって書かない。D152 追記）。 */
function inviteLine(): string {
  return invitePt
    ? `<section class="frame small center invite-line">${tr('はじめてのお祝い：1戦走ると {pt}pt', { pt: `<b class="hit">${invitePt}</b>` })}</section>`
    : '';
}
/** 卵を割ってから入る招待レース（招待リンクから来た人が、まだカモを持っていないとき。D111）。 */
let pendingRoom: string | null = null;

/** 同じ送信が届く前にもう一度送られたら、1回にまとめる（ボタンの二度押しで二重に送らない。R9）。 */
const inflight = new Map<string, Promise<unknown>>();
/** 送っている途中の通信の数と、「通信中」を出すまでの待ち。 */
let busyCount = 0;
let busyTimer: ReturnType<typeof setTimeout> | null = null;

/** 通信中の印（R9）。0.6秒より長くかかったときだけ、画面の右上に小さく出す（すぐ終わる通信でちらつかないように）。 */
function busy(d: 1 | -1): void {
  busyCount = Math.max(0, busyCount + d);
  if (busyCount > 0 && !busyTimer && !document.querySelector('.net-busy')) {
    busyTimer = setTimeout(() => {
      busyTimer = null;
      if (busyCount === 0 || document.querySelector('.net-busy')) return;
      const el = document.createElement('div');
      el.className = 'net-busy dot';
      el.setAttribute('role', 'status');
      el.innerHTML = `${tr('通信中')}<i></i><i></i><i></i>`;
      document.body.appendChild(el);
    }, BUSY_DELAY_MS);
  }
  if (busyCount === 0) {
    if (busyTimer) clearTimeout(busyTimer);
    busyTimer = null;
    document.querySelector('.net-busy')?.remove();
  }
}

/**
 * サーバーの API を呼ぶ（body があれば POST）。エラーのときは、画面に出せる言葉で投げる。
 * 壊れにくさ（R9）: 30秒で時間切れ（夜のレースをまとめて走らせるときなど、サーバーが重い返事は待つ）、読むだけ（GET）は通信エラーのとき1回だけやり直す、同じ送信はまとめる、長い通信には「通信中」。
 */
function api<T>(path: string, body?: unknown): Promise<T> {
  const key = body === undefined ? '' : `${path}\n${JSON.stringify(body)}`;
  const same = key ? inflight.get(key) : undefined;
  if (same) return same as Promise<T>;
  const p = request<T>(path, body);
  if (key) {
    inflight.set(key, p);
    p.then(
      () => inflight.delete(key),
      () => inflight.delete(key),
    );
  }
  return p;
}

/** 1回の通信（時間切れと、GET の1回のやり直しつき）。 */
async function request<T>(path: string, body: unknown): Promise<T> {
  busy(1);
  try {
    for (let attempt = 0; ; attempt++) {
      const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
      let res: Response;
      try {
        res = await fetch(
          path,
          body === undefined
            ? { credentials: 'same-origin', signal }
            : { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body), signal },
        );
      } catch {
        // 読むだけの通信は、電波が一瞬切れただけのことが多いので、少し待って1回だけやり直す（送る通信は二重になるのでやり直さない）
        if (body === undefined && attempt === 0 && !signal.aborted) {
          await new Promise((r) => setTimeout(r, FETCH_RETRY_WAIT_MS));
          continue;
        }
        throw new Error(signal.aborted ? tr('通信に時間がかかっています。電波のよいところで、もう一度試してください') : tr('通信できませんでした'));
      }
      const r = (await res.json().catch(() => ({}))) as T & { error?: unknown };
      if (!res.ok) throw new Error(typeof r.error === 'string' ? trx(r.error) : tr('うまくいきませんでした'));
      return r;
    }
  } finally {
    busy(-1);
  }
}

/** コースを名前から引く（知らない名前なら最初のコース）。 */
const courseOf = (id: string): Course => COURSES.find((c) => c.id === id) ?? COURSES[0]!;

/** コースの状態の札（D161。良なら出さない）。 */
function goingTag(g: Going | undefined): string {
  return g && g !== 'ryo' ? `<span class="tag going ${g} dot">${tr(GOING_LABEL[g])}</span>` : '';
}

/** 今日のコースの状態の行（卵と今日のカモの画面。D161）。 */
function goingBar(day: string): string {
  const g = goingOf(day);
  return `<div class="event-bar going-bar"><span class="dot ev-tag">${tr('今日のコース')}</span><b class="dot">${tr(GOING_LABEL[g])}</b><span class="small">${g === 'ryo' ? tr('ふつうのコース') : tr('昨夜の雨・風で、{note}', { note: tr(GOING_NOTE[g]) })}</span></div>`;
}

/** パドックの札（D157。好気配・入れ込み・気配いまひとつ。ふつうなら出さない）。 */
function paddockTagHtml(e: Entrant, seed: number): string {
  const s = paddockSign(e, seed);
  const t = paddockTag(s);
  return t ? `<span class="tag ${s.nerves ? 'red' : t.tone === 'good' ? 'good' : 'gray'} pd-tag">${tr(t.text)}</span>` : '';
}

/** パドックの欄（出走前の気配。はじめはたたむ。D157）。 */
function paddockHtml(field: readonly Entrant[], seed: number): string {
  return `<details class="paddock"><summary class="small dot">${tr('パドック（出走前の気配）')}</summary>${field.map((e) => `<div class="pd-row">${laneChip(e.lane)}${lookDuck(e, seed, field.length, 1)}<b>${esc(e.name)}</b><span class="small">${[...paddockWords(paddockSign(e, seed)), ...(demeanor(e, seed, field.length) ? [demeanor(e, seed, field.length)!.words] : [])].map((w) => tr(w)).join('・')}</span></div>`).join('')}
    <div class="small muted">${tr('気配は、今日の調子の手がかり（当たらないこともあります）。表情や仕草は、性格でずれることも')}</div></details>`;
}

/** 出走前のカモの絵（見かけの顔と仕草の印。D164）。 */
function lookDuck(e: Entrant, seed: number, size: number, scale: number): string {
  const d = demeanor(e, seed, size);
  const frame: Frame = !d ? 'run1' : d.face === 'smile' ? 'smile' : d.face === 'droopy' ? 'droopy' : d.face === 'sad' ? 'sad' : 'run1';
  const mark = d?.tell === 'kira' ? 'kira' : d?.tell === 'ase' ? 'ase' : d?.tell === 'yawn' ? 'zzz' : null;
  const stomp = d?.tell === 'stomp';
  return `<span class="look-duck${stomp ? ' stomp' : ''}">${duck(e.look, e.lane, scale, frame)}${mark ? `<span class="tell">${px(mark, scale >= 2 ? 1 : 1)}</span>` : ''}</span>`;
}

/** 着順の書き方（日本語は「3着」、英語は「3rd」）。 */
function placeStr(n: number): string {
  if (lang !== 'en') return `${n}着`;
  const s = n % 100 >= ORDINAL_TEEN_MIN && n % 100 <= ORDINAL_TEEN_MAX ? 'th' : (['th', 'st', 'nd', 'rd'][n % DECIMAL_BASE] ?? 'th');
  return `${n}${s}`;
}

/** 効き目の並び（速＝今日の速さ・伸＝能力の伸び・気＝やる気・信＝信頼。数は矢印の数、マイナスは下がる。D163・D196）。 */
type Fx = ['速' | '伸' | '気' | '信', number][];

/** 効き目の印（「速↑ 伸↑」）。 */
function fxHtml(fx: Fx): string {
  return fx
    .filter(([, v]) => v !== 0)
    .map(([k, v]) => `<i class="${v > 0 ? 'up' : 'down'}">${tr(k)}${v > 0 ? '↑'.repeat(v) : '↓'.repeat(-v)}</i>`)
    .join('');
}

/** エサの効き目（好物と分かっているなら気↑、続けすぎは気↓。とくべつなエサは一長一短。D163）。 */
function foodFx(f: Food, loved: boolean, streak: number): Fx {
  if (streak >= 2) return [['気', -1]];
  if (isBaseFood(f)) return loved ? [['気', 1]] : [];
  const SP: Record<Exclude<Food, BaseFood>, Fx> = {
    cider: [
      ['気', 1],
      ['伸', -1],
    ],
    okayu: [['気', 1]],
    cake: [
      ['気', 1],
      ['速', 1],
    ],
    gochiso: [['速', 2]],
    protein: [
      ['伸', 2],
      ['速', -1],
    ],
  };
  return SP[f];
}

/** 出走前に出すエサ（D158）: いつもの3つとサイダー、その場で出るとくべつなエサ（おかゆ・お祝いケーキ）、pt のエサ（今日の卵・つながっているとき）。 */
function foodChoices(c: Career): Food[] {
  const list: Food[] = [...BASE_FOODS, 'cider'];
  for (const f of ['okayu', 'cake'] as const) if (foodAvailable(c, f)) list.push(f);
  if (c.eggNo === 0 && online && wallet) list.push(...PREMIUM_FOODS);
  return list;
}

/** エサの札（pt のエサは値段。足りない・今日はもう使ったなら押せない）。 */
function foodChip(c: Career, f: Food, enabled: boolean, fx = ''): string {
  const price = isBaseFood(f) ? 0 : SPECIAL_FOODS[f].price;
  // locked: 選べないエサ（その場の条件・pt が足りない）。レースを選ぶ前に押せないだけのときは locked にしない
  const locked = !foodAvailable(c, f) || (price > 0 && (wallet?.pt ?? 0) < price);
  return `<button class="chip big${isBaseFood(f) ? '' : ' special'}" data-f="${f}" aria-pressed="false" ${enabled && !locked ? '' : 'disabled'}${locked ? ' data-locked="1"' : ''}>${tr(FOOD_LABEL[f])}${price ? ` <span class="small">${price}pt</span>` : ''}${fx ? `<span class="fx">${fx}</span>` : ''}</button>`;
}

/** とくべつなエサの説明（出しているものだけ）。 */
function foodNotes(c: Career): string {
  const sp = foodChoices(c).filter((f): f is Exclude<Food, BaseFood> => !isBaseFood(f));
  const premium = sp.some((f) => PREMIUM_FOODS.includes(f));
  return `<details class="food-notes"><summary class="small dot">${tr('とくべつなエサ')}</summary>${sp.map((f) => `<div class="small"><b>${tr(FOOD_LABEL[f])}</b>${tr('：')}${tr(SPECIAL_FOODS[f].note)}</div>`).join('')}${premium ? `<div class="small muted">${tr('pt のエサ（今日の卵だけ・1日1つ）')}${wallet ? `・${tr('いまの pt')} ${wallet.pt}` : ''}</div>` : ''}</details>`;
}

/** 対戦の手順を選ぶ欄（調教・エサ・作戦）。選んだものは onChange で返す。 */
function vsPrepHtml(p: VersusPrep): string {
  const row = (key: string, list: readonly string[], cur: string, label: (x: string) => string) =>
    `<div class="train">${list.map((x) => `<button class="chip" data-${key}="${x}" aria-pressed="${x === cur}">${label(x)}</button>`).join('')}</div>`;
  return `<section class="frame vs-prep"><h2>${tr('調教')}</h2>${row('vt', TRAININGS, p.training, (x) => tr(TRAINING_LABEL[x as Training]))}
    <h2>${tr('エサ')}</h2>${row('vf', FOODS, p.food, (x) => tr(FOOD_LABEL[x as Food]))}
    <h2>${tr('作戦')}</h2>${row('vc', TACTICS, p.tactic, (x) => tr(TACTIC_LABEL[x as Tactic]))}
    <div class="small muted">${tr('対戦は戦績と順位には入りません。何度でも')}</div></section>`;
}
/** 対戦の調教・エサ・作戦のボタンを押したら選び直す。 */
function bindVsPrep(p: VersusPrep, onChange: () => void): void {
  const bind = (key: 'vt' | 'vf' | 'vc', set: (x: string) => void) =>
    app.querySelectorAll<HTMLButtonElement>(`[data-${key}]`).forEach((b) =>
      b.addEventListener('click', () => {
        set(b.dataset[key]!);
        app.querySelectorAll(`[data-${key}]`).forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
        sfx('tap');
        onChange();
      }),
    );
  bind('vt', (x) => (p.training = x as Training));
  bind('vf', (x) => (p.food = x as Food));
  bind('vc', (x) => (p.tactic = x as Tactic));
}

/** 相手のカモの札。 */
const vsDuckRow = (name: string, look: number, sub: string) =>
  `<div class="vs-duck">${duck(look, 0, DUCK_SCALE_SMALL)}<div><b>${esc(name)}</b><div class="small muted">${esc(sub)}</div></div></div>`;

/** 今週のカモの名前（シーズンを走っていれば、その名前）。 */
const myDuckName = (): string => [career?.name, season?.name].find((n) => !!n) ?? '';

/** カモ小屋の引退したカモ（サーバーの /api/kamo/stable。D154）。 */
interface StableDuck {
  id: number;
  name: string;
  look: number;
  date: string;
  eggNo: number;
  hcap: number;
  head: string;
}
/** 対戦で走るカモ（カモ小屋のカモの記録の番号。null は今日のカモ）。 */
let vsRun: number | null = null;
let stableList: StableDuck[] | null = null;

/** カモ小屋を読む（一度読んだら、引退したときに読み直す）。 */
async function loadStable(force = false): Promise<StableDuck[]> {
  if (!online) return [];
  if (stableList && !force) return stableList;
  try {
    stableList = await api<StableDuck[]>('/api/kamo/stable');
  } catch {
    stableList = [];
  }
  return stableList;
}

/** 対戦の送る中身に足す、走るカモ。 */
const runBody = (): { run?: number } => (vsRun === null ? {} : { run: vsRun });

/** ハンデの段の言葉。 */
const hcapLabel = (k: number | null): string => (k === null ? '' : tr(HCAP_LABEL[k] ?? ''));

/**
 * 走るカモを選ぶ欄（今日のカモと、カモ小屋の引退したカモ）を [data-stable] に描く。カモ小屋が空なら何も出さない。
 * 今日のカモがいなければ、カモ小屋のいちばん上のカモを選んでおく。
 * @param onChange 選び直したとき
 */
async function fillStablePicker(onChange: () => void = () => undefined): Promise<void> {
  const list = await loadStable();
  const box = app.querySelector('[data-stable]');
  if (!box) return;
  const today = myDuckName();
  if (vsRun !== null && !list.some((d) => d.id === vsRun)) vsRun = null;
  if (!today && vsRun === null && list.length) vsRun = list[0]!.id;
  if (!list.length) {
    box.replaceChildren();
    return;
  }
  const chip = (id: number | null, look: number, name: string, sub: string) =>
    `<button class="stable-chip" data-stable-run="${id ?? ''}" aria-pressed="${vsRun === id}">${duck(look, 0, 2)}<span><b>${esc(name)}</b><span class="small">${esc(sub)}</span></span></button>`;
  box.innerHTML =
    enPunct(`<section class="frame stable-pick"><h2>${tr('走るカモ')}</h2><div class="stable-row">${today ? chip(null, career?.look ?? 0, today, tr('今日のカモ')) : ''}${list.map((d) => chip(d.id, d.look, d.name, `${tr('カモ小屋')}・${hcapLabel(d.hcap)}`)).join('')}</div>
    <div class="small muted">${tr('ハンデ戦：強いカモほど後ろからスタート（いちばん下のカモとの差）。')}${HCAP_LABEL.map((l, k) => `${tr(l)} ${HANDICAP_BACK[k]}m`).join('・')}</div></section>`);
  box.querySelectorAll<HTMLButtonElement>('[data-stable-run]').forEach((b) =>
    b.addEventListener('click', () => {
      vsRun = b.dataset.stableRun ? Number(b.dataset.stableRun) : null;
      box.querySelectorAll('[data-stable-run]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      sfx('tap');
      onChange();
    }),
  );
}

/** 走るカモのハンデの段（選んだカモ小屋のカモ、なければ今日のカモ）。 */
function myHcap(): number {
  const d = vsRun === null ? null : stableList?.find((x) => x.id === vsRun);
  if (d) return d.hcap;
  return career ? handicapStep(career) : 0;
}

/** 対戦のレースを見せて、結果の画面へ。 */
function vsRace(r: VersusRace, title: string, after: (r: VersusRace) => void): void {
  const course = courseOf(r.course);
  const result = simulateRace(r.field, r.seed, course, r.weather, true);
  raceScreen(r.field, result, {
    title,
    course,
    weather: r.weather,
    training: null,
    food: null,
    marks: [],
    bet: null,
    odds: null,
    crowd: null,
    onDone: () => after(r),
  });
}

/** 対戦の結果（人のカモの着順を大きく。区間のタイムは出さない）。 */
function vsResultScreen(r: VersusRace, head: string, lines: string[], buttons: string, bind: () => void, extra = ''): void {
  const rows = r.order
    .map((i, k) => {
      const e = r.field[i]!;
      return `<tr class="${i === r.me ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td><td>${esc(e.name)}${i === r.me ? tr('<span class="tag yellow">あなた</span>') : ''}<div class="owner">${i === r.me ? tr('あなたのカモ') : e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : tr('CPU のカモ')}${e.back ? `・${tr('{m}m 後ろから', { m: e.back })}` : ''}</div></td></tr>`;
    })
    .join('');
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${head}</div>
    <div class="intro">${duck(r.field[r.me]!.look, 0, DUCK_SCALE_INTRO, r.place === 1 ? 'joy' : 'run1')}</div>
    <section class="frame small center">${lines.join('<br>')}</section>
    <section class="frame"><table class="final">${rows}</table></section>
    ${extra}
    <div class="btns">${buttons}</div>`);
  sfx(r.place === 1 ? 'win' : 'reward');
  bind();
  // 対戦で解除した実績（D166）
  checkUnlocks();
}

/** 対戦のボタン（いっせいレース・挑戦状・招待レース）を結ぶ（あるものだけ）。 */
function bindVsButtons(): void {
  app.querySelector('[data-live]')?.addEventListener('click', () => void liveScreen(), { once: true });
  app.querySelector('[data-duel-new]')?.addEventListener('click', () => void duelNewScreen(), { once: true });
  app.querySelector('[data-room-new]')?.addEventListener('click', () => void liveScreen({ kind: 'create' }), { once: true });
}

/** 対戦のメニュー（D118。今週の画面のボタンを減らすため、3つの対戦をここにまとめる）。 */
function versusMenuScreen(): void {
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('対戦（人のカモと）')}</div>
    <section class="frame small center">${tr('今日のカモか、カモ小屋の引退したカモで、人と勝負します。今日の順位には入りません')}</section>
    <div data-stable></div>
    <section class="frame vs-menu">
      <button class="btn yellow dot" data-live>${tr('いっせいレース')}</button><div class="small">${tr('いま開いている人どうしで、同時に走る（人のカモだけ・2〜6羽）')}</div><div class="small muted" data-vs-wait></div>
      <button class="btn dot" data-duel-new>${tr('挑戦状を作る')}</button><div class="small">${tr('リンクを送って、1対1で勝負（相手の都合のよいときに）')}</div>
      <button class="btn dot" data-room-new>${tr('招待レースを作る')}</button><div class="small">${tr('仲間を招いて、いっせいに走る（30人まで・主がスタート）')}</div>
      <div data-duels></div>
    </section>
    <div class="btns"><button class="btn dot" data-back>${tr('もどる')}</button></div>`);
  bindVsButtons();
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
  void fillVsBox();
  void fillStablePicker();
}

/** シーズンの画面の「対戦」の欄（待っている人数と、自分の挑戦状の結果）。 */
async function fillVsBox(): Promise<void> {
  try {
    const [w, duels] = await Promise.all([api<{ waiting: number }>('/api/kamo/live/waiting'), api<DuelView[]>('/api/kamo/duels')]);
    const wait = app.querySelector('[data-vs-wait]');
    if (wait) wait.textContent = w.waiting > 0 ? tr('いま {n}人が、いっせいレースの相手を待っています', { n: w.waiting }) : '';
    const box = app.querySelector('[data-duels]');
    if (box && duels.length) {
      box.innerHTML = enPunct(
        `<div class="small"><b>${tr('あなたの挑戦状')}</b></div>${duels.map((d) => `<div class="small duel-row">${esc(d.duck.name)}　${d.tries.length ? `${tr('挑んだ人')} ${d.tries.length}${tr('人')}・<b class="hit">${d.wins}${tr('勝')}</b>${d.losses}${tr('敗')}` : tr('まだだれも挑んでいません')}<button class="link" data-duel-open="${d.code}">${tr('見る')}</button></div>`).join('')}`,
      );
      box.querySelectorAll<HTMLButtonElement>('[data-duel-open]').forEach((b) => b.addEventListener('click', () => void duelScreen(b.dataset.duelOpen!)));
    }
  } catch {
    /* 出さない */
  }
}

/** 挑戦状を作る: コースと天気を見て手順を決める → リンクを送る。 */
async function duelNewScreen(): Promise<void> {
  mount(`<div class="boot">${tr('挑戦状を用意しています…')}</div>`);
  let v: DuelView;
  try {
    v = await api<DuelView>('/api/kamo/duel', { name: myDuckName(), ...runBody() });
  } catch (e) {
    return seasonHome(false, (e as Error).message);
  }
  const p: VersusPrep = { ...DEFAULT_PREP };
  const course = courseOf(v.course);
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('挑戦状を作る')}</div>
    <section class="frame small">${vsDuckRow(v.duck.name, v.duck.look, `${tr('あなたのカモ')}・${trx(v.duck.stage)}`)}
      <div class="vs-course"><b>${esc(tr(course.name))}</b> ${weatherTag(v.weather)}</div>${courseBar(course)}
      <div class="small">${tr('このコースと天気で、あなたのカモが待ちます。調教・エサ・作戦を決めると、友だちに送れます')}</div></section>
    ${vsPrepHtml(p)}
    <div class="go-dock"><button class="go dot" data-go>${tr('この手順で挑戦状を出す')}</button></div><div class="small center err" data-err></div>`);
  bindVsPrep(p, () => undefined);
  app.querySelector<HTMLButtonElement>('[data-go]')!.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      duelShareScreen(await api<DuelView>(`/api/kamo/duel/${v.code}/set`, { prep: p }));
    } catch (e) {
      app.querySelector('[data-err]')!.textContent = (e as Error).message;
      btn.disabled = false;
    }
  });
}

/** 自分の挑戦状: リンクを送る・挑んだ人の結果。 */
function duelShareScreen(v: DuelView): void {
  const url = `${location.origin}/c/${v.code}`;
  const text = enPunct(tr('KAMO CUP の挑戦状。わたしのカモ「{name}」に勝てる？', { name: v.duck.name }));
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('挑戦状')}</div>
    <section class="frame small">${vsDuckRow(v.duck.name, v.duck.look, `${tr('あなたのカモ')}・${trx(v.duck.stage)}`)}
      <div class="vs-course"><b>${esc(tr(courseOf(v.course).name))}</b> ${weatherTag(v.weather)}</div>${courseBar(courseOf(v.course))}
      <div class="duel-link dot">${esc(url)}</div>
      <div class="center">${tr('リンクを開いた人は、自分の今日のカモで挑めます（負けたら手順を変えて3回まで・7日まで）。何人でも')}</div></section>
    <div class="btns"><button class="btn yellow dot" data-share>${tr('挑戦状を送る')}</button><button class="btn dot" data-copy>${tr('リンクをコピー')}</button></div>
    <div class="small center" data-copied></div>
    <section class="frame"><h2>${tr('挑んだ人')}（${v.wins}${tr('勝')}${v.losses}${tr('敗')}）</h2>${v.tries.length ? `<table class="final">${v.tries.map((t) => `<tr><td>${esc(t.duck)}<div class="owner">${esc(t.nick)}${tr('さんのカモ')}</div></td><td class="r">${t.won ? `<b class="hit">${tr('あなたの勝ち')}</b>` : tr('あなたの負け')}</td></tr>`).join('')}</table>` : `<div class="small muted">${tr('まだだれも挑んでいません')}</div>`}</section>
    <div class="btns"><button class="btn dot" data-back>${tr('もどる')}</button></div>`);
  app.querySelector('[data-share]')!.addEventListener('click', async () => {
    await shareOut(text, url);
  });
  app.querySelector('[data-copy]')!.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(`${text}\n${url}`);
      app.querySelector('[data-copied]')!.textContent = tr('コピーしました');
    } catch {
      app.querySelector('[data-copied]')!.textContent = url;
    }
  });
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
}

/** 挑戦状のリンクから: 相手のカモを見て、手順を決めて挑む（カモがまだなければ、先に今週の卵を割る）。 */
async function duelScreen(code: string): Promise<void> {
  mount(`<div class="boot">${tr('挑戦状をひらいています…')}</div>`);
  let v: DuelView;
  try {
    v = await api<DuelView>(`/api/kamo/duel/${encodeURIComponent(code)}`);
  } catch (e) {
    mount(
      `<div role="heading" aria-level="1" class="res-head dot">${tr('挑戦状')}</div><section class="frame small center">${esc((e as Error).message)}</section><div class="btns"><button class="btn dot" data-back>${tr('今日の卵へ')}</button></div>`,
    );
    app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
    return;
  }
  if (v.mine) {
    duelShareScreen(v);
    return;
  }
  const course = courseOf(v.course);
  const head = `<div role="heading" aria-level="1" class="res-head dot">${tr('「{duck}」からの挑戦状', { duck: esc(v.duck.name) })}</div>
    <section class="frame small">${vsDuckRow(v.duck.name, v.duck.look, `${v.owner}${tr('さんのカモ')}・${v.duck.stable ? `${tr('カモ小屋')}・` : ''}${trx(v.duck.stage)}`)}<div class="small hcap-line" data-hcap></div>
      <div class="vs-course"><b>${esc(tr(course.name))}</b> ${weatherTag(v.weather)}</div>${courseBar(course)}</section>${v.myTry ? '' : inviteLine()}`;
  const last = v.myTry
    ? `${v.myTry.place < v.myTry.ownerPlace ? `<b class="hit">${tr('あなたの勝ち')}</b>` : tr('あなたの負け')}（${tr('あなた')} ${placeStr(v.myTry.place)}・${esc(v.duck.name)} ${placeStr(v.myTry.ownerPlace)}）`
    : '';
  if (v.expired || (v.myTry && v.myTry.left <= 0)) {
    mount(`${head}<section class="frame small center">${v.myTry ? last : tr('この挑戦状は期限が切れました')}</section>
      <div class="btns"><button class="btn yellow dot" data-new>${tr('自分も挑戦状を作る')}</button><button class="btn dot" data-back>${tr('今日のカモへ')}</button></div>`);
    app.querySelector('[data-new]')!.addEventListener('click', () => void duelNewScreen());
    app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
    return;
  }
  // まだカモがいなければ、今日の卵を割って名前をつけてから（カモ小屋に引退したカモがいれば、そのカモでも受けられる）
  if (!myDuckName()) {
    season ??= await fetchSeason();
    if (!season?.name && !(await loadStable()).length) {
      mount(`${head}<section class="frame small center">${tr('受けて立つには、あなたのカモが要ります。今日の卵を割って、名前をつけましょう（10秒）')}</section>
        <div class="go-dock"><button class="go dot" data-hatch>${tr('卵を割って受けて立つ')}</button></div>`);
      app.querySelector('[data-hatch]')!.addEventListener(
        'click',
        () => {
          pendingDuel = code;
          eggNo = 0;
          eggScreen();
        },
        { once: true },
      );
      return;
    }
  }
  const p: VersusPrep = { ...DEFAULT_PREP };
  mount(`${head}${v.myTry ? `<section class="frame small center">${tr('前の勝負')}: ${last}<br>${tr('手順を変えて、もう一度（あと{n}回）', { n: v.myTry.left })}</section>` : ''}<div data-stable></div>${vsPrepHtml(p)}
    <div class="go-dock"><button class="go dot" data-go>${tr('勝負！')}</button></div><div class="small center err" data-err></div>`);
  bindVsPrep(p, () => undefined);
  // ハンデ（D154）: どちらが何 m 後ろからか
  const showHcap = () => {
    const el = app.querySelector('[data-hcap]');
    if (!el || v.duck.hcap === null) return;
    const mine = HANDICAP_BACK[myHcap()]!;
    const theirs = HANDICAP_BACK[v.duck.hcap]!;
    const low = Math.min(mine, theirs);
    el.textContent = mine === theirs ? tr('ハンデなし（同じ段）') : tr('ハンデ：あなた {a}m・相手 {b}m 後ろからスタート', { a: mine - low, b: theirs - low });
  };
  void fillStablePicker(showHcap).then(showHcap);
  app.querySelector<HTMLButtonElement>('[data-go]')!.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      const r = await api<VersusRace & { ownerAt: number; ownerPlace: number; left: number; invite?: { status: string; amount: number } }>(
        `/api/kamo/duel/${v.code}/run`,
        { prep: p, name: myDuckName(), ...runBody() },
      );
      const thanks = r.invite && r.invite.amount > 0 ? [`<b class="hit">${tr('はじめてのお祝い')} +${r.invite.amount}pt</b>`] : [];
      if (r.invite) invitePt = 0;
      count('duel_run');
      vsRace(r, tr('挑戦状'), () => {
        const won = r.place < r.ownerPlace;
        vsResultScreen(
          r,
          won ? tr('挑戦状に勝った！') : tr('挑戦状に負けた…'),
          [
            `${tr('あなた')} <b>${placeStr(r.place)}</b>・${esc(v.duck.name)}（${esc(v.owner)}${tr('さん')}）<b>${placeStr(r.ownerPlace)}</b>`,
            ...(r.left > 0 ? [tr('手順を変えて、もう一度（あと{n}回）', { n: r.left })] : []),
            ...thanks,
          ],
          `${r.left > 0 ? `<button class="btn yellow dot" data-retry>${tr('もう一度挑む')}</button>` : ''}<button class="btn ${r.left > 0 ? '' : 'yellow '}dot" data-new>${tr('自分も挑戦状を作る')}</button><button class="btn dot" data-back>${(season?.races ?? 0) === 0 ? tr('1戦目へ') : tr('今日のカモへ')}</button>`,
          () => {
            app.querySelector('[data-retry]')?.addEventListener('click', () => void duelScreen(v.code));
            app.querySelector('[data-new]')!.addEventListener('click', () => void duelNewScreen());
            app
              .querySelector('[data-back]')!
              .addEventListener('click', () => ((season?.races ?? 0) === 0 && career?.eggNo === 0 ? void startSeasonRace() : void goHome()));
          },
        );
      });
    } catch (e) {
      app.querySelector('[data-err]')!.textContent = (e as Error).message;
      btn.disabled = false;
    }
  });
}

/** いっせいレースの入り方: だれでも入れる部屋（既定）／招待レースを作る／同じ部屋の次のレースを作る（主）／合言葉で入る。 */
type LiveEntry = { kind: 'public' } | { kind: 'create' } | { kind: 'next'; code: string } | { kind: 'join'; code: string };

/** 招待レースの招待リンク。 */
const roomUrl = (code: string) => `${location.origin}/duck.html?room=${code}`;

/**
 * いっせいレース: 開いている人どうし（または招待レース）で、同じ時間のうちに手順を選んで、いっせいに走る。
 * 招待レース（D111）は、招待リンクで入り、主がスタートする。6羽をこえたら組に分け、同じコース・天気のタイムで全体の順位。
 */
async function liveScreen(entry: LiveEntry = { kind: 'public' }): Promise<void> {
  mount(`<div class="boot">${entry.kind === 'public' ? tr('いっせいレースの相手を探しています…') : tr('部屋をひらいています…')}</div>`);
  let v: LiveView;
  try {
    v =
      entry.kind === 'create'
        ? await api<LiveView>('/api/kamo/live/room', { name: myDuckName(), ...runBody() })
        : entry.kind === 'next'
          ? await api<LiveView>('/api/kamo/live/room', { code: entry.code })
          : await api<LiveView>('/api/kamo/live/join', {
              name: myDuckName() || undefined,
              ...runBody(),
              ...(entry.kind === 'join' ? { code: entry.code } : {}),
            });
  } catch (e) {
    return seasonHome(false, (e as Error).message);
  }
  count('live_join');
  const p: VersusPrep = { ...DEFAULT_PREP };
  const course = courseOf(v.course);
  let offset = v.now - Date.now();
  let prepSec = 60;
  const room = v.code;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${room ? tr('招待レース') : tr('いっせいレース')}</div>
    <section class="frame small center"><div class="dot live-clock" data-clock></div><div data-phase></div></section>
    ${
      room
        ? `<section class="frame small room-box"><div>${tr('合言葉')} <b class="dot room-code">${esc(room)}</b>　${tr('{n}人まで', { n: 30 })}</div>
      <div class="duel-link dot">${esc(roomUrl(room))}</div>
      <div class="btns tight"><button class="btn yellow dot" data-invite>${tr('仲間を招待')}</button><button class="btn dot" data-copy-room>${tr('リンクをコピー')}</button></div><div class="small center" data-copied></div>
      <div data-host-box></div></section>`
        : ''
    }
    <section class="frame small"><div class="vs-course"><b>${esc(tr(course.name))}</b> ${weatherTag(v.weather)}</div>${courseBar(course)}
      <div data-members></div></section>
    ${vsPrepHtml(p)}
    <div class="go-dock"><button class="go dot" data-ready>${tr('この手順で決める')}</button></div><div class="small center err" data-err></div>
    <div class="btns"><button class="btn dot" data-leave>${room && v.host ? tr('もどる') : tr('やめる')}</button></div>`);
  bindVsPrep(p, () => {
    const b = app.querySelector<HTMLButtonElement>('[data-ready]');
    if (b && !b.disabled) b.textContent = tr('この手順で決める');
  });
  let alive = true;
  /** まだこの画面にいるか（待っているあいだに end で変わるので、読むたびに確かめる）。 */
  const isAlive = (): boolean => alive;
  let timer = 0;
  const end = () => {
    alive = false;
    window.clearInterval(timer);
  };
  stop = end;
  // 主のスタートの欄（手順を選ぶ時間・スタート）
  const hostBox = () => {
    const box = app.querySelector('[data-host-box]');
    if (!box) return;
    if (!room || v.status !== 'lobby') {
      box.replaceChildren();
      return;
    }
    if (!v.host) {
      box.innerHTML = enPunct(`<div class="small muted">${tr('主がスタートするのを待っています')}</div>`);
      return;
    }
    if (box.querySelector('[data-start-room]')) {
      const b = box.querySelector<HTMLButtonElement>('[data-start-room]')!;
      b.disabled = v.members.length < 2;
      b.textContent = tr('スタート（{n}人）', { n: v.members.length });
      return;
    }
    box.innerHTML = enPunct(`<div class="small">${tr('手順を選ぶ時間')}</div><div class="train">${Object.values(ROOM_PREP_SEC)
      .map((s) => `<button class="chip" data-psec="${s}" aria-pressed="${s === prepSec}">${s}${tr('秒')}</button>`)
      .join('')}</div>
      <button class="go dot" data-start-room ${v.members.length < 2 ? 'disabled' : ''}>${tr('スタート（{n}人）', { n: v.members.length })}</button>`);
    box.querySelectorAll<HTMLButtonElement>('[data-psec]').forEach((b) =>
      b.addEventListener('click', () => {
        prepSec = Number(b.dataset.psec);
        box.querySelectorAll('[data-psec]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      }),
    );
    box.querySelector('[data-start-room]')!.addEventListener('click', async (ev) => {
      const b = ev.currentTarget as HTMLButtonElement;
      b.disabled = true;
      try {
        v = await api<LiveView>(`/api/kamo/live/${v.id}/start`, { prepSec });
        sfx('start');
        render();
      } catch (e) {
        app.querySelector('[data-err]')!.textContent = (e as Error).message;
        b.disabled = false;
      }
    });
  };
  const render = () => {
    const now = Date.now() + offset;
    const left = Math.max(0, Math.ceil(((v.status === 'lobby' ? v.lockAt : (v.prepUntil ?? v.lockAt)) - now) / SECOND_MS));
    const clock = app.querySelector('[data-clock]');
    const phase = app.querySelector('[data-phase]');
    if (clock)
      clock.textContent =
        v.status === 'lobby'
          ? room
            ? tr('仲間を待っています（{n}人）', { n: v.members.length })
            : tr('人を待っています　あと{n}秒', { n: left })
          : tr('手順を決める時間　あと{n}秒', { n: left });
    if (phase)
      phase.textContent =
        v.status === 'lobby'
          ? room
            ? tr('そろったら主がスタート。待っているあいだに手順を決めてもOK')
            : tr('集まった人がそろったら、手順を決めていっせいに走ります。待っているあいだに決めてもOK')
          : tr('全員が決めるか、時間になったらスタート。決めなかったカモは休ませて走ります');
    const ms = app.querySelector('[data-members]');
    // ハンデ（D154）: いちばん下の段のカモとの差（組に分かれたときは、組の中で決まる）
    const backOf = (k: number | null) => HANDICAP_BACK[k ?? 0] ?? 0;
    const lowBack = Math.min(...v.members.map((m) => backOf(m.hcap)));
    if (ms)
      ms.innerHTML = enPunct(
        `<table class="final live-members">${v.members.map((m) => `<tr class="${m.me ? 'me' : ''}"><td>${duck(m.look, 0, 2)}</td><td>${esc(m.duck)}${m.me ? tr('<span class="tag yellow">あなた</span>') : ''}${m.host ? `<span class="tag">${tr('主')}</span>` : ''}<div class="owner">${esc(m.nick)}${tr('さん')}・${esc(trx(m.stage))}${backOf(m.hcap) > lowBack ? `・${tr('{m}m 後ろから', { m: backOf(m.hcap) - lowBack })}` : ''}</div></td><td class="r small">${m.ready ? `<b class="hit">${tr('決めた')}</b>` : tr('考え中')}</td></tr>`).join('')}</table><div class="small muted">${room ? tr('{n}人（6羽をこえたら組に分けて走り、同じコースのタイムで全体の順位）', { n: v.members.length }) : tr('{n}羽（6羽まで。人のカモだけで走ります）', { n: v.members.length })}</div>`,
      );
    hostBox();
  };
  const finish = () => {
    end();
    if (v.status === 'solo') {
      mount(`<div role="heading" aria-level="1" class="res-head dot">${tr('いっせいレース')}</div>
        <section class="frame small center">${room ? tr('部屋が閉じました') : tr('いまは相手が見つかりませんでした。もう一度さがすか、挑戦状を友だちに送ってみましょう')}</section>
        <div class="btns"><button class="btn yellow dot" data-again>${room ? tr('招待レースを作る') : tr('もう一度さがす')}</button><button class="btn dot" data-new>${tr('挑戦状を作る')}</button><button class="btn dot" data-back>${tr('もどる')}</button></div>`);
      app.querySelector('[data-again]')!.addEventListener('click', () => void liveScreen(room ? { kind: 'create' } : { kind: 'public' }));
      app.querySelector('[data-new]')!.addEventListener('click', () => void duelNewScreen());
      app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
      return;
    }
    const r = v.race!;
    vsRace(r, room ? tr('招待レース') : tr('いっせいレース'), () => {
      const humans = r.field.filter((e) => e.owner).length;
      const beat = r.order.slice(r.place).filter((i) => r.field[i]!.owner && i !== r.me).length;
      const many = r.heats > 1;
      // 組が2つ以上なら、全体の順位（タイム順）を見せる
      const overall = many
        ? `<section class="frame"><h2>${tr('全体の順位（{n}組・同じコースのタイム）', { n: r.heats })}</h2><table class="final">${r.overall.map((x, k) => `<tr class="${x.me ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${duck(x.look, 0, 2)}</td><td>${esc(x.duck)}${x.me ? tr('<span class="tag yellow">あなた</span>') : ''}<div class="owner">${esc(x.nick)}${tr('さん')}・${tr('{n}組', { n: x.heat })}</div></td><td class="r dot">${x.time.toFixed(1)}${tr('秒')}</td></tr>`).join('')}</table></section>`
        : '';
      const head = many
        ? r.overallPlace === 1
          ? tr('全体 1位！')
          : tr('全体 {n}位', { n: r.overallPlace })
        : r.place === 1
          ? tr('いっせいレース 1着！')
          : `${tr('いっせいレース')} ${placeStr(r.place)}`;
      const line = many
        ? tr('{n}人のうち {p}位（組の中では {q}）', { n: r.overall.length, p: r.overallPlace, q: placeStr(r.place) })
        : r.place === 1
          ? tr('ほかの {n}羽に、ぜんぶ勝ちました', { n: humans - 1 })
          : beat > 0
            ? tr('ほかの {n}羽のうち、{b}羽に勝ちました', { n: humans - 1, b: beat })
            : tr('あと一歩。手順を変えて、もう一度');
      const again = room ? (v.host ? tr('次のレース（同じ部屋）') : tr('次のレースへ')) : tr('もう一度');
      vsResultScreen(
        r,
        head,
        [line, ...(r.pt > 0 ? [`<b class="hit">+${r.pt}pt</b>`] : [])],
        `<button class="btn yellow dot" data-again>${again}</button><button class="btn dot" data-back>${tr('今日のカモへ')}</button>`,
        () => {
          app
            .querySelector('[data-again]')!
            .addEventListener(
              'click',
              () => void liveScreen(room ? (v.host ? { kind: 'next', code: room } : { kind: 'join', code: room }) : { kind: 'public' }),
            );
          app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
        },
        overall,
      );
    });
  };
  const poll = async () => {
    if (!alive) return;
    try {
      const nv = await api<LiveView>(`/api/kamo/live/${v.id}`);
      if (!isAlive()) return;
      v = nv;
      offset = v.now - Date.now();
      if (v.status === 'done' || v.status === 'solo') {
        finish();
        return;
      }
    } catch {
      /* 次にまた読む */
    }
    render();
  };
  render();
  timer = window.setInterval(() => {
    render();
  }, LIVE_TICK_MS);
  const loop = async () => {
    while (alive) {
      await poll();
      await new Promise((res) => setTimeout(res, LIVE_POLL_MS));
    }
  };
  void loop();
  if (room) {
    const text = enPunct(tr('KAMO CUP の部屋で、いっせいにカモを走らせよう。合言葉 {code}', { code: room }));
    app.querySelector('[data-invite]')?.addEventListener('click', async () => {
      await shareOut(text, roomUrl(room));
    });
    app.querySelector('[data-copy-room]')?.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(`${text}\n${roomUrl(room)}`);
        app.querySelector('[data-copied]')!.textContent = tr('コピーしました');
      } catch {
        app.querySelector('[data-copied]')!.textContent = roomUrl(room);
      }
    });
  }
  app.querySelector<HTMLButtonElement>('[data-ready]')!.addEventListener('click', async (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    btn.disabled = true;
    try {
      v = await api<LiveView>(`/api/kamo/live/${v.id}/prep`, { prep: p, name: myDuckName() || undefined });
      btn.textContent = tr('決めました');
      app.querySelector('[data-err]')!.textContent = tr('選びなおすと、もう一度決められます');
      btn.disabled = false;
      sfx('reward');
      if (v.status === 'done') {
        finish();
        return;
      }
      render();
    } catch (e) {
      app.querySelector('[data-err]')!.textContent = (e as Error).message;
      btn.disabled = false;
    }
  });
  app.querySelector('[data-leave]')!.addEventListener(
    'click',
    async () => {
      end();
      await api(`/api/kamo/live/${v.id}/leave`, {}).catch(() => undefined);
      void goHome();
    },
    { once: true },
  );
}

// ---------------------------------------------------------------- カモ図鑑

/** カモ図鑑。出会った見た目を番号順に並べ、育てたカモには印をつける。下に育てたカモの記録。 */
function albumScreen(notice = '', bad = false): void {
  const al = loadAlbum();
  const raisedLooks = new Set(al.raised.map((e) => e.look));
  const st = streak(al.days, date);
  const seen = al.seen.toSorted((a, b) => a - b);
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('カモ図鑑')} ${al.seen.length}/${LOOK_TOTAL}</div>
    <section class="frame small center">${tr('連続')} <b class="hit">${dayCount(st.count)}</b>　${tr('育てたカモ')} ${al.raised.length}${tr('羽')}<br><span class="muted">${tr('一緒に走ったカモも図鑑に入ります。黄色の枠は、あなたが育てたカモ')}</span></section>
    <section class="frame">${seen.length ? `<div class="album-grid">${seen.map((l) => `<span class="album-cell ${raisedLooks.has(l) ? 'mine' : ''}" title="#${String(l).padStart(LOOK_DIGITS, '0')} ${esc(lookLabel(l) || tr('ふつう'))}">${duck(l, 0, 2)}</span>`).join('')}</div>` : tr('<div class="small muted">まだいません。卵をかえして走らせましょう</div>')}</section>
    ${
      al.raised.length
        ? `<section class="frame"><h2>${tr('育てたカモ')}</h2><table class="album-list">${al.raised
            .toReversed()
            .slice(0, ALBUM_RAISED_SHOW)
            .map(
              (e) =>
                `<tr><td>${duck(e.look, 0, 2)}</td><td>${esc(e.name)}<div class="owner">${e.eggNo ? `${jpDay(e.date)}${tr(' おかわり')}` : `${jpDay(e.date)}${tr('の週')}`}　${esc(e.strip)}</div></td><td class="r small">${esc(trx(e.head))}<div class="owner">${tr('上位')}${e.topPercent}% ${esc(tr(e.title))}</div>${e.id ? `<a class="card-link" href="/k/${e.id}">${tr('カードを見る')}</a>` : ''}</td></tr>`,
            )
            .join('')}</table></section>`
        : ''
    }
    ${
      online && login.providers.length
        ? `<section class="frame login-box"><h2>${tr('記録を守る')}</h2>
      <div class="small">${tr('{0} とつなぐと、端末を替えても、ブラウザのデータが消えても、同じ記録で続けられます。受け取るのはアカウントの番号だけです（名前・メールは受け取りません）。').replace('{0}', login.providers.map((p) => PROVIDER_NAME[p] ?? p).join(tr(' か ')))}</div>
      <div class="btns one">${login.providers.map((p) => (login.linked.includes(p) ? `<div class="small hit center">${tr('{0} とつないであります').replace('{0}', PROVIDER_NAME[p] ?? p)}</div>` : `<a class="btn dot" href="/auth/${p}/start">${tr('{0} とつなぐ').replace('{0}', PROVIDER_NAME[p] ?? p)}</a>`)).join('')}</div>
      <div class="small muted">${tr('ほかの端末で同じボタンを押すと、この記録をよびだせます（その端末でいま遊んでいる記録とは入れかわります）。')}</div>
      <div class="small ${bad ? 'err' : 'hit'}" data-amsg>${esc(notice)}</div></section>`
        : notice
          ? `<section class="frame small center ${bad ? 'err' : 'hit'}">${esc(notice)}</section>`
          : ''
    }
    ${
      online
        ? `<section class="frame transfer"><h2>${tr('端末の引き継ぎ')}</h2>
      <div class="small">${tr('別の端末で続けるときは、この端末でコードを出し、別の端末で入れます（24時間有効・1回だけ）。')}</div>
      <div class="btns"><button class="btn dot" data-issue>${tr('コードを出す')}</button></div>
      <div class="dot code-out" data-code></div>
      <div class="name-row"><input class="f dot" data-redeem maxlength="9" placeholder="${tr('コード8文字')}" aria-label="${tr('引き継ぎコード')}" autocomplete="off"><button class="btn mini" data-use>${tr('入れる')}</button></div>
      <div class="small" data-tmsg></div></section>`
        : ''
    }
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
  const msg = (t: string) => {
    const el = app.querySelector('[data-tmsg]');
    if (el) el.textContent = t;
  };
  app.querySelector('[data-issue]')?.addEventListener('click', async () => {
    try {
      const res = await fetch('/api/kamo/transfer', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      const r = (await res.json()) as { code?: unknown; error?: unknown };
      if (res.ok && typeof r.code === 'string')
        app.querySelector('[data-code]')!.textContent = `${r.code.slice(0, TRANSFER_CODE_HALF)} ${r.code.slice(TRANSFER_CODE_HALF)}`;
      else msg(typeof r.error === 'string' ? r.error : tr('コードを出せませんでした'));
    } catch {
      msg(tr('通信できませんでした'));
    }
  });
  app.querySelector('[data-use]')?.addEventListener('click', async () => {
    const code = app.querySelector<HTMLInputElement>('[data-redeem]')!.value;
    try {
      const res = await fetch('/api/kamo/transfer/redeem', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ code }),
      });
      const r = (await res.json()) as { key?: unknown; error?: unknown };
      if (res.ok && typeof r.key === 'string') {
        KEY = r.key;
        await syncAlbum();
        albumScreen();
        msg(tr('引き継ぎました'));
      } else msg(typeof r.error === 'string' ? r.error : tr('引き継げませんでした'));
    } catch {
      msg(tr('通信できませんでした'));
    }
  });
}

/** サーバーから届く今日の決勝の様子（src/server/kamo.ts の FinalView）。 */
interface FinalView {
  date: string;
  closeAt: string;
  closed: boolean;
  counts: number[];
  odds: number[];
  mine: number | null;
  seed: number | null;
  winnerLane: number | null;
}

/** サーバーの返事が決勝の様子の形をしているか。 */
function isFinalView(x: unknown): x is FinalView {
  const o = x as FinalView | null;
  return !!o && typeof o.date === 'string' && typeof o.closed === 'boolean' && Array.isArray(o.counts) && Array.isArray(o.odds);
}

/**
 * 今日の決勝（みんなのカモ）。未勝利で終わった人も、いちばんの見せ場に参加できる。
 * サーバーにつながれば、締切（21時）まで1人1つ予想し、締切のあとに全員で同じレースを見る（種は締切まで秘密）。
 * つながらなければ、端末だけの練習（仮の見物人300人）で、すぐにレースを見る。
 */
async function finalScreen(): Promise<void> {
  if (!online) {
    finalPractice();
    return;
  }
  mount(tr('<div class="boot">今夜の予想レースをひらいています…</div>'));
  let v: unknown = null;
  try {
    const res = await fetch('/api/kamo/final', { credentials: 'same-origin' });
    if (res.ok) v = await res.json();
  } catch {
    v = null;
  }
  if (!isFinalView(v)) {
    finalPractice();
    return;
  }
  // 今夜の出走表は20時30分に決まる（D147）。それまでは予想できない
  const mv = v as Partial<MainView>;
  if (mv.open === false) {
    mount(
      enPunct(`${finalTabs('main')}<div role="heading" aria-level="1" class="res-head dot">${tr('21:00 メインレース')}</div>
      <section class="frame small center">${tr('今夜の出走表は{t}に決まります。その日に G1 まで上がった人のカモが走ります（いなければ、みんなのカモのレース）。予想はそこから21時まで。', { t: jstTime(mv.openAt ?? v.closeAt) })}</section>
      <div class="go-dock"><button class="go dot" data-back>${tr('卵にもどる')}</button></div>`),
    );
    bindFinalTabs('main');
    app.querySelector('[data-back]')!.addEventListener('click', () => void goHome(), { once: true });
    return;
  }
  // 人のカモの夜（KAMO CUP の本戦・人が足りない夜の G1）は、サーバーの出走表で（D125）
  const kind = mv.kind;
  if (kind === 'cup' || kind === 'main') {
    finalMain(v as MainView);
    return;
  }
  finalLive(v);
}

/** 今夜の予想レースの、pt で買う予想のようす（src/server/kamoticket.ts の TicketView。D162）。 */
interface TicketView {
  date: string;
  race: 'main' | 'last';
  size: number;
  open: boolean;
  closed: boolean;
  price: number;
  counts: Record<TicketKind, Record<string, number>>;
  mine: Partial<Record<TicketKind, { a: number; b: number }>>;
  top3: number[] | null;
  results: Partial<Record<TicketKind, { hit: boolean; odds: number; payout: number }>>;
}

/**
 * pt で買う予想（2連単・ワイド）の欄を [data-tickets="race"] に描く（D162）。種類ごとに2羽を選び、倍率を見て買う。
 * 締切のあとは、当たり・外れと払い戻し。
 */
async function fillTickets(race: 'main' | 'last', rows: { lane: number; name: string }[], msg = ''): Promise<void> {
  if (!online) return;
  let v: TicketView;
  try {
    v = await api<TicketView>(`/api/kamo/ticket?race=${race}`);
  } catch {
    return;
  }
  const box = app.querySelector(`[data-tickets="${race}"]`);
  if (!box || !v.size) return;
  const pick: Record<TicketKind, [number | null, number | null]> = {
    exacta: [v.mine.exacta?.a ?? null, v.mine.exacta?.b ?? null],
    wide: [v.mine.wide?.a ?? null, v.mine.wide?.b ?? null],
  };
  const nameOf = (lane: number) => rows.find((r) => r.lane === lane)?.name ?? '';
  const render = () => {
    const part = (k: TicketKind) => {
      const [a, b] = pick[k];
      const res = v.results[k];
      const mine = v.mine[k];
      const odds = a && b && a !== b ? ticketOdds(k, v.counts[k], v.size, comboKey(k, a, b)) : null;
      const slot = (i: 0 | 1) =>
        `<div class="small dot">${k === 'exacta' ? (i === 0 ? tr('1着') : tr('2着')) : i === 0 ? tr('1羽目') : tr('2羽目')}</div><div class="train tk-row">${rows.map((r) => `<button class="chip tk" data-tk="${k}:${i}:${r.lane}" aria-pressed="${pick[k][i] === r.lane}" ${v.open ? '' : 'disabled'}>${laneChip(r.lane)}</button>`).join('')}</div>`;
      const head = `<h2>${tr(TICKET_LABEL[k])} <span class="small muted">${tr(TICKET_NOTE[k])}</span></h2>`;
      if (v.closed) {
        return `<div class="tk-part">${head}${mine ? `<div>${tr('あなたの予想')} <b class="dot">${mine.a}-${mine.b}</b>${res ? (res.hit ? ` <b class="hit">${tr('当たり！')} +${res.payout}pt（${res.odds.toFixed(1)}${tr('倍')}）</b> <button class="btn mini yellow" data-tk-card="${k}">${tr('的中カード')}</button>` : ` ${tr('外れ')}`) : ''}</div>` : `<div class="small muted">${tr('買っていません')}</div>`}</div>`;
      }
      return `<div class="tk-part">${head}${slot(0)}${slot(1)}
        <div class="tk-buy">${a && b && a !== b ? `<b class="dot">${a}-${b}</b> ${esc(nameOf(a))}・${esc(nameOf(b))}　<b class="odds dot">${odds!.toFixed(1)}${tr('倍')}</b>` : `<span class="small muted">${tr('ちがう2羽を選ぶ')}</span>`}
        <button class="btn mini" data-tk-buy="${k}" ${a && b && a !== b ? '' : 'disabled'}>${mine ? (mine.a === a && mine.b === b ? tr('買いました') : tr('これに変える')) : `${tr('買う')} ${v.price}pt`}</button></div></div>`;
    };
    box.innerHTML = enPunct(`<section class="frame tickets"><h2>${tr('pt で買う予想')}</h2>
      <div class="small muted">${tr('1枚 {p}pt（レースごとに種類ごと1枚。締切の前なら、組み合わせを変えても追加の pt はかかりません）。当てた人が少ないほど高配当', { p: v.price })}${v.top3 ? `<br>${tr('1〜3着')}: ${v.top3.join('-')}` : ''}</div>
      ${part('exacta')}${part('wide')}<div class="small err" data-tk-msg>${esc(msg)}</div></section>`);
    box.querySelectorAll<HTMLButtonElement>('[data-tk]').forEach((b) =>
      b.addEventListener('click', () => {
        const [k, i, lane] = (b.dataset.tk ?? '').split(':');
        pick[k as TicketKind][Number(i) as 0 | 1] = Number(lane);
        sfx('tap');
        render();
      }),
    );
    // 2連単・ワイドの的中カード（D168）
    box
      .querySelectorAll<HTMLButtonElement>('[data-tk-card]')
      .forEach((b) => b.addEventListener('click', () => void hitCardScreen(v.date, race, b.dataset.tkCard as TicketKind), { once: true }));
    box.querySelectorAll<HTMLButtonElement>('[data-tk-buy]').forEach((b) =>
      b.addEventListener('click', async () => {
        const k = b.dataset.tkBuy as TicketKind;
        const [a, bb] = pick[k];
        b.disabled = true;
        try {
          await api<TicketView>('/api/kamo/ticket', { race, kind: k, a, b: bb });
          sfx('reward');
          void refreshWallet();
          return void fillTickets(race, rows);
        } catch (e) {
          return void fillTickets(race, rows, (e as Error).message);
        }
      }),
    );
  };
  render();
}

/** 的中カードの中身（src/pixel/hit-card.ts の HitCardData）。 */
interface HitCard {
  raceName: string;
  kind?: 'win' | TicketKind;
  lane: number;
  name: string;
  look: number;
  second?: { lane: number; name: string; look: number };
  odds: number;
  total: number;
  winners: number;
  title?: string | null;
}

/** 的中カードの「〇人中△人だけ」。 */
const hitRare = (c: HitCard): string => {
  // カードと同じ言い方（人が少ない・全員が当てたときは「だけ」と言わない。D169）
  if (c.total <= 1) return tr('ひとりで予想して的中');
  if (c.winners >= c.total) return tr('{t}人みんな的中', { t: c.total });
  if (c.total < HIT_ONLY_MIN) return tr('{t}人中 {w}人が的中', { t: c.total, w: c.winners });
  return c.winners === 1 ? tr('{t}人中 ひとりだけ', { t: c.total }) : tr('{t}人中 {w}人だけ', { t: c.total, w: c.winners });
};

/** 的中カードを作って、シェア・保存する画面（D167）。カードの絵はサーバーが描く（着地ページの OGP と同じ絵）。 */
async function hitCardScreen(date: string, race: 'main' | 'last', kind: 'win' | TicketKind = 'win'): Promise<void> {
  mount(`<div class="boot">${tr('的中カードを作っています…')}</div>`);
  let h: { code: string; card: HitCard };
  try {
    h = await api<{ code: string; card: HitCard }>('/api/kamo/hitcard', { date, race, kind, lang });
  } catch (e) {
    return seasonHome(false, (e as Error).message);
  }
  const url = `${location.origin}/h/${h.code}`;
  const img = `/og/h/${h.code}.png`;
  const c2 = h.card.second;
  const pickLine = c2
    ? `${tr(TICKET_LABEL[h.card.kind === 'wide' ? 'wide' : 'exacta'])} ${h.card.lane}${h.card.kind === 'wide' ? '-' : '→'}${c2.lane}（${h.card.name}・${c2.name}）・${h.card.odds.toFixed(1)}${tr('倍')}`
    : `${h.card.lane}${tr('番')} ${h.card.name}・${h.card.odds.toFixed(1)}${tr('倍')}`;
  const text = enPunct([`KAMO CUP ${tr('的中！')} ${trx(h.card.raceName)}`, pickLine, hitRare(h.card), '#KAMOCUP'].join('\n'));
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('的中カード')}</div>
    <section class="retire card-img"><img class="card-png" src="${img}" alt="${tr('的中カード')}" width="1200" height="630"></section>
    <div class="btns"><button class="btn yellow dot" data-share>${tr('シェアする')}</button><button class="btn dot" data-save>${tr('画像を保存')}</button><button class="btn dot" data-copy>${tr('文をコピー')}</button></div>
    <div class="small center muted">${tr('外れた人の予想や、レースの中身は載りません')}</div>
    <div class="btns"><button class="btn dot" data-back>${tr('もどる')}</button></div>`);
  sfx('card');
  const file = async (): Promise<File | null> => {
    try {
      const b = await (await fetch(img)).blob();
      return new File([b], `kamo-cup-hit-${date}-${race}-${kind}.png`, { type: 'image/png' });
    } catch {
      return null;
    }
  };
  app.querySelector('[data-share]')!.addEventListener('click', async () => {
    count('share');
    await shareOut(text, url, await file());
  });
  app.querySelector('[data-save]')!.addEventListener('click', async () => {
    const f = await file();
    if (!f) return;
    const a = document.createElement('a');
    a.href = URL.createObjectURL(f);
    a.download = f.name;
    a.click();
  });
  app.querySelector('[data-copy]')!.addEventListener('click', () => void navigator.clipboard.writeText(`${text}\n${url}`).catch(() => undefined));
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
}

/** 的中カードの着地ページ（/h/合言葉。D167）: カードと、今夜の予想への誘い。 */
async function hitLanding(code: string): Promise<void> {
  count('land');
  let h: { code: string; card: HitCard } | null = null;
  try {
    h = await api<{ code: string; card: HitCard }>(`/api/kamo/hitcard/${encodeURIComponent(code)}`);
  } catch {
    h = null;
  }
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${h ? `${tr('的中！')} ${esc(trx(h.card.raceName))}` : 'KAMO CUP'}</div>
    ${
      h
        ? `<section class="retire card-img"><img class="card-png" src="/og/h/${h.code}.png" alt="${tr('的中カード')}" width="1200" height="630"></section>
      <section class="frame small center"><b class="hit">${esc(hitRare(h.card))}</b><br>${tr('毎晩21時の KAMO CUP を、だれでも無料で予想できます。当てた人が少ないほど高配当。')}</section>`
        : `<section class="frame small center">${tr('カードが見つかりませんでした')}</section>`
    }
    ${inviteLine()}
    <div class="go-dock"><button class="go dot" data-play>${tr('今夜の予想に参加する')}</button></div>
    <div class="btns"><button class="btn dot" data-egg>${tr('今日の卵で遊ぶ')}</button></div>`);
  app.querySelector('[data-play]')!.addEventListener(
    'click',
    () => {
      count('land_play');
      history.replaceState(null, '', '/duck.html');
      void finalScreen();
    },
    { once: true },
  );
  app.querySelector('[data-egg]')!.addEventListener(
    'click',
    () => {
      history.replaceState(null, '', '/duck.html');
      void goHome();
    },
    { once: true },
  );
}

/** 今夜のメインレース（src/server/kamocup.ts の MainView）。 */
interface MainView extends FinalView {
  kind: NightKind;
  heatName: string | null;
  entries: CupEntry[];
  race: { id: number; heat: number; field: Entrant[]; seed: number; course: string; weather: Weather; order: number[]; me: number } | null;
  course: string | null;
  weatherOf: Weather | null;
  heats: number;
  /** 予想を受け付けている（20時30分から。D147）。 */
  open?: boolean;
  openAt?: string;
}

/** 人のカモの夜のメインレースの予想（KAMO CUP の本戦・人が足りない夜の G1。D125）。 */
function finalMain(v: MainView): void {
  const course = COURSES.find((x) => x.id === (v.race?.course ?? v.course)) ?? COURSES[0]!;
  const weather = v.race?.weather ?? v.weatherOf ?? 'hare';
  const title = v.kind === 'cup' ? `KAMO CUP ${tr('本戦')}` : tr('G1 メインレース');
  // 出走表（走らせたあとは、残った組から）。倍率と人数は枠番の順
  const rows: CupEntry[] = v.race
    ? v.race.field.map((e, i) => ({ lane: e.lane, name: e.name, look: e.look, owner: e.owner ?? '', me: i === v.race!.me, places: [] }))
    : v.entries;
  const total = v.counts.reduce((a, b) => a + b, 0);
  mount(`
    ${finalTabs('main')}
    <div role="heading" aria-level="1" class="res-head dot">${jpDay(v.date)}${tr('のメインレース')}</div>
    <section class="frame small center"><b>${esc(title)}</b><br>${
      v.closed
        ? `${tr('予想は締め切りました（')}${total}${tr('人が予想）。全員で同じレースを見ます')}`
        : `${v.kind === 'cup' ? (v.heats === 1 ? tr('人のカモだけの G1。今夜は本戦だけです。') : tr('人のカモだけの G1。今夜は{h}組で、いちばん上の組（本戦）を予想します。', { h: v.heats })) : tr('今夜の G1。前の日までの G1 のカモも走ります。')}<br>${tr('1羽を選んで予想します（1人1つ、100pt 分。外れても減りません）。締切')} <b>${jstTime(v.closeAt)}</b>`
    }</section>
    <section class="frame"><h2>${esc(tr(course.name))} ${weatherTag(weather)}</h2>${courseBar(course)}
      <div class="opts-list bet-list">${rows
        .map(
          (e) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="${v.mine === e.lane}" ${v.closed ? 'disabled' : ''}>
        <span class="br-duck">${laneChip(e.lane)}${duck(e.look, e.lane, 2)}</span>
        <span><b>${esc(e.name)}</b>${e.me ? tr('<span class="tag yellow">あなた</span>') : ''}<span class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : starByName(e.name) ? tr('名物のカモ') : tr('CPU のカモ')}${placeCells(e.places)}${tr('・予想')} ${v.counts[e.lane - 1] ?? 0}${tr('人')}</span>${e.note ? `<span class="form-note">${esc(trx(e.note))}</span>` : ''}</span>
        <span class="mark dot"></span><span class="odds dot">${total ? `${(v.odds[e.lane - 1] ?? 1).toFixed(1)}${tr('倍')}` : '—'}</span></button>`,
        )
        .join('')}</div>
      <div class="small muted">${total ? '' : tr('まだだれも予想していません。最初の予想で倍率が出ます。')}${tr('倍率は予想した人の数から（当てた人が少ないほど高い）。')}${tr('能力と作戦は、発走まで秘密です。')}${tr('短評は前走の着順と、いちばん速かった区間。')}</div></section>
    ${
      v.closed && v.race
        ? tr('<div class="go-dock"><button class="go dot" data-see>結果のレースを見る</button></div>')
        : v.closed
          ? `<div class="go-dock"><button class="go dot" data-back>${tr('発走のしたくをしています。少しあとで開いてください')}</button></div>`
          : `<div class="go-dock"><button class="go dot" data-back>${v.mine ? `${v.mine}${tr('番を予想中。卵にもどる')}` : tr('1羽選ぶと予想できます')}</button></div>`
    }
    <div data-tickets="main"></div>
    ${watchNewButton('main')}`);
  bindFinalTabs('main');
  bindWatchNew();
  void fillTickets(
    'main',
    rows.map((e) => ({ lane: e.lane, name: e.name })),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (v.closed) return;
      app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => (x.disabled = true));
      try {
        const res = await fetch('/api/kamo/final/bet', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ date: v.date, lane: Number(b.dataset.b) }),
        });
        const next: unknown = await res.json();
        if (res.ok && isFinalView(next)) {
          count('final_pick');
          finalMain(next as MainView);
          return;
        }
      } catch {
        /* 下で戻す */
      }
      app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => (x.disabled = false));
    }),
  );
  app.querySelector('[data-back]')?.addEventListener('click', () => void goHome());
  app.querySelector('[data-see]')?.addEventListener(
    'click',
    () => {
      const r = v.race!;
      // 予想の画面から見るときは、見物人として（自分のカモの記録は、今週の画面から見る）
      const field = r.field.map((e) => ({ ...e, isPlayer: false }));
      raceScreen(field, simulateRace(field, r.seed, course, r.weather, true), {
        title,
        course,
        weather: r.weather,
        training: null,
        food: null,
        marks: [],
        bet: v.mine,
        hitOf: { date: v.date, race: 'main' },
        odds: field.map((e) => v.odds[e.lane - 1] ?? 1),
        crowd: field.map((e) => v.counts[e.lane - 1] ?? 0),
        crowdName: tr('予想した'),
      });
    },
    { once: true },
  );
}

// ---------------------------------------------------------------- ファイナルレースの予想（D131）

/** 今夜の予想レースの切りかえ（21時のメインレースと、21時15分のファイナルレース）。 */
function finalTabs(active: 'main' | 'last'): string {
  return `<div class="tabs final-tabs"><button class="tab dot" data-tab="main" aria-pressed="${active === 'main'}">${tr('21:00 メイン')}</button><button class="tab dot" data-tab="last" aria-pressed="${active === 'last'}">${tr('21:15 ファイナル')}</button></div>`;
}

/** 切りかえのボタンをつなぐ（今の画面のほうは押しても何もしない）。 */
function bindFinalTabs(active: 'main' | 'last'): void {
  app.querySelector(`[data-tab="${active === 'main' ? 'last' : 'main'}"]`)?.addEventListener(
    'click',
    () => {
      sfx('tap');
      void (active === 'main' ? lastBetScreen() : finalScreen());
    },
    { once: true },
  );
}

/** 今夜のファイナルレースの予想（src/server/kamolast.ts の LastRaceView）。 */
interface LastRaceView {
  date: string;
  open: boolean;
  openAt: string;
  closeAt: string;
  closed: boolean;
  entrants: number;
  heats: number;
  heatName: string;
  entries: CupEntry[];
  counts: number[];
  odds: number[];
  mine: number | null;
  race: { id: number; heat: number; field: Entrant[]; seed: number; course: string; weather: Weather; order: number[]; me: number } | null;
  winnerLane: number | null;
  course: string;
  weather: Weather;
}

/** 予想が通らなかったわけを、予想の欄の下に出す。 */
function showBetError(msg: string): void {
  let el = app.querySelector<HTMLElement>('[data-bet-err]');
  if (!el) {
    el = document.createElement('div');
    el.className = 'small err center';
    el.dataset.betErr = '';
    app.querySelector('.bet-list')?.after(el);
  }
  el.textContent = msg;
}

/** 今夜のファイナルレースの予想の画面を読む。 */
async function lastBetScreen(): Promise<void> {
  mount(`${finalTabs('last')}${tr('<div class="boot">今夜の予想レースをひらいています…</div>')}`);
  // 読みこみが止まっても、メインレースへ戻れるように（D136）
  bindFinalTabs('last');
  let v: LastRaceView | null = null;
  try {
    const res = await fetch('/api/kamo/last/race', { credentials: 'same-origin' });
    if (res.ok) v = (await res.json()) as LastRaceView;
  } catch {
    v = null;
  }
  if (!app.querySelector('.final-tabs [data-tab="last"][aria-pressed="true"]')) return;
  if (!v) {
    mount(
      `${finalTabs('last')}<section class="frame small center">${tr('通信できませんでした')}</section><div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`,
    );
    bindFinalTabs('last');
    app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
    return;
  }
  lastBet(v);
}

/** ファイナルレースの予想（出走表が決まる20時30分から、発走の21時15分まで。1人1つ）。 */
function lastBet(v: LastRaceView): void {
  const course = COURSES.find((x) => x.id === (v.race?.course ?? v.course)) ?? COURSES[0]!;
  const weather = v.race?.weather ?? v.weather;
  const title = trx(v.heatName);
  const rows: CupEntry[] = v.race
    ? v.race.field.map((e, i) => ({ lane: e.lane, name: e.name, look: e.look, owner: e.owner ?? '', me: i === v.race!.me, places: [] }))
    : v.entries;
  const total = v.counts.reduce((a, b) => a + b, 0);
  const lead = !v.open
    ? `${tr('未勝利のカモたちの、夜のしめのレース。出走表は{t}に決まり、そこから発走の{s}まで予想できます。', { t: jstTime(v.openAt), s: jstTime(v.closeAt) })}${v.entrants > 0 ? `<br>${tr('今のところ{n}羽が申し込んでいます', { n: v.entrants })}` : ''}`
    : v.closed
      ? `${tr('予想は締め切りました（')}${total}${tr('人が予想）。全員で同じレースを見ます')}`
      : `${v.entrants > 0 ? tr('未勝利のカモたちの、夜のしめのレース。勝てば L をとばして重賞へ。') : tr('今夜は申し込みがなかったので、前の日までの未勝利のカモたちが走ります。')}${v.heats > 1 ? tr('今夜は{h}組で、1組を予想します。', { h: v.heats }) : ''}<br>${tr('1羽を選んで予想します（1人1つ、100pt 分。外れても減りません）。締切')} <b>${jstTime(v.closeAt)}</b>`;
  mount(`
    ${finalTabs('last')}
    <div role="heading" aria-level="1" class="res-head dot">${jpDay(v.date)} ${esc(title)}</div>
    <section class="frame small center"><b>${esc(title)}</b><br>${lead}</section>
    ${
      v.open
        ? `<section class="frame"><h2>${esc(tr(course.name))} ${weatherTag(weather)}</h2>${courseBar(course)}
      <div class="opts-list bet-list">${rows
        .map(
          (e) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="${v.mine === e.lane}" ${v.closed ? 'disabled' : ''}>
        <span class="br-duck">${laneChip(e.lane)}${duck(e.look, e.lane, 2)}</span>
        <span><b>${esc(e.name)}</b>${e.me ? tr('<span class="tag yellow">あなた</span>') : ''}<span class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : starByName(e.name) ? tr('名物のカモ') : tr('CPU のカモ')}${placeCells(e.places)}${tr('・予想')} ${v.counts[e.lane - 1] ?? 0}${tr('人')}</span>${e.note ? `<span class="form-note">${esc(trx(e.note))}</span>` : ''}</span>
        <span class="mark dot"></span><span class="odds dot">${total ? `${(v.odds[e.lane - 1] ?? 1).toFixed(1)}${tr('倍')}` : '—'}</span></button>`,
        )
        .join('')}</div>
      <div class="small muted">${total ? '' : tr('まだだれも予想していません。最初の予想で倍率が出ます。')}${tr('倍率は予想した人の数から（当てた人が少ないほど高い）。')}${tr('能力と作戦は、発走まで秘密です。')}${tr('短評は前走の着順と、いちばん速かった区間。')}</div></section>`
        : `<section class="frame small center"><h2>${esc(tr(course.name))} ${weatherTag(weather)}</h2>${courseBar(course)}</section>`
    }
    ${
      v.closed && v.race
        ? tr('<div class="go-dock"><button class="go dot" data-see>結果のレースを見る</button></div>')
        : v.closed
          ? `<div class="go-dock"><button class="go dot" data-back>${tr('発走のしたくをしています。少しあとで開いてください')}</button></div>`
          : `<div class="go-dock"><button class="go dot" data-back>${!v.open ? tr('卵にもどる') : v.mine ? `${v.mine}${tr('番を予想中。卵にもどる')}` : tr('1羽選ぶと予想できます')}</button></div>`
    }
    <div data-tickets="last"></div>
    ${watchNewButton('last')}`);
  void fillTickets(
    'last',
    rows.map((e) => ({ lane: e.lane, name: e.name })),
  );
  bindFinalTabs('last');
  bindWatchNew();
  app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (v.closed) return;
      app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => (x.disabled = true));
      try {
        const res = await fetch('/api/kamo/last/bet', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ date: v.date, lane: Number(b.dataset.b) }),
        });
        if (res.ok) {
          count('final_pick');
          lastBet((await res.json()) as LastRaceView);
          return;
        }
        // 締切を過ぎた・出走表が決まる前など、サーバーの理由を見せる（D136）
        const r = (await res.json().catch(() => null)) as { error?: unknown } | null;
        showBetError(typeof r?.error === 'string' ? trx(r.error) : tr('うまくいきませんでした'));
      } catch {
        showBetError(tr('通信できませんでした'));
      }
      app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => (x.disabled = false));
    }),
  );
  app.querySelector('[data-back]')?.addEventListener('click', () => void goHome());
  app.querySelector('[data-see]')?.addEventListener(
    'click',
    () => {
      const r = v.race!;
      // 予想の画面から見るときは、見物人として（自分のカモの記録は、今週の画面から見る）
      const field = r.field.map((e) => ({ ...e, isPlayer: false }));
      raceScreen(field, simulateRace(field, r.seed, course, r.weather, true), {
        title,
        course,
        weather: r.weather,
        training: null,
        food: null,
        marks: [],
        bet: v.mine,
        hitOf: { date: v.date, race: 'last' },
        odds: field.map((e) => v.odds[e.lane - 1] ?? 1),
        crowd: field.map((e) => v.counts[e.lane - 1] ?? 0),
        crowdName: tr('予想した'),
      });
    },
    { once: true },
  );
}

/** 本物の予想（サーバー）。 */
function finalLive(v: FinalView): void {
  const { field, option } = dailyFinal(v.date);
  const marks = newspaperMarks(field, option.seed + MARKS_SEED_SHIFT, option.course);
  const forms = field.map((e) => pastRuns(e, v.date));
  const total = v.counts.reduce((a, b) => a + b, 0);
  const close = new Date(Date.parse(v.closeAt) + JST_OFFSET_MS);
  const closeLabel = `${close.getUTCHours()}:${String(close.getUTCMinutes()).padStart(2, '0')}`;
  mount(`
    ${finalTabs('main')}
    <div role="heading" aria-level="1" class="res-head dot">${jpDay(v.date)}${tr('の予想レース')}</div>
    <section class="frame small center">${
      v.closed
        ? `${tr('予想は締め切りました（')}${total}${tr('人が予想）。全員で同じレースを見ます')}`
        : `${tr('みんなのカモが走る予想レース。1羽を選んで予想します（1人1つ、100pt 分。締切までは変えられ、外れても減りません）。')}<br>${tr('締切')} <b>${closeLabel}</b>${tr('。結果は締切のあと、全員で同じレースを見ます')}`
    }</section>
    <section class="frame"><h2>${esc(tr(option.course.name))} ${weatherTag(option.weather)}</h2>${courseBar(option.course)}${formGuide(field)}
      <div class="opts-list bet-list">${field
        .map(
          (e, i) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="${v.mine === e.lane}" ${v.closed ? 'disabled' : ''}>
        <span class="br-duck">${laneChip(e.lane)}${duck(e.look, e.lane, 2)}</span>
        <span><b>${esc(e.name)}</b><span class="owner">${esc(e.owner ?? '')}${tr('さんのカモ・')}${tr(TACTIC_LABEL[e.tactic ?? 'jizai'])}${tr('・予想')} ${v.counts[i] ?? 0}${tr('人')}</span></span>
        <span class="mark dot">${markIcon(marks[i])}</span><span class="odds dot">${(v.odds[i] ?? 1).toFixed(1)}${tr('倍')}</span>${formHtml(forms[i]!, e)}</button>`,
        )
        .join('')}</div>
      <div class="small muted">${markLegend()}${tr('倍率は予想した人の数から（当てた人が少ないほど高い）。')}</div></section>
    ${
      v.closed && v.seed !== null
        ? tr('<div class="go-dock"><button class="go dot" data-see>結果のレースを見る</button></div>')
        : `<div class="go-dock"><button class="go dot" data-back>${v.mine ? `${v.mine}${tr('番を予想中。卵にもどる')}` : tr('1羽選ぶと予想できます')}</button></div>`
    }
    <div data-tickets="main"></div>
    ${watchNewButton('main')}`);
  void fillTickets(
    'main',
    field.map((e) => ({ lane: e.lane, name: e.name })),
  );
  bindFinalTabs('main');
  bindWatchNew();
  app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
    b.addEventListener('click', async () => {
      if (v.closed) return;
      app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => (x.disabled = true));
      try {
        const res = await fetch('/api/kamo/final/bet', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ date: v.date, lane: Number(b.dataset.b) }),
        });
        const next: unknown = await res.json();
        if (res.ok && isFinalView(next)) {
          count('final_pick');
          finalLive(next);
          return;
        }
      } catch {
        /* 下で戻す */
      }
      app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((x) => (x.disabled = false));
    }),
  );
  app.querySelector('[data-back]')?.addEventListener('click', () => void goHome());
  app.querySelector('[data-see]')?.addEventListener(
    'click',
    () => {
      raceScreen(field, simulateRace(field, v.seed!, option.course, option.weather, true), {
        title: `${jpDay(v.date)}${tr('の予想レース')}`,
        course: option.course,
        weather: option.weather,
        training: null,
        food: null,
        marks,
        bet: v.mine,
        hitOf: { date: v.date, race: 'main' },
        odds: v.odds,
        crowd: v.counts,
        crowdName: tr('予想した'),
      });
    },
    { once: true },
  );
}

/** 端末だけの練習（サーバーにつながらないとき。仮の見物人300人）。 */
function finalPractice(): void {
  const { field, option } = dailyFinal(date);
  const marks = newspaperMarks(field, option.seed + MARKS_SEED_SHIFT, option.course);
  const forms = field.map((e) => pastRuns(e, date));
  const bets = crowdBets(marks, option.seed + CROWD_SEED_SHIFT);
  const odds = parimutuelOdds(bets.stakes);
  let bet: number | null = null;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${jpDay(date)}${tr('の予想レース')}</div>
    <section class="frame small center">${tr('その日の、みんなのカモが走る予想レース。1羽を選んで予想します（100pt 分。外れても減りません）。')}<br>${tr('当てた人が少ないほど高配当')}</section>
    <section class="frame"><h2>${esc(tr(option.course.name))} ${weatherTag(option.weather)}</h2>${courseBar(option.course)}${formGuide(field)}
      <div class="opts-list bet-list">${field
        .map(
          (e, i) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="false">
        <span class="br-duck">${laneChip(e.lane)}${duck(e.look, e.lane, 2)}</span>
        <span><b>${esc(e.name)}</b><span class="owner">${esc(e.owner ?? '')}${tr('さんのカモ・')}${tr(TACTIC_LABEL[e.tactic ?? 'jizai'])}</span></span>
        <span class="mark dot">${markIcon(marks[i])}</span><span class="odds dot">${odds[i]!.toFixed(1)}${tr('倍')}</span>${formHtml(forms[i]!, e)}</button>`,
        )
        .join('')}</div>
      <div class="small muted">${tr('サーバーにつながらないので、練習です（倍率は仮の見物人300人から）。')}</div></section>
    <div class="go-dock"><button class="go dot" data-start disabled>${tr('1羽選ぶとスタート')}</button></div>`);
  const go = app.querySelector<HTMLButtonElement>('[data-start]')!;
  app.querySelectorAll<HTMLButtonElement>('[data-b]').forEach((b) =>
    b.addEventListener('click', () => {
      bet = Number(b.dataset.b);
      app.querySelectorAll('[data-b]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      go.disabled = false;
      go.textContent = `${bet}${tr('番に賭けてスタート')}`;
    }),
  );
  go.addEventListener('click', () => {
    if (bet === null || go.dataset.done) return;
    go.dataset.done = '1';
    raceScreen(field, simulateRace(field, option.seed, option.course, option.weather, true), {
      title: `${jpDay(date)}${tr('の予想レース')}`,
      course: option.course,
      weather: option.weather,
      training: null,
      food: null,
      marks,
      bet,
      odds,
      crowd: bets.counts,
    });
  });
}

/**
 * 「引退させる」の確かめ（D204。持ち主の「本当に引退しますか？で聞いてから」）。はいなら、走った分で引退にして、読み当てと引退カードへ。
 */
function confirmRetire(c: Career): void {
  const sheet = openSheet(
    tr('引退させる'),
    `<div class="retire-ask"><p>${tr('{name}を、本当に引退させますか？', { name: esc(c.name) })}</p><p class="small muted">${tr('引退すると、このカモはもう走れません。いまの戦績で引退カードになります。')}</p>
    <div class="btns"><button class="btn dot" data-no>${tr('まだ走る')}</button><button class="btn red dot" data-yes>${tr('引退させる')}</button></div></div>`,
  );
  sheet.querySelector('[data-no]')!.addEventListener('click', () => sheet.close());
  sheet.querySelector('[data-yes]')!.addEventListener(
    'click',
    () => {
      sheet.close();
      career = closeSeason(c);
      retiredByPlayer = true;
      quizScreen(null, c.races[c.races.length - 1]?.place ?? LAST_PLACE_UNKNOWN);
    },
    { once: true },
  );
}

/** プレイヤーが「引退させる」で引退させたか（引退の記録に retire をつけて送る。D204）。 */
let retiredByPlayer = false;

/** 送れなかった引退の記録を送り直す（届いたものと、もう受け付けない古いものは列から外す。起動のときと、つながりが戻ったとき。R9）。 */
async function resendPending(): Promise<void> {
  const list = pendingRuns();
  if (!list.length) return;
  const left: unknown[] = [];
  for (const x of list) {
    try {
      const res = await fetch('/api/kamo/run', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(x),
      });
      if (res.status >= SERVER_ERROR_STATUS) left.push(x);
    } catch {
      left.push(x);
    }
  }
  setPendingRuns(left);
  if (left.length === 0) await syncAlbum();
}

/** 画面の下の知らせの帯（オフライン・新しい版。R9）。同じ種類は1本だけ。button を渡すと右に置く。 */
function noticeBar(kind: 'offline' | 'update', text: string, button?: { label: string; onClick: () => void }): void {
  if (document.querySelector(`.net-bar.${kind}`)) return;
  const el = document.createElement('div');
  el.className = `net-bar ${kind}`;
  el.setAttribute('role', 'status');
  el.innerHTML = `<span>${text}</span>${button ? `<button class="btn mini">${button.label}</button>` : ''}`;
  if (button) el.querySelector('button')!.addEventListener('click', button.onClick, { once: true });
  document.body.appendChild(el);
}

/** つながりの見張り（R9）: 切れたら帯で知らせ、戻ったら帯を消して、送れなかった記録を送り直す。 */
function watchNetwork(): void {
  const off = () => noticeBar('offline', tr('オフラインです。つながると、送れなかった記録を送ります'));
  window.addEventListener('offline', off);
  window.addEventListener('online', () => {
    document.querySelector('.net-bar.offline')?.remove();
    if (online) void resendPending();
  });
  if (!navigator.onLine) off();
}

/** サーバーに鍵と今日の日付を聞いてから始める（2秒で返事がなければ、端末だけで遊ぶ）。 */
async function boot(): Promise<void> {
  // PWA（D148）: Service Worker とホーム画面に置く合図。サーバーを待たずに始める
  initPwa(lang, () =>
    noticeBar('update', tr('新しい版になりました。開き直すと、新しい画面になります'), { label: tr('開き直す'), onClick: () => location.reload() }),
  );
  watchNetwork();
  // 配信モード（?stream=1 で入り、?stream=0 で出る）
  const sp = new URLSearchParams(location.search).get('stream');
  if (sp === '1' || sp === '0') setStreamMode(sp === '1');
  else document.body.classList.toggle('stream', streamMode());
  try {
    const signal = AbortSignal.timeout(ME_TIMEOUT_MS);
    const res = await fetch('/api/kamo/me', { signal, credentials: 'same-origin' });
    if (res.ok) {
      count('open');
      const me = (await res.json()) as { key?: unknown; today?: unknown };
      if (typeof (me as { operator?: unknown }).operator === 'string') operator = (me as { operator: string }).operator;
      adMode = parseAdMode((me as { ad?: unknown }).ad);
      // 決まりの版（D117）: サーバーのほうが新しければ、この画面は古い。開き直してもらう（古い決まりで走ると、サーバーではねられる）
      const rules = (me as { rules?: unknown }).rules;
      if (typeof rules === 'number' && rules > RULES_LATEST) {
        oldVersionScreen();
        return;
      }
      if (typeof (me as { contact?: unknown }).contact === 'string') contact = (me as { contact: string }).contact;
      beta = parseBeta((me as { beta?: unknown }).beta);
      const sns = (me as { sns?: unknown }).sns;
      if (typeof sns === 'string' && sns.startsWith('https://')) snsUrl = sns;
      login = parseLogin((me as { login?: unknown }).login);
      if (typeof me.key === 'string' && /^[0-9a-f]{16}$/.test(me.key)) {
        KEY = me.key;
        online = true;
      }
      if (online) await syncAlbum();
      if (!dateParam && typeof me.today === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(me.today)) date = me.today;
    }
  } catch {
    /* サーバーなし・オフライン。端末だけで遊ぶ */
  }
  const k = /^\/k\/(\d+)$/.exec(location.pathname);
  if (online) await resendPending();
  // シェアのリンクから来た（D152）。SNS の機械はこの画面を動かさないので、来た人だけを数える
  const dl0 = /^\/c\/([0-9A-Za-z]{6})$/.exec(location.pathname);
  const hc = /^\/h\/([0-9A-Za-z]{8})$/.exec(location.pathname);
  if (online && (k || dl0 || hc)) await landInvite(k ? `k:${k[1]}` : hc ? `h:${hc[1]!.toUpperCase()}` : `c:${dl0![1]!.toUpperCase()}`);
  if (k) return landingScreen(Number(k[1]));
  if (hc && online) return hitLanding(hc[1]!.toUpperCase());
  // ログインから戻ってきたところ（D120）: 図鑑（記録を守るの欄）で結果を知らせる
  const account = new URLSearchParams(location.search).get('account');
  if (account) {
    const via = PROVIDER_NAME[new URLSearchParams(location.search).get('via') ?? ''] ?? '';
    history.replaceState(null, '', '/duck.html');
    albumScreen(
      account === 'linked'
        ? tr('{0} とつなぎました。ほかの端末でも、同じボタンでこの記録をよびだせます').replace('{0}', via)
        : account === 'switched'
          ? tr('{0} とつないだ記録をよびだしました').replace('{0}', via)
          : tr('ログインできませんでした。もう一度おためしください'),
      account !== 'linked' && account !== 'switched',
    );
    return;
  }
  // 一緒に見る部屋のリンク（D143）
  const watchCode = new URLSearchParams(location.search).get('watch');
  if (online && watchCode && /^[0-9A-Za-z]{6}$/.test(watchCode)) {
    history.replaceState(null, '', '/duck.html');
    watchScreen(watchCode.toUpperCase());
    return;
  }
  const roomCode = new URLSearchParams(location.search).get('room');
  if (online && roomCode && /^[0-9A-Za-z]{6}$/.test(roomCode)) {
    history.replaceState(null, '', '/duck.html');
    season = await fetchSeason();
    if (season?.name && season.turns.length) career = seasonCareer(season);
    if (season?.name || career) return liveScreen({ kind: 'join', code: roomCode.toUpperCase() });
    // カモがまだいなければ、今週の卵を割って名前をつけてから
    pendingRoom = roomCode.toUpperCase();
    eggNo = 0;
    eggScreen();
    return;
  }
  const dl = /^\/c\/([0-9A-Za-z]{6})$/.exec(location.pathname);
  if (dl) {
    if (online) {
      season = await fetchSeason();
      if (season?.name && season.turns.length) career = seasonCareer(season);
    }
    return duelScreen(dl[1]!.toUpperCase());
  }
  const inv = new URLSearchParams(location.search).get('league');
  if (online && inv && /^[0-9A-Za-z]{6}$/.test(inv)) {
    leagueJoinScreen(inv);
    return;
  }
  if (resume()) return;
  return goHome();
}

/**
 * 記録を守る知らせ（D121）: ログインは任意のまま、記録をなくしたくなる場面で1回ずつだけ出す。
 * first = 初めて引退カードが記録されたとき。big = G1 に出たか、育てたカモが10羽になったとき。
 * まだつないでいなくて、ボタンを出せる提供元があるときだけ。出したら、その場面ではもう出さない（端末に覚える）。
 */
function guardNudge(big: boolean): string {
  if (!online || !login.providers.length || login.linked.length) return '';
  const done = (k: string): boolean => {
    try {
      return localStorage.getItem(`kamo_guard_${k}`) === '1';
    } catch {
      return true;
    }
  };
  const which = !done('first') ? 'first' : big && !done('big') ? 'big' : null;
  if (!which) return '';
  try {
    localStorage.setItem(`kamo_guard_${which}`, '1');
    // 初めての知らせを大きな場面で出したなら、大きな場面の分もすんだことにする（2回つづけて出さない）
    if (which === 'first' && big) localStorage.setItem('kamo_guard_big', '1');
  } catch {
    return '';
  }
  return `<section class="frame small guard-nudge" data-guard><h2>${tr('この記録を守る')}</h2>
    <div>${tr('{0} とつなぐと、端末を替えても、ブラウザのデータが消えても、同じ記録で続けられます（名前・メールは受け取りません）。').replace('{0}', login.providers.map((p) => PROVIDER_NAME[p] ?? p).join(tr(' か ')))}</div>
    <div class="btns">${login.providers.map((p) => `<a class="btn dot" href="/auth/${p}/start">${tr('{0} とつなぐ').replace('{0}', PROVIDER_NAME[p] ?? p)}</a>`).join('')}<button class="btn dot" data-guard-later>${tr('あとで')}</button></div>
    <div class="muted">${tr('このカードは、図鑑からいつでもひらけます。あとでつなぐときも図鑑から')}</div></section>`;
}

/** /api/kamo/me の login（使える提供元・つないでいる提供元）を読む。おかしな値は空に。 */
function parseLogin(x: unknown): { providers: string[]; linked: string[] } {
  const ok = (v: unknown): string[] => (Array.isArray(v) ? v.filter((p): p is string => typeof p === 'string' && p in PROVIDER_NAME) : []);
  if (!x || typeof x !== 'object') return { providers: [], linked: [] };
  const o = x as { providers?: unknown; linked?: unknown };
  return { providers: ok(o.providers), linked: ok(o.linked) };
}

/** 画面が古いとき（サーバーの決まりのほうが新しい）。開き直してもらう。 */
function oldVersionScreen(): void {
  mount(`<div role="heading" aria-level="1" class="res-head dot">${tr('新しい版があります')}</div>
    <section class="frame small center">${tr('ゲームの決まりが新しくなりました。開き直すと、続きから遊べます')}</section>
    <div class="go-dock"><button class="go dot" data-reload>${tr('開き直す')}</button></div>`);
  app.querySelector('[data-reload]')!.addEventListener('click', () => location.reload());
}

/** 途中のおかわりの卵がいれば、同じ手順で再現して続きから（同じ日・同じ鍵のときだけ。今週の卵はサーバーから続きを作る）。 */
function resume(): boolean {
  const p = loadProgress();
  if (p?.key !== KEY || p.date !== date || p.eggNo === 0) return false;
  try {
    usedItems = (p.items ?? []).filter(isItem);
    let c: Career = applyStartItems({ ...newCareer(p.date, KEY, p.eggNo), name: p.name }, usedItems, KEY);
    rivalLog = p.rivals ?? {};
    practiceCups = p.cups ?? {};
    for (const t of p.turns)
      c = playTurn(c, KEY, t, false, t.match ? (rivalLog[String(t.match)] ?? []) : [], t.cup ? practiceCups[String(t.cup)] : undefined).career;
    eggNo = p.eggNo;
    career = c;
    turnLog = [...p.turns];
    quizLog = null;
    if (c.stage === 'retired') quizScreen(null, c.races[c.races.length - 1]?.place ?? LAST_PLACE_UNKNOWN);
    // G1 のおかわりのカモは、今夜のおかわりの組に申し込んでいれば、待つ画面（21時を過ぎていれば結果）へ
    else if (c.stage === 'kessho' && online) void fetchExtra().then((m) => (m?.entered && m.eggNo === c.eggNo ? extraWaitScreen() : paddock()));
    else paddock();
    return true;
  } catch {
    return false;
  }
}

/** 仲間内リーグの画面: 自分のリーグと、今週のシーズンの仲間の中の順位。リーグを作る・招待する。 */
async function leagueScreen(): Promise<void> {
  mount(`<div class="boot">${tr('仲間のリーグをひらいています…')}</div>`);
  interface Row {
    nick: string;
    title?: string;
    duck: string | null;
    head: string | null;
    topPercent: number | null;
    me: boolean;
  }
  interface League {
    code: string;
    name: string;
    members: number;
    rows: Row[];
  }
  let leagues: League[] = [];
  try {
    const res = await fetch('/api/kamo/league', { credentials: 'same-origin' });
    if (res.ok) leagues = (await res.json()) as League[];
  } catch {
    leagues = [];
  }
  const invite = (code: string) => `${location.origin}/duck.html?league=${code}`;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('仲間')}</div>
    <section class="frame small center">${tr('仲間と今日の順位を比べます。仲間のカモは、あなたのレースに入りやすくなります')}</section>
    ${leagues
      .map(
        (lg) => `<section class="frame league"><h2>${esc(lg.name)} <span class="small muted">${lg.members}${tr('人')}</span></h2>
      <table class="final">${lg.rows
        .map((r, i) => ({ r, i }))
        .filter(({ r, i }) => i < LEAGUE_SHOW_TOP || r.me)
        .map(
          ({ r, i }) =>
            `<tr class="${r.me ? 'me' : ''}"><td class="dot">${r.duck ? i + 1 : '-'}</td><td>${titleTag(r.title)}${esc(r.nick)}${r.me ? `<span class="tag yellow">${tr('あなた')}</span>` : ''}<div class="owner">${r.duck ? `${esc(r.duck)}・${esc(trx(r.head ?? ''))}` : tr('今日はまだ')}</div></td><td class="r dot">${r.topPercent !== null ? `${tr('上位')}${r.topPercent}%` : ''}</td></tr>`,
        )
        .join('')}</table>
      ${lg.rows.length > LEAGUE_SHOW_TOP ? `<div class="small muted">${tr('上位50人と、あなたを出しています')}</div>` : ''}
      <div class="name-row"><input class="f" data-nick="${lg.code}" maxlength="12" value="${esc(lg.rows.find((r) => r.me)?.nick ?? '')}" aria-label="${tr('このリーグでの呼び名')}"><button class="btn mini" data-nicksave="${lg.code}">${tr('呼び名を変える')}</button></div>
      <div class="small" data-nmsg="${lg.code}">${tr('このリーグの順位表だけに出ます（英字・数字も使えます）')}</div>
      <div class="btns"><button class="btn dot" data-invite="${lg.code}">${tr('仲間を招待')}</button></div></section>`,
      )
      .join('')}
    <section class="frame"><h2>${tr('リーグを作る')}</h2>
      <div class="name-row"><input class="f dot" data-lname maxlength="8" placeholder="${tr('リーグの名前（かな・漢字・英字）')}" aria-label="${tr('リーグの名前')}"><button class="btn mini" data-lcreate>${tr('作る')}</button></div>
      <div class="small" data-lmsg></div></section>
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
  app.querySelectorAll<HTMLButtonElement>('[data-invite]').forEach((b) =>
    b.addEventListener('click', async () => {
      const url = invite(b.dataset.invite!);
      const text = tr('KAMO CUP の仲間のリーグに入って、今日の卵で勝負しよう');
      await shareOut(text, url);
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-nicksave]').forEach((b) =>
    b.addEventListener('click', async () => {
      const code = b.dataset.nicksave!;
      const msg = app.querySelector(`[data-nmsg="${code}"]`)!;
      const nick = app.querySelector<HTMLInputElement>(`[data-nick="${code}"]`)!.value;
      try {
        const res = await fetch(`/api/kamo/league/${encodeURIComponent(code)}/nick`, {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ nick }),
        });
        const r = (await res.json()) as { nick?: unknown; error?: unknown };
        if (res.ok && typeof r.nick === 'string') return void leagueScreen();
        msg.textContent = typeof r.error === 'string' ? trx(r.error) : tr('変えられませんでした');
      } catch {
        msg.textContent = tr('通信できませんでした');
      }
    }),
  );
  app.querySelector('[data-lcreate]')!.addEventListener('click', async () => {
    const name = app.querySelector<HTMLInputElement>('[data-lname]')!.value || 'なかま';
    try {
      const res = await fetch('/api/kamo/league', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name }),
      });
      const r = (await res.json()) as { code?: unknown; error?: unknown };
      if (res.ok && typeof r.code === 'string') return void leagueScreen();
      app.querySelector('[data-lmsg]')!.textContent = typeof r.error === 'string' ? trx(r.error) : tr('作れませんでした');
    } catch {
      app.querySelector('[data-lmsg]')!.textContent = tr('通信できませんでした');
    }
  });
}

/**
 * お店（D103）: pt 専用のカードの飾り（買う・つける・はずす）と、おかわりの卵の道具の説明、最近の出し入れ。
 * pt は売り買いできず、ほかの人にも渡せない。
 */
async function shopScreen(fresh = true): Promise<void> {
  if (fresh) {
    mount(`<div class="boot">${tr('お店をひらいています…')}</div>`);
    await refreshWallet();
  }
  const back = () => void goHome();
  if (!wallet) {
    mount(
      `<div role="heading" aria-level="1" class="res-head dot">${tr('お店')}</div><section class="frame small center">${tr('通信できませんでした')}</section><div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`,
    );
    app.querySelector('[data-back]')!.addEventListener('click', back);
    return;
  }
  const w = wallet;
  const swatch = (colors: readonly string[]) => colors.map((c) => `<i class="sw" style="background:var(--${c})"></i>`).join('');
  const colorsOf = (id: string): string[] =>
    FRAME_COLORS[id] ? [FRAME_COLORS[id].outer, FRAME_COLORS[id].inner] : STAGE_STYLES[id] ? [STAGE_STYLES[id].sky, ...STAGE_STYLES[id].dots.slice(0, 2)] : [];
  const kindLabel = (r: Wallet['recent'][number]) =>
    r.kind === 'run'
      ? `${tr('引退の賞金・珍しさ pt')}（${esc(r.note ?? '')}）`
      : r.kind === 'final'
        ? `${tr('今夜の予想レースの的中')}（${r.ref}）`
        : r.kind === 'last'
          ? `${tr('ファイナルレースの予想の的中')}（${r.ref}）`
          : r.kind === 'buy'
            ? `${esc(tr(r.note ?? ''))}${tr('を買った')}`
            : r.kind === 'item'
              ? `${esc(tr(ITEMS.find((x) => x.id === r.note)?.name ?? ''))}${tr('を使った')}`
              : r.kind === 'food'
                ? `${tr((FOOD_LABEL as Partial<Record<string, string>>)[r.note ?? 'pan'] ?? '')}${tr('をあげた')}`
                : r.kind === 'ticket'
                  ? `${tr((TICKET_LABEL as Partial<Record<string, string>>)[r.note ?? 'exacta'] ?? '')}${tr('を買った')}（${esc(r.ref)}）`
                  : r.kind === 'ticketwin'
                    ? `${tr('pt で買う予想の的中')}（${esc(r.ref)}）`
                    : r.kind === 'invite'
                      ? `${tr('シェアから来た人が遊んだお礼')}（${esc(r.note ?? '')}${tr('さん')}）`
                      : r.kind === 'invited'
                        ? tr('はじめてのお祝い')
                        : r.kind === 'share'
                          ? tr('シェアのお礼')
                          : esc(r.kind);
  mount(
    enPunct(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('お店')}</div>
    <section class="frame center"><div class="dot shop-pt">${w.pt} pt</div>
      <div class="small">${tr('pt は、引退の賞金・珍しさ pt と、今夜の予想レースの的中でたまります。予想は無料で、外れても減りません。pt は売り買いできず、ほかの人にも渡せません')}</div></section>
    <section class="frame"><h2>${tr('カードの飾り（pt 専用）')}</h2><div class="small muted">${tr('つけた飾りは、引退カードとシェアの絵に描かれます')}</div>
      <div class="shop-list">${DECOS.map((d) => {
        const own = w.owned.includes(d.id);
        const on = w.equip[d.slot] === d.id;
        const btn = !own
          ? `<button class="btn mini" data-buy="${d.id}" ${w.pt < d.price ? 'disabled' : ''}>${d.price}pt ${tr('で買う')}</button>`
          : on
            ? `<button class="btn mini" data-unequip="${d.slot}">${tr('はずす')}</button>`
            : `<button class="btn mini" data-equip="${d.id}" data-slot="${d.slot}">${tr('つける')}</button>`;
        return `<div class="shop-row"><span class="sws">${swatch(colorsOf(d.id))}</span><span><b>${tr(d.name)}</b>${on ? `<span class="tag yellow">${tr('つけている')}</span>` : ''}<span class="small muted block">${tr(d.note)}</span></span>${btn}</div>`;
      }).join('')}</div><div class="small" data-shop-msg></div></section>
    <section class="frame"><h2>${tr('おかわりの卵の道具')}</h2><div class="small muted">${tr('おかわりの卵を割る前に、卵の画面で1つ使えます（今日の卵には使えません。順位は全員おなじ条件のまま）')}</div>
      <div class="shop-list">${ITEMS.map((it) => `<div class="shop-row"><span></span><span><b>${tr(it.name)}</b><span class="small muted block">${tr(it.note)}</span></span><span class="dot">${it.price}pt</span></div>`).join('')}</div></section>
    ${w.recent.length ? `<section class="frame small"><h2>${tr('最近の出し入れ')}</h2>${w.recent.map((r) => `<div class="pt-row"><span>${kindLabel(r)}</span><b class="${r.amount > 0 ? 'hit' : ''}">${r.amount > 0 ? '+' : ''}${r.amount}pt</b></div>`).join('')}</section>` : ''}
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`),
  );
  app.querySelector('[data-back]')!.addEventListener('click', back);
  const post = async (path: string, body: unknown) => {
    const msg = app.querySelector('[data-shop-msg]')!;
    try {
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const r = (await res.json()) as Wallet & { error?: unknown };
      if (!res.ok) {
        msg.textContent = typeof r.error === 'string' ? trx(r.error) : tr('できませんでした');
        return;
      }
      wallet = r;
      sfx('reward');
      void shopScreen(false);
    } catch {
      msg.textContent = tr('通信できませんでした');
    }
  };
  app
    .querySelectorAll<HTMLButtonElement>('[data-buy]')
    .forEach((b) => b.addEventListener('click', () => void post('/api/kamo/shop/buy', { id: b.dataset.buy })));
  app
    .querySelectorAll<HTMLButtonElement>('[data-equip]')
    .forEach((b) => b.addEventListener('click', () => void post('/api/kamo/shop/equip', { slot: b.dataset.slot, id: b.dataset.equip })));
  app
    .querySelectorAll<HTMLButtonElement>('[data-unequip]')
    .forEach((b) => b.addEventListener('click', () => void post('/api/kamo/shop/equip', { slot: b.dataset.unequip, id: null })));
}

/** 招待リンクで来たとき: リーグに入るかどうか。 */
function leagueJoinScreen(code: string): void {
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('仲間のリーグに招待されました')}</div>
    <section class="frame small center">${tr('入ると、仲間と今日の順位を比べられます。仲間のカモは、あなたのレースに入りやすくなります')}</section>
    <div class="go-dock"><button class="go dot" data-join>${tr('入る')}</button></div>
    <div class="btns"><button class="btn dot" data-skipjoin>${tr('入らずに遊ぶ')}</button></div>
    <div class="small center" data-jmsg></div>`);
  const clean = () => history.replaceState(null, '', '/duck.html');
  app.querySelector('[data-skipjoin]')!.addEventListener('click', () => {
    clean();
    void goHome();
  });
  app.querySelector('[data-join]')!.addEventListener('click', async () => {
    try {
      const res = await fetch(`/api/kamo/league/${encodeURIComponent(code)}/join`, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      });
      const r = (await res.json()) as { error?: unknown };
      if (res.ok) {
        count('league_join');
        clean();
        return void leagueScreen();
      }
      app.querySelector('[data-jmsg]')!.textContent = typeof r.error === 'string' ? trx(r.error) : tr('入れませんでした');
    } catch {
      app.querySelector('[data-jmsg]')!.textContent = tr('通信できませんでした');
    }
  });
}

/** 今週の順位: 今週のシーズンで、どのクラスまで上がったか（決勝の着順・上がった早さの順。1戦ごとに変わる。D106）。 */
async function weekScreen(): Promise<void> {
  mount(`<div class="boot">${tr('今日の順位をひらいています…')}</div>`);
  interface Row {
    nick: string;
    title?: string;
    duck: string;
    stage: string;
    races: number;
    prize: number;
    me: boolean;
  }
  interface WeekData {
    week: string;
    rows: Row[];
    mine: (Row & { rank: number }) | null;
    total: number;
  }
  let w: WeekData | null = null;
  try {
    const res = await fetch('/api/kamo/week', { credentials: 'same-origin' });
    if (res.ok) w = (await res.json()) as WeekData;
  } catch {
    w = null;
  }
  const ev = weekEvent(date);
  const row = (r: Row, rank: number) =>
    `<tr class="${r.me ? 'me' : ''}"><td class="dot">${rank}</td><td>${esc(r.duck)}${r.me ? `<span class="tag yellow">${tr('あなた')}</span>` : ''}<div class="small muted">${titleTag(r.title)}${esc(r.nick)}${tr('さん')}</div></td><td class="r"><span class="tag${r.stage === '優勝' ? ' yellow' : ''}">${esc(trx(r.stage))}</span></td><td class="r small">${r.races}/${SEASON_RACES}${tr('戦')}</td></tr>`;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('今日の順位')}</div>
    <div class="event-bar"><span class="dot ev-tag">${tr('今週のイベント')}</span><b class="dot">${tr(ev.name)}</b><span class="small">${tr(ev.note)}</span></div>
    <section class="frame">${w?.rows.length ? `<table class="final week-table">${w.rows.map((r, i) => row(r, i + 1)).join('')}${w.mine && w.mine.rank > WEEK_TOP_ROWS ? `<tr><td colspan="4" class="center muted">…</td></tr>${row(w.mine, w.mine.rank)}` : ''}</table><div class="small">${tr('今日走っている人')} ${w.total}${tr('人')}</div>` : `<div class="small muted">${tr('今日は、まだだれも走っていません')}</div>`}
      <div class="small muted">${tr('上がったクラス → G1 の着順 → 重賞の賞金 → 上がった早さ の順。1戦ごとに入れかわり、毎日0時にリセット')}<br>${tr('引退カードの「上位〇%」は、今日の卵を引退まで育てた人が30人に届くまでは、あなたの卵をでたらめに育てた500羽と比べた順位です')}</div></section>
    <div class="btns"><button class="btn dot" data-back>${tr('もどる')}</button></div>`);
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
}

/** 端末に覚えた数を読む（読めなければ0）。 */
function readNum(key: string): number {
  try {
    return Number(localStorage.getItem(key) ?? 0) || 0;
  } catch {
    return 0;
  }
}

/** 自分の称号（src/server/kamotitles.ts の TitlesView。D165）。 */
interface TitlesView {
  titles: { id: string; name: string; group: string; groupLabel: string; note: string; earned: boolean; unlockedAt: string | null; rate: number }[];
  earned: number;
  total: number;
  pick: string | null;
  fresh: string[];
}
/** 選んでいる称号の名前（シェアの文に入れる）。 */
let myTitle: string | null = null;

/** 呼び名の前の称号の札。 */
const titleTag = (t: string | undefined): string => (t ? `<span class="tag title-tag">${esc(trx(t))}</span>` : '');

/** 今日のカモの画面の、実績の欄（名前の横に出している実績・解除した数）。新しく解除した実績は知らせる（D166）。 */
async function fillTitleBar(): Promise<void> {
  if (!online) return;
  let v: TitlesView;
  try {
    v = await api<TitlesView>('/api/kamo/titles');
  } catch {
    return;
  }
  renderTitleBar(v);
  announceUnlocks(v);
}

/** 実績の帯を描く（数えなおしたときも、帯があれば描きなおす）。 */
function renderTitleBar(v: TitlesView): void {
  const pick = v.titles.find((t) => t.id === v.pick);
  myTitle = pick?.name ?? null;
  const box = app.querySelector('[data-titlebar]');
  if (!box) return;
  box.innerHTML = enPunct(
    `<button class="album-bar title-bar" data-titles><span class="dot">${px('trophy', 1)} ${tr('実績')} ${pick ? `<b>${esc(trx(pick.name))}</b>` : ''}</span><span class="dot">${v.earned}/${v.total}</span></button>`,
  );
  box.querySelector('[data-titles]')!.addEventListener('click', () => void titlesScreen());
}

/** もう知らせた実績（同じ実績を二重に知らせない。D194: 2つの読みが「見た」の記録より先に届くと、同じ実績が2回出た）。 */
const announced = new Set<string>();

/** 新しく解除した実績を知らせる（Steam の実績解除のように、画面の上に1つずつ。重ねない。D166・D175）。 */
function announceUnlocks(v: TitlesView): void {
  const fresh = v.titles.filter((t) => v.fresh.includes(t.id) && !announced.has(t.id));
  if (!fresh.length) return;
  for (const t of fresh) announced.add(t.id);
  void api('/api/kamo/titles/seen', {}).catch(() => undefined);
  let layer = document.querySelector<HTMLElement>('.ach-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'ach-layer';
    layer.setAttribute('role', 'status');
    document.body.appendChild(layer);
  }
  fresh.forEach((t, k) =>
    setTimeout(() => {
      const el = document.createElement('div');
      el.className = `ach-toast${t.rate > 0 && t.rate < ACH_RARE_RATE ? ' rare' : ''}`;
      el.innerHTML = enPunct(
        `<span class="ach-icon">${px('trophy', ACH_ICON_SCALE)}</span><span><span class="small dot">${tr('実績解除')}</span><b class="dot">${esc(trx(t.name))}</b><span class="small muted">${t.rate > 0 && t.rate < ACH_SHOW_RATE ? tr('全体の {r}% が解除', { r: t.rate }) : ''}</span></span>`,
      );
      layer.appendChild(el);
      sfx('levelup');
      setTimeout(() => el.classList.add('out'), ACH_TOAST_OUT_MS);
      setTimeout(() => el.remove(), ACH_TOAST_REMOVE_MS);
    }, k * ACH_TOAST_GAP_MS),
  );
}

/** 実績を読みに行っている途中か（続けて呼ばれても、読みに行くのは1つずつ）。 */
let unlockCheck: Promise<void> | null = null;
/** 実績を数えなおして、新しく解除した実績を知らせる（レースの結果・払い戻しのあと）。 */
function checkUnlocks(): void {
  if (!online || unlockCheck) return;
  unlockCheck = api<TitlesView>('/api/kamo/titles')
    .then((v) => {
      if (v.fresh.length) renderTitleBar(v);
      announceUnlocks(v);
    })
    .catch(() => undefined)
    .finally(() => (unlockCheck = null));
}

/** 実績の画面（分け方ごとに、解除した実績とまだの実績。解除した日と、全体の解除率。解除した実績から1つ、名前の横に出せる。D166）。 */
async function titlesScreen(msg = ''): Promise<void> {
  mount(`<div class="boot">${tr('実績をひらいています…')}</div>`);
  let v: TitlesView;
  try {
    v = await api<TitlesView>('/api/kamo/titles');
  } catch (e) {
    return seasonHome(false, (e as Error).message);
  }
  const groups = [...new Set(v.titles.map((t) => t.group))];
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${px('trophy', 2)} ${tr('実績')} ${v.earned}/${v.total}</div>
    <section class="frame small center">${tr('解除した実績から1つ選ぶと、名前の横（今日の上位・仲間内リーグ）とシェアの文に出ます')}${msg ? `<div class="err">${esc(msg)}</div>` : ''}</section>
    ${groups
      .map((g) => {
        const list = v.titles.filter((t) => t.group === g);
        return `<section class="frame titles"><h2>${tr(list[0]!.groupLabel)} <span class="small muted">${list.filter((t) => t.earned).length}/${list.length}</span></h2>${list.map((t) => `<div class="title-row${t.earned ? ' got' : ''}${t.rate > 0 && t.rate < ACH_RARE_RATE ? ' rare' : ''}"><span class="ach-mini">${t.earned ? px('trophy', 2) : ''}</span><span class="ach-body"><b class="dot">${esc(trx(t.name))}</b><span class="small muted block">${esc(trx(t.note))}</span><span class="small block ach-meta">${t.earned && t.unlockedAt ? `${jpDay(t.unlockedAt.slice(0, ISO_DATE_LEN))}${tr('に解除')}・` : ''}${t.rate > 0 ? tr('全体の {r}% が解除', { r: t.rate }) : tr('まだだれも解除していない')}</span></span>${t.earned ? `<button class="btn mini" data-pick="${t.id}" aria-pressed="${v.pick === t.id}">${v.pick === t.id ? tr('名前の横に出している') : tr('名前の横に出す')}</button>` : ''}</div>`).join('')}</section>`;
      })
      .join('')}
    <div class="btns">${v.pick ? `<button class="btn dot" data-unpick>${tr('名前の横からはずす')}</button>` : ''}<button class="btn dot" data-back>${tr('もどる')}</button></div>`);
  app.querySelectorAll<HTMLButtonElement>('[data-pick]').forEach((b) =>
    b.addEventListener('click', async () => {
      try {
        await api('/api/kamo/titles/pick', { id: b.dataset.pick });
        sfx('reward');
        return void titlesScreen();
      } catch (e) {
        return void titlesScreen((e as Error).message);
      }
    }),
  );
  app.querySelector('[data-unpick]')?.addEventListener('click', async () => {
    await api('/api/kamo/titles/pick', { id: null }).catch(() => undefined);
    return void titlesScreen();
  });
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
}

/** 留守のあいだに、あなたのカモがほかの人のレースで走った成績と、宿敵（前に見たところから先だけ）と、シェアから遊びに来た人（D152）。 */
async function showNews(): Promise<void> {
  if (!online) return;
  let seen = 0;
  try {
    seen = Number(localStorage.getItem('kamo_news_seen') ?? 0) || 0;
  } catch {
    seen = 0;
  }
  try {
    const res = await fetch(`/api/kamo/news?since=${seen}`, { credentials: 'same-origin' });
    if (!res.ok) return;
    const n = (await res.json()) as {
      lastId: number;
      races: number;
      wins: number;
      recent: { ghostName: string; place: number; racer: string }[];
      nemesis: { nick: string; wins: number; losses: number } | null;
      invite?: { total: number; paid: number; welcomedBy: string | null };
    };
    // シェアから来た人（D152）: 前に見たところから増えた分と、自分がリンクから来たお祝い（1回だけ）
    const inv = n.invite ?? { total: 0, paid: 0, welcomedBy: null };
    const newVisitors = Math.max(0, inv.total - readNum('kamo_invite_seen'));
    const newPt = Math.max(0, inv.paid - readNum('kamo_invite_paid_seen')) * INVITE_PT;
    const welcome = inv.welcomedBy && !readNum('kamo_welcome_seen') ? inv.welcomedBy : null;
    const box = app.querySelector('[data-news]');
    if (!box || (!n.races && !n.nemesis && !newVisitors && !welcome)) return;
    box.innerHTML = enPunct(`<section class="news">${
      n.races
        ? `<div class="news-title dot">${tr('引退したカモたちの活躍')}</div>
      <div>${tr('あなたが育てたカモたちが、ゴーストとしてほかの人のレースで {n}回走り、1着 {w}回', { n: n.races, w: n.wins })}</div>
      ${n.recent
        .slice(0, NEWS_RECENT_SHOW)
        .map((r) => `<div class="small news-row">・${esc(r.racer)}${tr('さんのレースで')} ${esc(r.ghostName)} <b>${r.place}${tr('着')}</b></div>`)
        .join('')}`
        : ''
    }
      ${newVisitors ? `<div class="news-title dot">${tr('シェアから遊びに来た人')}</div><div>${tr('あなたのシェアを見て {n}人が遊びに来ました（これまでに {t}人）', { n: newVisitors, t: inv.total })}${newPt ? ` <b class="hit">+${newPt}pt</b>` : ''}</div>` : ''}
      ${welcome ? `<div>${tr('はじめてのお祝い')} <b class="hit">+${INVITE_PT}pt</b></div>` : ''}
      ${n.nemesis ? `<div class="small nemesis-line"><span class="tag red">${tr('宿敵')}</span>${esc(n.nemesis.nick)}${tr('さん')}（${n.nemesis.wins}${tr('勝')}${n.nemesis.losses}${tr('敗')}）</div>` : ''}</section>`);
    if (n.races || newVisitors || welcome) sfx('reward');
    try {
      localStorage.setItem('kamo_invite_seen', String(inv.total));
      localStorage.setItem('kamo_invite_paid_seen', String(inv.paid));
      if (welcome) localStorage.setItem('kamo_welcome_seen', '1');
      localStorage.setItem('kamo_news_seen', String(n.lastId));
    } catch {
      /* 次も同じものが出るだけ */
    }
  } catch {
    /* 出さない */
  }
}

/** 先週の殿堂（シーズンのトップ3）を差しこむ（サーバーにつながらなければ出さない）。 */
async function showHall(): Promise<void> {
  if (!online) return;
  try {
    const res = await fetch('/api/kamo/hall', { credentials: 'same-origin' });
    if (!res.ok) return;
    // サーバーの値は、念のため下で数・文字に直してから使う
    const h = (await res.json()) as { entries?: { name: unknown; look: unknown; head: unknown; owner: unknown }[] };
    const box = app.querySelector('[data-hall]');
    if (!box || !h.entries?.length) return;
    box.innerHTML = enPunct(
      `<section class="hall"><div class="hall-title dot">${tr('昨日の殿堂')}</div>${h.entries.map((e, i) => `<div class="hall-row"><span class="hall-rank dot r${i + 1}">${i + 1}</span>${duck(Number(e.look) || 0, 0, 2, i === 0 ? 'joy' : 'run1')}<span><b>${esc(String(e.name))}</b><span class="owner">${esc(String(e.owner))}${tr('さんのカモ')}・${esc(trx(String(e.head)))}</span></span></div>`).join('')}</section>`,
    );
  } catch {
    /* 出さない */
  }
}

/** サーバーの図鑑を、端末の図鑑にあわせる（通信できなければ何もしない）。 */
async function syncAlbum(): Promise<void> {
  try {
    const res = await fetch('/api/kamo/album', { credentials: 'same-origin' });
    if (res.ok) saveAlbum(mergeAlbum(loadAlbum(), parseAlbum(await res.json())));
  } catch {
    /* 端末の図鑑だけで続ける */
  }
}

/** サーバーに保存できた記録（番号と、同じ卵の全員の中の順位。人数が少ないうちは topPercent は null）。 */
interface Saved {
  id: number;
  /** その日の今日の卵を育てた人数。 */
  total: number;
  /** サーバーが決めた上位〇%と、比べた数・相手（real は本物のプレイヤー、ghost はゴースト）。 */
  topPercent: number;
  trials: number;
  real: boolean;
}

/**
 * 引退したカモの手順をサーバーに送る（サーバーが再現して結果を決め、保存する）。
 * @returns 保存された記録の番号（送れなければ null）
 */
async function submitRun(c: Career): Promise<Saved | null> {
  if (!quizLog || turnLog.length === 0) return null;
  if (c.eggNo === 0) count('retire');
  const payload = { date: c.date, eggNo: c.eggNo, name: c.name, turns: turnLog, quiz: quizLog, lang, ...(retiredByPlayer ? { retire: true } : {}) };
  retiredByPlayer = false;
  // 引退したので、途中の保存は消す（送れなければ、送り直しの列に入れる）
  try {
    localStorage.removeItem('kamo_progress');
  } catch {
    /* なにもしない */
  }
  const r = online ? await postRun(payload) : null;
  if (!r) setPendingRuns([...pendingRuns(), payload]);
  return r;
}

/** 引退の記録を1つ送る（10秒で切る）。 */
async function postRun(payload: unknown): Promise<Saved | null> {
  try {
    const signal = AbortSignal.timeout(RUN_POST_TIMEOUT_MS);
    // サーバーは、人が少ない日はゴースト500羽と比べる（数秒かかる）ので、10秒まで待つ
    const res = await fetch('/api/kamo/run', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify(payload),
    });
    if (!res.ok) return null;
    const row = (await res.json()) as { id?: unknown; rank?: { total?: unknown } | null; top_percent?: unknown; trials?: unknown; rank_kind?: unknown };
    if (typeof row.id !== 'number' || typeof row.top_percent !== 'number' || typeof row.trials !== 'number') return null;
    const total = typeof row.rank?.total === 'number' ? row.rank.total : 0;
    return { id: row.id, total, topPercent: row.top_percent, trials: row.trials, real: row.rank_kind === 'real' };
  } catch {
    return null;
  }
}

/** シェアの着地ページ（/k/番号）。その人の引退カードを見せて、今週の卵へ誘う。 */
async function landingScreen(id: number): Promise<void> {
  count('land');
  mount(tr('<div class="boot">引退カードをひらいています…</div>'));
  let run: { name?: unknown; head?: unknown } | null = null;
  try {
    const res = await fetch(`/api/kamo/run/${id}`, { credentials: 'same-origin' });
    if (res.ok) run = (await res.json()) as { name?: unknown; head?: unknown };
  } catch {
    run = null;
  }
  const name = typeof run?.name === 'string' ? run.name : '';
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${name ? `${esc(name)}${tr('の引退カード')}` : 'KAMO CUP'}</div>
    ${run ? `<section class="retire card-img"><img class="card-png" src="/og/k/${id}.png" alt="${esc(name)}${tr('の引退カード')}" width="1200" height="630"></section>` : tr('<section class="frame small center">カードが見つかりませんでした</section>')}
    ${inviteLine()}
    <section class="frame small center">${tr('お金を賭けない、ドット絵のカモレース。毎日の卵を、その日のうちに未勝利から G1 へ。')}<br>${tr('毎晩21時は人どうしの KAMO CUP、21時15分は未勝利のファイナルレース。')}<br>${tr('1戦1分ほど、登録なし。')}</section>
    <div class="go-dock"><button class="go dot" data-play>${tr('今日の卵で遊ぶ')}</button></div>`);
  app.querySelector('[data-play]')!.addEventListener(
    'click',
    () => {
      count('land_play');
      history.replaceState(null, '', '/duck.html');
      void goHome();
    },
    { once: true },
  );
}

/** 思わぬエラーのとき、画面の上に案内を出す（遊んでいた途中は、開き直すと続きから）。 */
function showCrash(): void {
  if (document.querySelector('.crash')) return;
  const el = document.createElement('div');
  el.className = 'crash';
  el.setAttribute('role', 'alert');
  el.innerHTML = tr('<span>うまく動きませんでした。開き直すと、続きから遊べます</span><button class="btn mini" data-reload>開き直す</button>');
  document.body.appendChild(el);
  el.querySelector('[data-reload]')!.addEventListener('click', () => location.reload());
}
window.addEventListener('error', showCrash);
window.addEventListener('unhandledrejection', showCrash);

void boot();
