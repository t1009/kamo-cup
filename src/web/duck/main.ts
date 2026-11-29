/**
 * KAMO CUP（カモカップ）の試作。カモのレース（サーバーなしで動く）。1ゲーム約3分。
 * 今週の卵 → かえる（名前をつける）→ 1日1戦: レースを選ぶ → 調教（アニメと手ごたえ）→ エサ（アニメと反応）→ 出走 → 今週の画面
 * → 未勝利戦・L は1着で上のクラス、重賞（G3・G2）は収得賞金で G1 へ（D112）→ 7戦か G1 優勝で終わり → 読み当て → 引退カード（画像）。D106
 * 相手のカモは、ほかの人のカモの記録（ゴースト）として走る（試作では持ち主の名前は架空）。
 */
import '../style.css';
import './duck.css';
import { COLORS, applyPalette, esc, px } from '../ui.ts';
import { enPunct, lang, setLang, t as tr } from './i18n.ts';
import { adBreak, isMaidenEscape, parseAds, type AdsMode } from './ads.ts';
import { raceHighlight } from '../../core/duckhighlight.ts';
import { chooseLater, initPwa, installWay, isIos, promptInstall, pushOff, pushOn, pushState, whenInstallable, type PushState } from './pwa.ts';
import { trx } from './trx.ts';
import { initBackGuard } from './back.ts';
import { nextTalk, pushTalk, type TalkQueue } from './talkqueue.ts';
import {
  FOOD_SECTION,
  GOING_LABEL,
  GOING_NOTE,
  goingOf,
  BASE_FOODS,
  SPECIAL_FOODS,
  NEW_FOODS_V3,
  foodAvailable,
  foodRaceEffect,
  foodGrow,
  isBaseFood,
  ALL_COURSES,
  crowdBets,
  dailyFinal,
  feed,
  careerScore,
  ghostCareer,
  ghostEnough,
  motivationAfterRace,
  newCareer,
  newspaperMarks,
  nextField,
  parimutuelOdds,
  raceOptions,
  rarityPoints,
  topPercentOf,
  raceCapAt,
  raceTacticAt,
  raceGapAt,
  raceCapOn,
  raceTacticOn,
  PACE_LABEL,
  PACE_HINT,
  PACE_REVIEW,
  staminaReview,
  PACE_RULES,
  WEAK_RULES,
  predictPace,
  FINAL_TIP,
  lengthTip,
  raceGapOn,
  simulateRace,
  trainingFeel,
  canPickTactic,
  careerV2,
  ALL_EGGS_FROM,
  growthOf,
  GROWTH,
  GROWTH_LABEL,
  trainedSection,
  traitChoices,
  traitHint,
  motivationPrep,
  MOTIVATION_LABEL,
  MOTIVATION_SPEED,
  TICKS_PER_SEC,
  WEATHERS,
  FOOD_LABEL,
  PLAIN_FOODS,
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
  tacticsFor,
  isFront,
  rulesOf as rulesOfCareer,
  kuseNote,
  TRAINING_LABEL,
  WEATHER_LABEL,
  closeSeason,
  hasKamoCupTicket,
  kamoCupOnly,
  LAST_G1_CUP_FROM,
  nextIsStakesTrial,
  STAKES_TRIAL_LAST,
  countsForRank,
  retireNote,
  classIndex,
  EARLY_STAKES_RACES,
  FOOD_LIKE_RULES,
  earlyStakesRules,
  CLASS_LABEL,
  raceTitle,
  courseById,
  courseLen,
  SEX_LABEL,
  sexOf,
  genOf,
  type Lineage,
  type Parent,
  RULES_LATEST,
  KUSE_NAME,
  type Kuse,
  CLASS_ORDER,
  GRADE_EARN,
  G1_LINE,
  maidenLimit,
  retireRisk,
  recordLine,
  recordParts,
  sectionOrder,
  type DuckRecord,
  DAY_RACES_MAX,
  gradedWinner,
  outStreakNeed,
  outStreakOf,
  retireByResults,
  type Career,
  type Course,
  type Ability,
  type Entrant,
  type Rival,
  type Stage,
  type Waza,
  type BaseFood,
  type Food,
  type FoodMood,
  type Going,
  type Motivation,
  type Quirk,
  type RaceOption,
  type RaceResult,
  type Section,
  type Tactic,
  type Training,
  type Weather,
  dressedLook,
  bornLook,
} from '../../core/duckrace.ts';
import { checkDuckName, DUCK_NAME_MAX } from '../../core/duckname.ts';
import { rankWords, type RankFacts } from '../../core/duckrank.ts';
import { answerText, answerWords } from '../../core/duckanswer.ts';
import { remember, forget } from './store.ts';
import { weekEvent } from '../../core/duckevent.ts';
import { addDay, addRaised, addSeen, emptyAlbum, mergeAlbum, parseAlbum, streak, LOOK_TOTAL, type Album } from '../../core/duckalbum.ts';
import wordsJson from '../../../content/words.json';
import { duckSvg, lookName, type Frame } from './look.ts';
import { VIEW_H, playRace } from './race-view.ts';
import { MINI_H, MINI_W, playMini } from './mini.ts';
import { HATCH_H, HATCH_W, startHatch } from './hatch.ts';
import { bgm, musicEnabled, play as sfx, soundOn, toggleMusic, toggleSe } from './sound.ts';
import { PAGE_PATH, PAGE_TITLE, pageHtml, type PageKind } from './pages.ts';
import { oddsMarks, simOdds } from '../../core/duckodds.ts';
import { sourceOf, viaOf, type SourceKind, type ViaKind } from '../../core/duckcount.ts';
import { duckNamesFor } from '../../core/ducknames.ts';
import { pastRuns, COURSE_SHORT, type PastRun } from '../../core/duckform.ts';
import { demeanor } from '../../core/duckpaddock.ts';
import { TICKET_LABEL, type TicketKind } from '../../core/ducktickets.ts';
import { INVITE_PT, DECOS, FRAME_COLORS, HAT_DECOS, STAGE_STYLES, hatOfDeco } from '../../core/duckshop.ts';
import {
  careerHead,
  careerTag,
  playTurn,
  quizHits,
  trainKotsu,
  turnSeed,
  TRAININGS,
  type FixedRace,
  type QuizAnswer,
  type TurnChoice,
  type TurnOutcome,
} from '../../core/duckturn.ts';
import { CUP_PICK_PT, pickPayout, sgDay, type NightKind } from '../../core/duckcup.ts';
import { starByName } from '../../core/duckstars.ts';
import { DEFAULT_PREP, HANDICAP_BACK, HCAP_LABEL, handicapStep, type VersusPrep } from '../../core/duckversus.ts';
import type { KamoCardData } from '../../pixel/kamo-card.ts';
import {
  optionFit,
  raceKeyLine,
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
import { careerTitle } from '../../core/ducktitle.ts';
import { careerMemories, quizMarks, type Memory } from '../../core/duckending.ts';
import {
  ACH_TOAST_GAP_MS,
  ACH_TOAST_OUT_MS,
  ACH_TOAST_REMOVE_MS,
  BUSY_DELAY_MS,
  CARD_GIF_DELAY_MS,
  FETCH_RETRY_WAIT_MS,
  FETCH_TIMEOUT_MS,
  ISO_DATE_LEN,
  JST_OFFSET_MS,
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
  AUTO_FOOD_DELAY_MS,
  AUTO_GO_DELAY_MS,
  CUT_IN_MS,
  ENDING_MS,
  PT_POP_MS,
  HOUR_MS,
  RACE_START_DELAY_MS,
  RACE_START_TOAST_MS,
} from './timing.ts';

// ---------------------------------------------------------------- 画面で使う数（大きさ・数の上限など。時間の数は timing.ts）

/** 1分の秒数（予想の画面の、発走までの残り時間）。 */
const MINUTE_SEC = 60;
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
/** 実績のシートのトロフィーの倍率と、紙ふぶきの数・色の数（D219）。 */
const ACH_SHEET_SCALE = 6;
/** 区切りの広告の仮の枠の、すやすやの印の倍率（D226）。 */
const AD_ZZZ_SCALE = 3;
const ACH_CONFETTI = 12;
const ACH_CONFETTI_COLORS = 4;
/** 実績解除の知らせのトロフィーの倍率。 */
const ACH_ICON_SCALE = 3;
/** 「ホーム画面に置く」の欄に出すカモの見た目の番号。 */
const INSTALL_DUCK_LOOK = 530;
/** 見た目の番号の桁数（000〜999。3桁にそろえて出す）。 */
const LOOK_DIGITS = 3;

/** レースの絵を映す横幅の上限（CSS ピクセル。スマホの画面）。 */
const RACE_MAX_W = 480;
/** 広い画面（パソコン）の条件（D229。duck.css の広い画面と同じ）。配信の画面で読めるよう、切りかえのボタンなしで大きくする。 */
const WIDE_QUERY = '(min-width: 1000px) and (pointer: fine)';
/** 広い画面で、レースの絵を映す横幅の上限（CSS ピクセル）と、絵の倍率。 */
const RACE_MAX_W_WIDE = 760;
const RACE_SCALE_WIDE = 3;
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

/** 同じエサが何回続くと、すねやすさが上がるか（この回数以上）。 */
const SULK_STREAK_HIGH = 3;
/** 同じエサを3回以上続けたときの、すねる確率の目安（割）。コアの7割。 */
const SULK_TENTHS_HIGH = 7;
/** 同じエサを2回続けたときの、すねる確率の目安（割）。コアの4割。 */
const SULK_TENTHS_LOW = 4;

/** 出走表の印（新聞の予想）の種を、レースの種からずらす数。サーバーと同じ。 */
const MARKS_SEED_SHIFT = 7;
/** 観客の賭け（決勝のオッズ）の種を、レースの種からずらす数。サーバーと同じ。 */
const CROWD_SEED_SHIFT = 11;
/** 実況の待ちを見に行く間（ミリ秒。D330）。 */
const TALK_TICK_MS = 100;
/** マッチング中の「...」の点の数の上限（1〜この数をくり返す）。 */
const MATCH_DOTS_MAX = 3;
/** ゴーストと比べるとき、1回の描画のあいだに比べる羽数（1羽が8〜10戦走るので、少しずつ。D284）。 */
const GHOST_STEP = 4;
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
  // 今日のカモの画面の「着せ替え」（財布をあとから読んで出すこともあるので、画面全体で受ける。D275）
  if (b?.hasAttribute('data-dress')) void dressSheet();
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
/** 区切りの広告の出し方（サーバーの KAMO_ADS。D223）。読めるまでは出さない。 */
let adsMode: AdsMode = 'off';
let contact = '';
/** Google・LINE・X でログイン（D120・D246）: 使える提供元（サーバーにキーがあるもの）と、いまのプレイヤーがつないでいる提供元。 */
let login: { providers: string[]; linked: string[] } = { providers: [], linked: [] };
const PROVIDER_NAME: Record<string, string> = { google: 'Google', line: 'LINE', x: 'X' };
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
  /** その日の何羽目の卵か（0 が1羽目。引退したあとに次の卵を割ると1つ進む。D213）。 */
  eggNo: number;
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
  /** G1 に上がって、今夜21時の KAMO CUP を待っている（D147）。 */
  g1Wait: boolean;
  joined: number;
  finished: boolean;
  runId: number | null;
  last: {
    week: string;
    eggNo: number;
    name: string;
    turns: TurnChoice[];
    matches: Record<string, Rival[]>;
    cups: Record<string, FixedRace>;
    lineage: Lineage | null;
  } | null;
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
  eggNo: number;
  name: string | null;
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  cups?: Record<string, FixedRace>;
  lineage?: Lineage | null;
}): Career {
  // 親を受け継ぐのは、その日の1羽目の卵だけ（D213）
  let c: Career = { ...newCareer(v.week, KEY, v.eggNo, v.eggNo === 0 ? (v.lineage ?? undefined) : undefined), name: v.name ?? '' };
  for (const t of v.turns)
    c = playTurn(c, KEY, t, false, t.match ? (v.matches[String(t.match)] ?? []) : [], t.cup ? v.cups?.[String(t.cup)] : undefined).career;
  return c;
}

/** はじめの画面へ: 昨日のカモが残っていれば先に終え、今日のカモがあれば今日のカモの画面、なければ今日の卵。つながっていなければ、その知らせ（D207）。 */
async function goHome(): Promise<void> {
  career = null;
  if (!online) {
    offlineScreen();
    return;
  }
  season = await fetchSeason();
  if (season?.last?.turns.length) {
    lastSeasonScreen();
    return;
  }
  if (season?.name && season.turns.length) {
    career = seasonCareer(season);
    turnLog = [...season.turns];
    rivalLog = { ...season.matches };
    quizLog = null;
    return seasonHome(false);
  }
  eggScreen();
}

/** つながっていないときの画面（D207。おかわりの卵をやめたので、今日の卵はつながってから）。 */
function offlineScreen(): void {
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">KAMO CUP</div>
    <div class="intro">${duck(0, 0, DUCK_SCALE_INTRO)}</div>
    <section class="frame small center" data-offline>${tr('つながっていません。つながると今日の卵で遊べます')}</section>
    <div class="go-dock"><button class="go dot" data-reload>${tr('再読み込み')}</button></div>`);
  app.querySelector('[data-reload]')!.addEventListener('click', () => location.reload(), { once: true });
}

/** 次の1戦を始める（D147: 走れる状態なら続けて走る）。走れなければ今日のカモの画面。 */
async function startSeasonRace(): Promise<void> {
  season ??= await fetchSeason();
  // 今日の卵（D147）: 1日の枠はなく、走れる状態なら続けて走る
  if (season?.todayFree) {
    const err = await seasonPost('/api/kamo/season/slot', { kind: 'free' });
    if (!err) {
      // KAMO CUP の出走権があれば、出るかを先に聞く（D257）
      if (career && hasKamoCupTicket(career)) askKamoCup(career);
      else paddock();
      return;
    }
    return seasonHome(false, err);
  }
  return seasonHome(false);
}

/**
 * KAMO CUP に出るかを聞く（D257。持ち主の「G1に勝ったらKAMOCUPに出場しますか？というダイアログ」）。
 * 出る → KAMO CUP の出走前。まだ走る → いつもの札の出走前（出走権は残る）。どちらも選ばずに閉じたら、今日のカモの画面へ。
 */
function askKamoCup(c: Career): void {
  // 次のいつものレースで衰えきるなら、KAMO CUP に出られるのは、いまだけ
  // retireRisk は G1 の札で試すので、最後の1戦の G1 を勝てば引退しない決まり（D265）のある日は 'last' にならない。衰えきる戦数で見る（D275）
  const lastChance = c.races.length + 1 >= GROWTH[growthOf(c)].life;
  // 衰えきる最後の1戦で G1 を勝ったカモ（D265）は、KAMO CUP に出るか、出ずに引退するか
  const only = kamoCupOnly(c);
  const sheet = openSheet(
    tr('KAMO CUP の出走権'),
    `<div class="retire-ask" data-cup-ask><p>${tr('{name}は G1 を勝ったので、KAMO CUP に出られます。出場しますか？', { name: esc(c.name) })}</p>
    <p class="small muted">${only ? tr('KAMO CUP は最後の1戦（10羽立て）。走ったら引退です（勝てば KAMO CUP 優勝）。') : tr('KAMO CUP は最後の1戦（10羽立て）。走ったら引退です（勝てば KAMO CUP 優勝）。「まだ走る」を選んでも出走権はなくなりません。G1・G2・G3 を走りつづけて、次のレースの前にも、また聞きます。ただし、出る前に衰えきると、出られずに引退です。')}</p>
    ${only ? `<div class="risk-line dot" role="note"><span class="risk-mark" aria-hidden="true">！</span><span>${tr('最後の1戦で G1 を勝ったので、引退の前に KAMO CUP の1戦だけ走れます')}</span></div>` : lastChance ? `<div class="risk-line dot" role="note"><span class="risk-mark" aria-hidden="true">！</span><span>${c.date >= LAST_G1_CUP_FROM ? tr('次のレースで衰えきります。KAMO CUP に出られるのは、いまだけです（G1 を勝てば、そのあと1戦だけ出られます）') : tr('次のレースで衰えきります。KAMO CUP に出られるのは、いまだけです')}</span></div>` : ''}
    <div class="btns">${only ? `<button class="btn dot" data-cup-retire>${tr('出ずに引退する')}</button>` : `<button class="btn dot" data-cup-later>${tr('まだ走る')}</button>`}<button class="btn yellow dot" data-cup-go>${tr('KAMO CUP に出る')}</button></div></div>`,
  );
  let chosen = false;
  const pick = (cup: boolean) => {
    chosen = true;
    sheet.close();
    paddock(cup ? 'cup' : 'other');
  };
  sheet.querySelector('[data-cup-go]')!.addEventListener('click', () => pick(true), { once: true });
  sheet.querySelector('[data-cup-later]')?.addEventListener('click', () => pick(false), { once: true });
  sheet.querySelector('[data-cup-retire]')?.addEventListener(
    'click',
    () => {
      chosen = true;
      sheet.close();
      confirmRetire(c, () => askKamoCup(c));
    },
    { once: true },
  );
  sheet.addEventListener('close', () => {
    if (!chosen) void seasonHome(false);
  });
}

/**
 * 結果のあと、そのまま次の出走前へ（D208。仮想ユーザーのレビューの「結果の次へで、ホームを通らずに次へ」）。
 * 走れないとき（夜の KAMO CUP を待つ・引退した など）や、G1 で今夜の KAMO CUP を待つあいだは、今日のカモの画面へ。
 */
async function nextRace(): Promise<void> {
  season = (await fetchSeason()) ?? season;
  if (season?.todayFree && !season.g1Wait) return startSeasonRace();
  return seasonHome(false);
}

/** 昨日のカモが、読み当てをしないまま日が変わった: 走った分で引退して、引退カードにする（D147）。 */
function lastSeasonScreen(): void {
  const l = season!.last!;
  career = closeSeason(seasonCareer(l));
  turnLog = [...l.turns];
  rivalLog = { ...l.matches };
  quizLog = null;
  const c = career;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('昨日のカモが引退します')}</div>
    <div class="intro">${myDuck(c.look, DUCK_SCALE_INTRO)}</div>
    <section class="frame small center"><b>${esc(c.name)}</b> ${c.races.length}${tr('戦')}　${stripHtml(c)}<br>${tr('日が変わったので、走った分で引退です。読み当てをして、引退カードにしましょう。そのあと今日の卵へ。')}</section>
    <div class="go-dock"><button class="go dot" data-go>${tr('読み当てへ')}</button></div>`);
  app.querySelector('[data-go]')!.addEventListener('click', () => quizScreen(null, c.races[c.races.length - 1]?.place ?? LAST_PLACE_UNKNOWN), { once: true });
}

/** 日付のあとにつける、その日の何羽目か（1羽目は何もつけない。引退カードの日付の欄。D213）。 */
function eggSuffix(eggNo: number): string {
  if (!eggNo) return '';
  return lang === 'en' ? ` · Duck #${eggNo + 1}` : `・${eggNo + 1}羽目`;
}

/** 今日のカモの画面の見出し（2羽目からは「今日の2羽目」。D213）。 */
function seasonTitle(week: string, eggNo: number): string {
  if (lang === 'en') return eggNo ? `Today's duck #${eggNo + 1} · ${jpDay(week)}` : `Today's duck · ${jpDay(week)}`;
  return eggNo ? `${jpDay(week)}の今日の${eggNo + 1}羽目` : `${jpDay(week)}の今日のカモ`;
}

/** 次の卵を割る（D213: 今日のカモが引退したら、何羽でも）。サーバーで今日の行を次の卵にしてから、卵の画面へ。 */
async function hatchNextEgg(): Promise<void> {
  const err = await seasonPost('/api/kamo/season/next-egg', {});
  if (err) return seasonHome(true, err);
  career = null;
  turnLog = [];
  rivalLog = {};
  quizLog = null;
  retiredByPlayer = false;
  eggScreen();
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
  if (!v || !c) return goHome();
  const done = c.stage === 'retired' || v.finished;
  const nextNo = c.races.length + 1;
  // 夜の G1 の結果で、まだ見ていないもの（見るまでは、いつもの1戦と同じ流れで見せる。D125）
  const lastT = v.turns[v.turns.length - 1];
  const unseenCup = lastT?.cup !== undefined && !cupSeen(lastT.cup) && !!v.cups[String(lastT.cup)];
  // 版1: G1 に上がって、今夜21時の KAMO CUP を待っている（出走表のあとに上がったなら、いつもの1戦で CPU の G1。D147）
  // 版2: G1 クラスのカモには、いつも KAMO CUP（SG）の欄（G1 を勝ったら申し込める。まだなら「G1 を勝つと出られます」。D215）
  const cupMode = !done && c.stage === 'kessho' && (v.g1Wait || sgDay(c.date));
  // KAMO CUP の出走権（D227。版3。G1 を勝った。出るかは次のレースの前に選ぶ。D257。走ったら引退）
  const ticket = hasKamoCupTicket(c);
  const unseenFixed = unseenCup ? v.cups[String(lastT.cup)]! : null;
  // 1日に何羽でも（D213）: 版2の日は、引退の記録を残したら次の卵を割れる（大きなボタン。引退カードへは下の小さなリンク）
  const canNextEgg = done && v.runId !== null && careerV2(c);
  const main = unseenFixed
    ? `<button class="go dot" data-cup-watch>${unseenFixed.cup !== undefined ? tr('KAMO CUP の結果を見る') : tr('G1 メインレースの結果を見る')}</button>`
    : done
      ? v.runId
        ? canNextEgg
          ? `<button class="go dot" data-next-egg>${tr('次の卵を割る')}</button>`
          : `<a class="go dot" href="/k/${v.runId}">${tr('引退カードを見る')}</a>`
        : `<button class="go dot" data-quiz>${tr('読み当てと引退カードへ')}</button>`
      : v.todayFree
        ? `<button class="go dot" data-run>${ticket ? tr('次のレースへ（KAMO CUP に出られます）').replace('KAMO CUP', 'KAMO&nbsp;CUP') : c.stage === 'kessho' && !careerV2(c) ? tr('G1 を走る（CPU）') : tr('{n}戦目を走る', { n: nextNo })}</button>`
        : `<div class="go dot off">${careerV2(c) ? tr('KAMO CUP（SG）の発走を待っています') : tr('今夜のレースを待っています')}</div>`;
  const champion = c.endReason === 'kanso';
  const st = streak(loadAlbum().days, date);
  // 引退の決まり（今のクラスのもの。D147）
  const outN = outStreakNeed(c);
  // 版5（D299）: 衰えきる戦数では引退しない。重賞を勝ったカモは6着以下で引退
  const byResults = retireByResults(c);
  const retireRule =
    byResults && gradedWinner(c) ? tr('重賞を勝ったカモは、6着以下で引退（4着・5着なら走りつづけます）。いつでも自分で引退させられます。') : null;
  // いまのクラスで4着以下が続いている回数（版6は格上・格下のレースも数える。D311）
  const streakNow = outStreakOf(c);
  const rule = done
    ? canNextEgg
      ? countsForRank(v.week, 1)
        ? tr('今日のカモは引退しました。次の卵を割って、もう1羽育てられます（今日の順位は、いちばんよいカモで）。')
        : tr(
            '今日のカモは引退しました。次の卵を割って、おかわりで何羽でも育てられます（今日の順位は1羽目で決まり。2羽目からは順位に入らず、賞金の pt は3分の1）。',
          )
      : tr('今日のカモは引退しました。明日の0時に、新しい卵。')
    : ticket && kamoCupOnly(c)
      ? tr('最後の1戦で G1 を勝ったので、引退の前に KAMO CUP の1戦だけ走れます')
      : ticket
        ? tr(
            'KAMO CUP の出走権を獲得しました！ 次のレースの前に、出るかを選べます。KAMO CUP は10羽立て（名物のカモも出ます）で、走ったら引退です（勝てば KAMO CUP 優勝）。出る前に衰えきると、出られずに引退です。',
          )
        : c.stage === 'maiden'
          ? careerV2(c)
            ? // 未勝利戦の戦数（早熟7・ふつう8・晩成9）を出すと、1戦目から成長の型が分かってしまう（D269。持ち主の「成長型がすぐわかる」）。最後の1戦の前は、引退の予告が知らせる
              tr('未勝利戦は1着で L へ。7〜9戦（成長の型で変わる）で勝てなければ引退。')
            : tr('未勝利戦は1着で L へ。{m}戦で勝てなければ引退（あと{n}戦）。', { m: maidenLimit(c), n: Math.max(0, maidenLimit(c) - c.races.length) })
          : c.stage === 'kessho'
            ? careerV2(c)
              ? v.g1Wait
                ? tr('KAMO CUP（SG）に申し込みました。発走までは、ほかのレースを走れません。衰えきるか、自分で引退させるまで走れます。')
                : byResults
                  ? `${tr('G1・G2・G3 から選んで走れます。')}${retireRule ?? tr('4着以下が{n}回続くと引退（いま{m}回）。いつでも自分で引退させられます。', { n: outN, m: streakNow })}`
                  : tr('G1・G2・G3 から選んで走れます。衰えきるか、自分で引退させるまで走れます。')
              : v.g1Wait
                ? tr('G1 は今夜21時の一発勝負（人のカモが5羽そろえば10羽立ての KAMO CUP、少なければ8羽立ての G1 メインレース）。1着なら優勝、これが最後の1戦。')
                : tr('今夜の出走表のあとに G1 に上がったので、CPU の G1 をすぐ走れます。1着なら優勝、これが最後の1戦。')
            : nextIsStakesTrial(c)
              ? tr('{n}戦目までに重賞で1つ勝てないと、次から L に下がります（それまでは、負けが続いても引退しません）', { n: STAKES_TRIAL_LAST })
              : careerV2(c)
                ? byResults
                  ? (retireRule ?? tr('4着以下が{n}回続くと引退（いま{m}回）。いつでも自分で引退させられます。', { n: outN, m: streakNow }))
                  : tr('4着以下が{n}回続くと引退（いま{m}回）。衰えきったら引退。いつでも自分で引退させられます。', { n: outN, m: streakNow })
                : tr('4着以下が{n}回続くと引退（いま{m}回）。1日10戦まで。', { n: outN, m: streakNow });
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${seasonTitle(v.week, v.eggNo)}</div>
    ${guide('今日のカモの画面。大きなボタンで次のレースへ')}
    ${msg ? `<div class="frame small center err">${esc(msg)}</div>` : ''}
    ${done ? '' : todayBar(v.week)}
    <section class="frame season-box">
      <div class="season-duck">${myDuck(c.look, DUCK_SCALE_CARD, champion ? 'joy' : 'run1')}<div><b class="dot">${esc(c.name)}</b> <span class="small muted">${tr(SEX_LABEL[sexOf(c.look)])}</span><span data-dress-slot>${dressBtn()}</span>
        <div><span class="tag${champion ? ' yellow' : ''}">${champion ? tr('優勝') : done ? trx(careerHead(c)) : tr(CLASS_LABEL[c.stage])}</span> <span class="small">${esc(recordLine(c, lang === 'en'))}・${tr('このカモの賞金')} ${c.prize} pt</span></div>
        ${c.lineage ? `<div class="small lineage">${lineageLine(c.lineage)}</div>` : ''}${v.pedigree ? pedigreeHtml(c.name, v.pedigree) : ''}
        ${done ? '' : `<div class="small">${tr('やる気')} ${motivationTag(c.motivation)}</div>`}${!done && c.stage !== 'kessho' ? ptsHtml(c, null) : ''}</div></div>
      ${stripHtml(c)}
      <div class="small muted">${rule}</div>
      ${done ? '' : riskLine(c)}
    </section>
    ${cupMode && !unseenCup ? `<div data-cup><div class="boot">…</div></div>${careerV2(c) ? `<div class="go-dock">${main}</div>` : ''}` : `<div class="go-dock">${main}</div>`}
    ${canNextEgg && !unseenFixed ? `<div class="center"><a class="link small" href="/k/${v.runId}">${tr('引退カードを見る')}</a></div>` : ''}
    ${done ? '<div data-install></div>' : ''}
    <div data-pick-box></div>
    <div data-news></div>
    <div data-hall></div>
    <button class="album-bar" data-album><span class="dot">${px('tamago', 1)}${tr('連続')} <b>${dayCount(st.count)}</b>${st.count > 0 && !st.playedToday ? tr('（今日で続く）') : ''}</span><span class="dot ach-count" data-ach-count></span><span class="dot">${tr('カモ図鑑')} <b>${loadAlbum().seen.length}</b>/${LOOK_TOTAL}</span></button>
    <div class="btns nav-small"><button class="btn dot" data-week>${tr('今日の順位')}</button><button class="btn dot" data-versus>${tr('友だちと勝負')}</button><button class="btn dot" data-shop>${tr('お店')} <span data-pt>${wallet ? `${wallet.pt} pt` : ''}</span></button><button class="btn dot" data-predict>${tr('予想する')}</button></div>
    ${!done && careerV2(c) && c.races.length > 0 && !unseenCup && !v.g1Wait ? `<div class="center"><button class="link small" data-retire>${tr('このカモを引退させる')}</button></div>` : ''}`);
  app.querySelector('[data-run]')?.addEventListener('click', () => void startSeasonRace(), { once: true });
  app.querySelector('[data-next-egg]')?.addEventListener('click', () => void hatchNextEgg(), { once: true });
  app.querySelector('[data-retire]')?.addEventListener('click', () => confirmRetire(c));
  app.querySelector('[data-cup-watch]')?.addEventListener('click', () => watchCup(v), { once: true });
  if (cupMode && !unseenCup) void fillCup();
  fillInstall();
  app.querySelector('[data-quiz]')?.addEventListener('click', () => quizScreen(null, c.races[c.races.length - 1]?.place ?? LAST_PLACE_UNKNOWN), { once: true });
  // 予想する（毎時の予想レース。今夜の番組の欄を外したので、ここから。D227）
  app.querySelector('[data-predict]')!.addEventListener('click', () => void predictScreen());
  app.querySelector('[data-week]')!.addEventListener('click', () => void weekScreen());
  app.querySelector('[data-shop]')!.addEventListener('click', () => void shopScreen());
  app.querySelector('[data-album]')!.addEventListener('click', () => albumScreen());
  app.querySelector('[data-versus]')?.addEventListener('click', () => versusMenuScreen(), { once: true });
  void fillTitleBar();
  bindVsButtons();
  if (done) void fillStablePicker();
  void fillVsBox();
  void showHall();
  void fillRoomPredict();
  void showNews();
  void showPickNews();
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
  /** カモ柱（D267。毎時の予想レース）。 */
  form?: EntryForm;
}
/** カモ柱の1羽分（src/server/kamocup.ts の EntryForm）。 */
interface EntryForm {
  kind: 'ghost' | 'star' | 'cpu';
  runs: number | null;
  wins: number | null;
  recent: number[];
  tactic: Tactic;
  strong: Section[];
  weak: Section[];
  weather: Weather | null;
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
  /** KAMO CUP（SG）の日だけ: 申し込みのようす（src/server/kamocup.ts の SgMine。D215）。 */
  sg?: SgMine;
}
/** KAMO CUP（SG）の自分のようす（D215）。 */
interface SgMine {
  qualified: boolean;
  g1: boolean;
  state: 'none' | 'wait' | 'seated';
  waiting: number;
  size: number;
  delayMinutes: number;
  open: boolean;
  nightPlanned: boolean;
  cup: { startAt: string; night: boolean; field: CupEntry[] } | null;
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
  const title = fixed.cup !== undefined ? `KAMO CUP ${heatLabel(fixed.cup)}` : tr('G1 メインレース');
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
  if (m.sg) {
    renderSg(box, m, m.sg, msg);
    return;
  }
  const course = courseOf(m.course);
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
  const sel: PrepSel = {
    training: m.prep?.training ?? null,
    food: m.prep?.food ?? null,
    tactic: m.prep?.tactic ?? null,
  };
  const fieldHtml = cupFieldHtml(m.field);
  const head = `<h2>${px('kuma', 2)}${tr('今夜21時')}　${esc(title)}</h2>
    <div class="small">${!m.planned ? tr('今夜の出走表は{t}に決まります（今のところ G1 のカモ {n}羽。5羽そろえば KAMO CUP、少なければ G1 メインレース）。', { t: jstTime(m.prepCloseAt), n: m.entrants }) : m.kind === 'cup' ? (m.heats === 1 ? tr('10羽立ての KAMO CUP。人のカモが足りない枠は、前の夜までの G1 のカモと名物のカモで埋めます（今夜は本戦だけ）。') : tr('10羽立ての KAMO CUP。人のカモが足りない枠は、前の夜までの G1 のカモと名物のカモで埋めます（今夜は{h}組。いちばん上の組が本戦）。', { h: m.heats })) : tr('今夜の G1 は8羽立てのメインレース。人のカモに、前の夜までの G1 のカモと名物のカモ（足りなければ CPU）が加わります。人のカモが5羽そろう夜は、10羽立ての KAMO CUP になります。')}</div>
    <div class="cup-course"><b><span class="nobr">${esc(courseLabel(course))}</span></b> ${weatherTag(m.weather)}</div>${courseBar(course)}${fieldHtml}`;
  if (m.prepClosed) {
    const p = m.prep;
    box.innerHTML =
      enPunct(`<section class="frame cup-box">${head}<div class="small">${p ? `${tr('調教')} ${tr(TRAINING_LABEL[p.training])}・${tr('エサ')} ${tr(FOOD_LABEL[p.food])}・${tr('作戦')} ${tr(TACTIC_LABEL[p.tactic])}` : tr('おまかせで出走します')}</div></section>
      <div class="go-dock"><div class="go dot off">${tr('締め切りました。21時に発走します')}</div></div>`);
    return;
  }
  box.innerHTML = enPunct(`<section class="frame cup-box">${head}
    ${prepPickHtml(sel)}
    <div class="small muted">${m.prep ? tr('決めました。{t}まで変えられます', { t: jstTime(m.prepCloseAt) }) : tr('{t}までに決めます。決めなければ、おまかせ（コースのいちばん長い区間を調教）で出走します', { t: jstTime(m.prepCloseAt) })}</div>
    <div class="small err" data-cup-err>${esc(msg)}</div></section>
    <div class="go-dock"><button class="go dot" data-cup-go disabled>${m.prep ? tr('決めなおす') : tr('これで出走する')}</button></div>`);
  const go = box.querySelector<HTMLButtonElement>('[data-cup-go]')!;
  bindPrepPick(box, sel, go);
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

/** KAMO CUP の出走表の表（枠・カモ・持ち主・今日の着順・短評）。 */
function cupFieldHtml(field: readonly CupEntry[]): string {
  return `<table class="entries cup-field">${field.map((e) => `<tr class="${e.me ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${duck(e.me ? myLook(e.look) : e.look, e.lane, 2)}</td><td>${esc(e.name)}${e.me ? tr('<span class="tag yellow">あなた</span>') : ''}<div class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : starByName(e.name) ? tr('名物のカモ') : tr('CPU のカモ')}${placeCells(e.places)}</div>${e.note ? `<div class="form-note">${esc(trx(e.note))}</div>` : ''}</td></tr>`).join('')}</table>`;
}

/** KAMO CUP の調教・エサ・作戦の選んだもの（まだなら null）。 */
interface PrepSel {
  training: Training | null;
  food: Food | null;
  tactic: Tactic | null;
}

/** 調教・エサ・作戦のチップの欄（KAMO CUP の夜の組と、KAMO CUP（SG）の申し込み）。 */
function prepPickHtml(sel: PrepSel): string {
  const chips = (kind: 'ct' | 'cf' | 'cc', items: readonly { id: string; label: string }[], now: string | null) =>
    `<div class="train">${items.map((x) => `<button class="chip" data-${kind}="${x.id}" aria-pressed="${now === x.id}">${esc(x.label)}</button>`).join('')}</div>`;
  return `<div class="cup-pick"><div class="small dot">${tr('調教')}</div>${chips(
    'ct',
    TRAININGS.map((t) => ({ id: t, label: tr(TRAINING_LABEL[t]) })),
    sel.training,
  )}
      <div class="small dot">${tr('エサ')}</div>${chips(
        'cf',
        // 夜のレースの支度で選べるのは、無料のエサだけ（サーバーの readPrep と同じ）
        PLAIN_FOODS.map((f) => ({ id: f, label: tr(FOOD_LABEL[f]) })),
        sel.food,
      )}
      <div class="small dot">${tr('作戦')}</div>${chips(
        'cc',
        TACTICS.map((t) => ({ id: t, label: tr(TACTIC_LABEL[t]) })),
        sel.tactic,
      )}</div>`;
}

/** 調教・エサ・作戦のチップを押せるようにする（3つそろうと go が押せる）。 */
function bindPrepPick(box: HTMLElement, sel: PrepSel, go: HTMLButtonElement): void {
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
}

/** KAMO CUP（SG）の申し込み・取り消しを送る（うまくいけば null、だめならエラーの文）。 */
async function postSg(path: string, body: unknown): Promise<string | null> {
  try {
    const res = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    if (res.ok) return null;
    const r = (await res.json()) as { error?: unknown };
    return typeof r.error === 'string' ? trx(r.error) : tr('うまくいきませんでした');
  } catch {
    return tr('通信できませんでした');
  }
}

/**
 * KAMO CUP（SG）の欄（D215）: 申し込む（調教・エサ・作戦）／組待ち（取り消せる）／組が決まった（発走の時刻と出走表）。
 * G1 を勝っていない G1 クラスのカモには「G1 を勝つと、KAMO CUP（SG）に出られます」だけ。
 */
function renderSg(box: HTMLElement, m: CupMine, sg: SgMine, msg = ''): void {
  if (!sg.qualified && sg.state === 'none') {
    // 2羽目からのカモは、G1 を勝っても出られない（D221）
    const extra = !!career && !countsForRank(career.date, career.eggNo);
    box.innerHTML = enPunct(
      `<section class="frame small center cup-box"><h2>KAMO CUP（SG）</h2>${extra ? tr('KAMO CUP（SG）に出られるのは、その日の1羽目のカモだけです（2羽目からはおかわり）') : tr('G1 を勝つと、KAMO CUP（SG）に出られます')}</section>`,
    );
    return;
  }
  const course = courseOf(m.course);
  const courseHtml = `<div class="cup-course"><b><span class="nobr">${esc(courseLabel(course))}</span></b> ${weatherTag(m.weather)}</div>${courseBar(course)}`;
  const counts = { n: sg.waiting, size: sg.size, m: sg.delayMinutes };
  const status = sg.nightPlanned
    ? tr('申し込み {n}羽／{size}羽そろうと{m}分後に発走（今夜21時の組は決まりました。0時までにそろわなければ取りやめ）', counts)
    : tr('申し込み {n}羽／{size}羽そろうと{m}分後に発走。今夜21時には必ず開催', counts);
  const p = m.prep;
  const prepLine = p
    ? `${tr('調教')} ${tr(TRAINING_LABEL[p.training])}・${tr('エサ')} ${tr(FOOD_LABEL[p.food])}・${tr('作戦')} ${tr(TACTIC_LABEL[p.tactic])}`
    : '';
  const err = `<div class="small err" data-cup-err>${esc(msg)}</div>`;
  if (sg.state === 'seated' && sg.cup) {
    const when = sg.cup.night
      ? tr('今夜21時の KAMO CUP（SG）。足りない枠は、名物のカモなどで埋めて10羽立て。')
      : tr('10羽そろいました。{t}に発走します。', { t: jstTime(sg.cup.startAt) });
    box.innerHTML = enPunct(`<section class="frame cup-box" data-sg-seated><h2>${px('kuma', 2)}KAMO CUP（SG）　${jstTime(sg.cup.startAt)}</h2>
      <div class="small">${when}${tr('発走のあと、開き直すと結果を見られます。')}</div>${courseHtml}${cupFieldHtml(sg.cup.field)}<div class="small">${prepLine}</div></section>`);
    return;
  }
  if (sg.state !== 'none') {
    box.innerHTML = enPunct(`<section class="frame cup-box" data-sg-wait><h2>${px('kuma', 2)}KAMO CUP（SG）</h2>
      <div class="small">${status}</div>${courseHtml}<div class="small">${prepLine}</div>${err}
      <div class="btns one"><button class="btn dot" data-sg-cancel>${tr('申し込みを取り消す')}</button></div></section>`);
    box.querySelector('[data-sg-cancel]')!.addEventListener(
      'click',
      () =>
        void postSg('/api/kamo/cup/cancel', {}).then((e) => {
          if (e === null) return seasonHome(true);
          renderSg(box, m, sg, e);
        }),
      { once: true },
    );
    return;
  }
  if (!sg.open) {
    box.innerHTML = enPunct(
      `<section class="frame small center cup-box"><h2>KAMO CUP（SG）</h2>${tr('今日の KAMO CUP（SG）の申し込みは締め切りました。また明日')}</section>`,
    );
    return;
  }
  const sel: PrepSel = { training: p?.training ?? null, food: p?.food ?? null, tactic: p?.tactic ?? null };
  box.innerHTML = enPunct(`<section class="frame cup-box" data-sg-entry><h2>${px('kuma', 2)}${tr('KAMO CUP（SG）に申し込む')}</h2>
    <div class="small">${status}</div>${courseHtml}${prepPickHtml(sel)}
    <div class="small muted">${tr('申し込むと、発走まではほかのレースを走れません（組が決まる前なら取り消せます）。')}</div>${err}
    <div class="btns one"><button class="btn yellow dot" data-cup-go disabled>${tr('申し込む')}</button></div></section>`);
  const go = box.querySelector<HTMLButtonElement>('[data-cup-go]')!;
  bindPrepPick(box, sel, go);
  go.addEventListener('click', () => {
    if (go.disabled) return;
    go.disabled = true;
    void postSg('/api/kamo/cup/enter', sel).then((e) => {
      if (e === null) return seasonHome(true);
      renderSg(box, m, sg, e);
    });
  });
}

// ---------------------------------------------------------------- 今夜の番組（D141。人数と、カレンダーに入れる）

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
    <div>${tr('ホーム画面から、アプリのように1回で開けます。予想したレースの発走の通知も受け取れます（iPhone はホーム画面に置いたときだけ）。')}</div>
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

/** いまのカモの手順の記録（引退のとき、サーバーに送って再現してもらう）。 */
let turnLog: TurnChoice[] = [];
/** 読み当ての答え（同じく送る）。 */
let quizLog: QuizAnswer | null = null;
let stop: (() => void) | null = null;

/**
 * 引退カードのシェアの文（D203。持ち主の「文言がいまいち」）。1行目は日付と名前、2行目はどんな一生だったか（勝ったレースと、どこまで行ったか）、
 * 3行目は戦数・勝ち数と今日の珍しさ。着順の並び（6-6-4-1…）はカードの絵に任せて、文には書かない。
 * D211: 2行目にそのカモだけの肩書き。「上位〇%」は本物のプレイヤーと比べたときだけ（でたらめに育てたカモとの比べは書かない）。
 */
function shareLines(o: {
  day: string;
  name: string;
  head: string;
  tag: string | null;
  win: string | null;
  races: number;
  wins: number;
  title: string;
  /** 本物のプレイヤーと比べた順位の文（「今日の7人中 2位」。出せないときは null。D342）。 */
  rank: string | null;
  myTitle: string | null;
  readHits: number;
}): string[] {
  const tag = o.tag ? `「${trx(o.tag)}」` : '';
  const reads = o.readHits >= 2 ? `${tr('　読み当て')} ${o.readHits}/3` : '';
  if (lang === 'en')
    return [
      `KAMO CUP ${o.day} | ${o.name}`,
      `"${o.title}"`,
      `${o.win ? `Won ${o.win}. ` : ''}${trx(o.head)}${o.tag ? ` "${trx(o.tag)}"` : ''}`,
      `${o.races} races, ${o.wins} wins${o.rank ? ` · ${o.rank}` : ''}${reads}`,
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
    `「${o.title}」`,
    `${story}${tag}`,
    `${o.races}戦${o.wins}勝${o.rank ? `・${o.rank}` : ''}${reads}`,
    ...(o.myTitle ? [`実績「${o.myTitle}」`] : []),
    '#KAMOCUP',
  ];
}

/** pt の財布（サーバーから。つながらないときは null）。D103 */
interface Wallet {
  pt: number;
  owned: string[];
  equip: { frame?: string; stage?: string; hat?: string };
  recent: { kind: string; ref: string; amount: number; note: string | null; at: string }[];
}
let wallet: Wallet | null = null;

/** 画面の説明（D230）を出すか（端末に覚える。はじめは出す）。 */
function guideOn(): boolean {
  try {
    return localStorage.getItem('kamo_guide') !== '0';
  } catch {
    return true;
  }
}

/**
 * 画面の説明の1行（D230。持ち主の「画面の説明をはっきりわかるように」「画面説明のON/OFFはあるといい」）。
 * いつも描き、OFF のときは body の印（no-guide）で隠す（切りかえても画面を描き直さない）。ja は日本語の文（英語は辞書から）。
 */
const guide = (ja: string): string => `<div class="guide-line" data-guide>${px('kuma', 1)}<span>${tr(ja)}</span></div>`;

/**
 * 引退の予告の1行（D238。持ち主の「引退イベントが急だよね」）。次のレースで引退になりうるときだけ、ホームと出走前の画面に出す。
 * 「最後になるかも」と分かって走るので、そのレースが見せ場になる。
 */
function riskLine(c: Career, stage: Stage = c.stage): string {
  const r = retireRisk(c, stage);
  if (!r) return '';
  const text =
    r.kind === 'last'
      ? tr('このレースが最後（走ったら引退）')
      : r.from === 2
        ? tr('勝てなければ、このレースで引退')
        : r.graded
          ? tr('重賞を勝ったカモは、{p}着以下なら、このレースで引退', { p: r.from })
          : tr('{p}着以下なら、このレースで引退', { p: r.from });
  return `<div class="risk-line dot" data-retire-risk role="note"><span class="risk-mark" aria-hidden="true">！</span><span>${text}</span></div>`;
}

/** 出走表の近走（D253。最近の3戦の着順。新しい順。1着は黄色の字）。 */
function recentHtml(recent: readonly number[]): string {
  return `<span class="recent dot" data-recent>${tr('近走')} ${recent.map((p) => `<b class="rp${p === 1 ? ' win' : ''}">${placeStr(p)}</b>`).join(' ')}</span>`;
}

/** 出走表の戦績の短い形（D240。「3戦1勝」。英語は「1W 3R」＝勝ち・戦数）。 */
function recShort(r: DuckRecord): string {
  return lang === 'en' ? `${r.wins}W ${r.runs}R` : `${r.runs}戦${r.wins}勝`;
}

/** 見出しの下の pt の帯（いつも出す。D203: 「いくら pt があるか分からない」）。財布をまだ読めていなければ空で出し、読めたら入れる。 */
function ptBarHtml(): string {
  // 左はしに言葉の切りかえ（D219。持ち主の「トップ画面で英語が欲しい」。下のリンクまで探さなくても見える）
  return `<div class="pt-bar"><span class="pt-left"><button class="lang-sw dot" data-lang-top lang="${lang === 'en' ? 'ja' : 'en'}" aria-label="${lang === 'en' ? '日本語にする' : 'Switch to English'}">${px('icon-chikyu', 2)}${lang === 'en' ? '日本語' : 'English'}</button><button class="lang-sw guide-sw dot" data-guide-toggle aria-pressed="${guideOn()}">${tr('説明')} ${guideOn() ? 'ON' : 'OFF'}</button></span><button class="link dot${wallet ? '' : ' hide'}" data-pt-bar aria-label="${tr('お店')}">${px('icon-coin', 2)}<span data-pt-bar-n>${wallet ? wallet.pt.toLocaleString() : ''}</span> pt</button></div>`;
}

/** pt の帯を押すとお店へ。財布をまだ読んでいなければ読む（1画面に1回まで）。 */
function bindPtBar(): void {
  app.querySelector('[data-pt-bar]')?.addEventListener('click', () => void shopSheet());
  app.querySelector('[data-lang-top]')?.addEventListener('click', () => setLang(lang === 'en' ? 'ja' : 'en'));
  // 画面の説明の ON/OFF（D230）
  app.querySelector<HTMLButtonElement>('[data-guide-toggle]')?.addEventListener('click', (ev) => {
    const on = !guideOn();
    remember('kamo_guide', on ? '1' : '0');
    document.body.classList.toggle('no-guide', !on);
    const b = ev.currentTarget as HTMLButtonElement;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = `${tr('説明')} ${on ? 'ON' : 'OFF'}`;
  });
  if (!wallet && online) void refreshWallet();
}

/** pt の帯の数を、いまの財布に合わせる。増えたときは「+〇」を小さく跳ねさせる（D210。賞金が入ったのが見えるように）。 */
function showPtBar(before?: number): void {
  const bar = app.querySelector('[data-pt-bar]');
  const n = app.querySelector('[data-pt-bar-n]');
  if (!bar || !n || !wallet) return;
  n.textContent = wallet.pt.toLocaleString();
  bar.classList.remove('hide');
  if (before !== undefined && wallet.pt > before) {
    const pop = document.createElement('span');
    pop.className = 'pt-pop dot';
    pop.textContent = `+${(wallet.pt - before).toLocaleString()}`;
    bar.appendChild(pop);
    sfx('reward');
    window.setTimeout(() => pop.remove(), PT_POP_MS);
  }
}

/** 財布を読みなおす（今日の決勝の的中も、ここでサーバーが足す）。 */
async function refreshWallet(): Promise<void> {
  try {
    const res = await fetch('/api/kamo/wallet', { credentials: 'same-origin' });
    if (res.ok) {
      const before = wallet?.pt;
      wallet = (await res.json()) as Wallet;
      showPtBar(before);
      redrawMyDucks();
      // 払い戻しで解除した実績（D166）
      checkUnlocks();
    }
  } catch {
    /* つながらなければ前のまま */
  }
}

/** 自動マッチングで決まった相手（番号ごと）。 */
let rivalLog: Record<string, Rival[]> = {};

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
  remember('kamo_album', JSON.stringify(a));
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
/**
 * 自分のカモの絵の見た目（D214 着せ替え）。お店でかぶりものをつけていれば、それをかぶせる。
 * 絵だけを変える（Career.look・サーバーに送る手順・図鑑・肩書きは生まれつきのまま）。
 */
const myLook = (look: number): number => dressedLook(look, hatOfDeco(wallet?.equip.hat));
/** 出走表のカモの絵の見た目（自分のカモだけ着せ替える）。 */
const entLook = (e: { look: number; isPlayer?: boolean }): number => (e.isPlayer ? myLook(e.look) : e.look);
/** 自分のカモの絵（着せ替えたかぶりもの）。財布をあとから読めたら redrawMyDucks で描きなおす。 */
const myDuck = (look: number, scale: number, frame: Frame = 'run1') =>
  `<span class="px" data-my-duck="${look}:${scale}:${frame}">${duckSvg(myLook(look), 0, frame, COLORS, scale)}</span>`;
/** 今日のカモの画面の「着せ替え」のボタン（かぶりものを持っているときだけ。押したときは画面全体で受ける）。 */
const dressBtn = () => (hasHats() ? ` <button class="btn mini" data-dress>${tr('着せ替え')}</button>` : '');
/** 画面の自分のカモの絵を、いまの着せ替えで描きなおす（財布を読むのが画面より後になったとき）。 */
function redrawMyDucks(): void {
  // 財布があとから読めたときも「着せ替え」のボタンを出す（D275。前は財布を読む前に描いた画面に出なかった）
  app.querySelectorAll<HTMLElement>('[data-dress-slot]').forEach((el) => {
    if (!el.querySelector('[data-dress]')) el.innerHTML = dressBtn();
  });
  app.querySelectorAll<HTMLElement>('[data-my-duck]').forEach((el) => {
    const [look, scale, frame] = (el.dataset.myDuck ?? '').split(':');
    el.innerHTML = duckSvg(myLook(Number(look)), 0, frame as Frame, COLORS, Number(scale));
  });
}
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
          `<span class="tag kotsu" title="${esc(tr(WAZA_NOTE[w]))}">${tr('覚えかけ')} ${esc(tr(WAZA_NAME[w]))}<span class="kotsu-pips">${kotsuPips(n)}</span></span>`,
      )
      .join('') +
    kuseChips(c.kuse ?? [])
  );
}

/** 悪いくせの札（赤。D113）。押すと効き目が見える（title）。 */
const kuseChips = (ks: readonly Kuse[], rules = 1) =>
  ks.map((k) => `<span class="tag kuse" title="${esc(tr(kuseNote(k, rules)))}">${esc(tr(KUSE_NAME[k]))}</span>`).join('');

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
  const wide = window.matchMedia(WIDE_QUERY).matches;
  const w = Math.min(window.innerWidth, wide ? RACE_MAX_W_WIDE : RACE_MAX_W);
  const scale = wide ? RACE_SCALE_WIDE : 2;
  return { scale, width: raceViewWidth(w, scale) };
}
/** レースの絵の横幅（ドット）。w は映す幅（画素）。横幅は偶数（ゴール前の2倍のカットインを、ちょうど整数倍にするため。D129）。 */
function raceViewWidth(w: number, scale: number): number {
  return Math.max(RACE_VIEW_MIN, Math.min(RACE_VIEW_MAX, Math.floor(w / scale))) & ~1;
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
  app.innerHTML = `<header class="top"><button class="kc-home" data-logo-home aria-label="${tr('トップへ')}"><img class="kc-logo" src="/kamo-cup-header.png" alt="KAMO CUP" width="152" height="42"></button><span class="top-r"><button class="snd" data-bgm aria-label="BGM" aria-pressed="${musicEnabled()}">${musicIcon()}</button><button class="snd" data-se aria-label="${tr('効果音')}" aria-pressed="${soundOn()}">${seIcon()}</button>${dateParam ? tr('<span class="pt dot">試作</span>') : ''}</span></header>${ptBarHtml()}<main>${enPunct(html)}</main>
    ${music === 'race' ? '' : `<footer class="kc-foot">${(Object.keys(PAGE_TITLE) as PageKind[]).map((k) => `<a class="link" href="${PAGE_PATH[k]}" data-page="${k}">${tr(PAGE_TITLE[k])}</a>`).join('')}<button class="link" data-feedback>${tr('ひとことを送る')}</button><a class="link" href="/press">${tr('プレスキット')}</a><a class="link" href="/about">${tr('運営者情報')}</a><button class="link" data-bigtext aria-pressed="${bigTextOn()}">${bigTextOn() ? tr('字をもとに戻す') : tr('字を大きく')}</button><div class="credit">${tr('音楽：魔王魂　効果音：こんとどぅふぇ・イワシロ音楽素材')}</div></footer>`}`;
  // 言葉の切りかえは、上の pt の帯と卵の画面だけ（D226。下のリンクにもあると、1画面に3つになっていた。仮想ユーザーのレビュー）
  bindPtBar();
  // 左上の KAMO CUP を押すと、トップ（今日のカモ）へ（D237。持ち主の「左上のKAMO CUPをクリックするとトップに戻った方がいい」）
  app.querySelector('[data-logo-home]')!.addEventListener('click', () => void goHome());
  app.querySelector('[data-feedback]')?.addEventListener('click', () => openFeedback());
  // 字を大きく（小さい説明の字と薄い字を、大きく・明るく。D140）
  document.body.classList.toggle('big', bigTextOn());
  document.body.classList.toggle('no-guide', !guideOn());
  app.querySelector('[data-bigtext]')?.addEventListener('click', (ev) => {
    const on = !bigTextOn();
    remember('kamo_bigtext', on ? '1' : '0');
    document.body.classList.toggle('big', on);
    const b = ev.currentTarget as HTMLButtonElement;
    b.setAttribute('aria-pressed', String(on));
    b.textContent = on ? tr('字をもとに戻す') : tr('字を大きく');
  });
  // 下の案内はページの URL へのリンク（D312。検索の巡回がたどれるように）。ゲームの中では、移らずに小窓で開く
  app.querySelectorAll<HTMLElement>('[data-page]').forEach((b) =>
    b.addEventListener('click', (ev) => {
      ev.preventDefault();
      openPage(b.dataset.page as PageKind);
    }),
  );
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

// ---------------------------------------------------------------- 卵（今日の卵）

/** レースの見本（D335）の拡大の倍率（狭い画面の出走と同じ2倍）。 */
const DEMO_SCALE = 2;
/** レースの見本の再生の速さ（1 = 実時間。本物より速く回して、ゴールまで見せる）。 */
const DEMO_SPEED = 1.6;
/** レースの見本の、1レース終わってから次を始めるまでの間（ミリ秒）。 */
const DEMO_GAP_MS = 1200;

/** レースの見本の絵の横幅（ドット。出走の画面と同じ決め方で、2倍に映す。横幅は偶数）。 */
function demoWidth(): number {
  return raceViewWidth(Math.min(window.innerWidth, RACE_MAX_W), DEMO_SCALE);
}

/**
 * 初めての人の卵の画面に流す、カモのレースの見本（D335）。音は出さない。1レース終わると、別のカモたちで次のレースを流す。
 * 返り値は止める関数（画面をかえたとき）。
 */
function startDemoRace(canvas: HTMLCanvasElement, width: number): () => void {
  let n = 0;
  let cur: { stop: () => void } | null = null;
  let timer = 0;
  let stopped = false;
  const goal = canvas.parentElement?.querySelector<HTMLElement>('[data-demo-goal]');
  const one = (): void => {
    if (stopped || !canvas.isConnected) return;
    const key = `demo-${n++}`;
    const c = newCareer(date, key);
    const opt = raceOptions(c, key)[0]!;
    // 見本なので「あなた」の印は出さない（走りの計算は、出走表のまま）
    const field = nextField(c, key, 'run', opt).field;
    const result = simulateRace(field, opt.seed, opt.course, opt.weather, true, 'ryo', rulesOfCareer(c));
    if (goal) goal.hidden = true;
    cur = playRace({
      canvas,
      field: field.map((e) => ({ ...e, isPlayer: false })),
      result,
      course: opt.course,
      weather: opt.weather,
      colors: COLORS,
      width,
      speed: () => DEMO_SPEED,
      // ゴールで「1着は〇番！」（D336。5組のレビューの「ゴールしても着順が出ず、ただの動く背景」）
      onGoal: () => {
        const win = field[result.order[0]!];
        if (!goal || !win) return;
        goal.innerHTML = tr('1着は {n}番！', { n: laneChip(win.lane) });
        goal.hidden = false;
      },
      onEnd: () => {
        timer = window.setTimeout(one, DEMO_GAP_MS);
      },
    });
  };
  one();
  return () => {
    stopped = true;
    window.clearTimeout(timer);
    cur?.stop();
  };
}

/** 卵の画面の見出し（2羽目からは「今日の2羽目の卵」。D213）。 */
function eggTitle(day: string, eggNo: number): string {
  if (lang === 'en') return eggNo ? `Today's egg #${eggNo + 1} · ${jpDay(day)}` : `Today's egg · ${jpDay(day)}`;
  return eggNo ? `${jpDay(day)}の今日の${eggNo + 1}羽目の卵` : `${jpDay(day)}の今日の卵`;
}

/** 今日の卵の画面（タップして割る・親を選ぶ・遊び方）。2羽目からの卵（D213）は親を選ばない。 */
function eggScreen(): void {
  // ベータの席（D184）: 席がなく満席なら、今日の卵は割れない
  if (beta?.mine === null && beta.taken >= beta.seats) {
    betaFullScreen();
    return;
  }
  // 卵の画面まで来た（D270。開いた → 卵を割った のあいだのどこで帰ったかを分ける）
  count('egg_view');
  // その日の何羽目の卵か（サーバーのシーズンから。引退したあとに次の卵を割ると1つ進む。D213）
  const eggNo = season?.week === date ? season.eggNo : 0;
  const parentsOk = online && eggNo === 0;
  // 戻ってきた人（前の日までに遊んだ日がある。D325）: 大きなロゴは出さず（上の帯にある）、今日のお知らせを卵のすぐ下に、割ると連続が続くことを出す
  const al = loadAlbum();
  const st = streak(al.days, date);
  const back = al.days.some((d) => d < date);
  // まだ一度も遊んでいない人（D336。5組のレビュー）: 卵を割る前は、0 の並ぶ帯（連続・実績・図鑑）と、今日の順位・お店のボタンを出さない。予想は小さなリンクで残す
  const fresh = al.days.length === 0;
  const hintText = back && st.count > 0 && !st.playedToday ? tr('卵をタップして割ろう（割ると連続{n}日）', { n: st.count + 1 }) : tr('卵をタップして割ろう');
  // 初めての人（D335）: 大きなロゴのかわりに、カモが走るレースの見本を流す（開いた人の6〜8割が、何のゲームか分からないまま卵を割らずに帰っていた）。
  // 背の低い画面（縦 600px）でも卵と「タップして割ろう」が入るよう、説明の1行は卵の下に置き、見出しの余白をつめる
  const demoW = demoWidth();
  const demo = `<div class="demo-race"><div class="demo-stage"><canvas data-demo-race style="width:${demoW * DEMO_SCALE}px;height:${VIEW_H * DEMO_SCALE}px" aria-label="${tr('カモのレース（見本）')}" role="img"></canvas><div class="demo-goal dot" data-demo-goal hidden></div></div><div class="small center muted">${tr('卵からかえったカモが、こんなレースを走ります')}</div></div>`;
  mount(`
    ${back ? '' : demo}
    ${beta ? `<div class="beta-bar dot">${beta.mine !== null ? tr('ベータの席 No.{n}', { n: beta.mine }) : tr('ベータの席 あと{n}羽', { n: beta.seats - beta.taken })}</div>` : ''}
    <div role="heading" aria-level="1" class="res-head dot${back ? '' : ' first-head'}">${eggTitle(date, eggNo)}</div>
    ${back ? guide('今日の新しい卵。タップして割り、名前をつけたら1戦目') : ''}
    <div class="egg-box"><canvas data-egg style="width:${HATCH_W * EGG_SCALE}px;height:${HATCH_H * EGG_SCALE}px"></canvas></div>
    <div class="center dot hatch-hint" data-hint>${hintText}</div>
    ${back ? '' : guide('卵をタップして割り、名前をつけたら1戦目。登録はいりません')}
    ${back ? todayBar(date) : ''}
    ${countsForRank(date, eggNo) ? '' : `<div class="small center muted" data-extra-egg>${tr('おかわりの卵：今日の順位には入らず、賞金の pt は3分の1（今日の順位は1羽目で決まり）')}</div>`}
    ${parentsOk ? '<div data-parents></div>' : ''}
    <div data-pick-box></div>
    <div data-news></div>
    <div data-hall></div>
    <div class="center small egg-line">${tr('お金を賭けない、ドット絵のカモレース')}${back ? `<br>${tr('毎日の卵を育てて、その日のうちに未勝利から G1 へ')}<div class="muted">${tr('G1 を勝つと、最後の1戦の KAMO CUP へ')}</div>` : `<br>${tr('毎日0時に、新しい卵が届きます')}`}</div>
    ${
      fresh
        ? '' // 予想の入口は出さない（D349。予想はしまっておく。1日100人に近づいたら見なおす）
        : `<button class="album-bar" data-album><span class="dot">${px('tamago', 1)}${tr('連続')} <b>${dayCount(st.count)}</b>${st.count > 0 && !st.playedToday ? tr('（今日で続く）') : ''}</span><span class="dot ach-count" data-ach-count></span><span class="dot">${tr('カモ図鑑')} <b>${al.seen.length}</b>/${LOOK_TOTAL}</span></button>
    <div class="btns">${online ? `<button class="btn dot" data-week>${tr('今日の順位')}</button><button class="btn dot" data-shop>${tr('お店')} <span data-pt>${wallet ? `${wallet.pt} pt` : ''}</span></button>` : ''}<button class="btn dot" data-predict>${tr('予想する')}</button></div>`
    }${dateParam ? `<div class="btns">${tr('<button class="btn dot" data-next-day>別の日の卵</button>')}</div>` : ''}
    <details class="frame tips"><summary class="dot">${tr('遊び方とコツ')}</summary>
      <div class="small">${tr('毎日新しい卵。その日のうちに続けて走る。未勝利戦で勝つと上のクラスへ（1・2戦目で勝てば重賞へ）。重賞（G3・G2）で賞金をためると G1。G1 を勝つと KAMO CUP の出走権（最後の1戦）。L は4着以下3連続・重賞は2連続・未勝利は7〜9戦（成長の型で変わる）で引退。衰えきっても引退。引退のあと、読み当てと引退カード。')}</div>
      <ol class="guide"><li><b>${tr('得意な区間が長いコース')}</b>${tr('を選ぶ（読みメモの「合いそう」を見る）')}</li>
        <li>${tr('調教は、そのコースで')}<b>${tr('いちばん長い区間')}</b>${tr('が効きやすい')}</li>
        <li><b>${tr('好物')}</b>${tr('でやる気が上がる。同じエサが続くとすねる')}</li>
        <li>${tr('L からは出走表の')}<b>${tr('作戦')}</b>${tr('を見る。先行が多いと「差し」が届く')}</li>
        <li>${tr('実況と調教のようすに')}<b>${tr('性格')}</b>${tr('が出る。引退の前に当てよう')}</li></ol>
    </details>`);
  // 何回で割れるかは、その日の卵で決まる（4〜6回）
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
      // 卵を1回でもたたいた（D335。たたかずに帰ったか、割る途中でやめたかを分ける）
      if (left === taps - 1) count('egg_tap');
      hint.textContent = left === 0 ? tr('かえった！') : say[(taps - left - 1) % say.length]!;
      sfx(left === 0 ? 'hatch' : 'tap');
    },
    () => {
      const done = (): void => {
        career = newCareer(date, KEY, eggNo, eggNo === 0 ? (pendingLineage ?? undefined) : undefined);
        turnLog = [];
        rivalLog = {};
        quizLog = null;
        count('hatch');
        introScreen();
      };
      // 親の保存が終わってから、サーバーが決めた親で作る（画面とサーバーで同じカモにする。D128）。2羽目からは親がない
      if (!parentsOk) {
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
  // 初めての人のレースの見本（D335）。画面をかえると、卵といっしょに止まる
  const demoCanvas = app.querySelector<HTMLCanvasElement>('[data-demo-race]');
  if (demoCanvas) {
    const stopHatch = stop;
    const stopDemo = startDemoRace(demoCanvas, demoW);
    stop = () => {
      stopHatch();
      stopDemo();
    };
  }
  app.querySelector('[data-predict]')?.addEventListener('click', () => void predictScreen());
  app.querySelector('[data-album]')?.addEventListener('click', () => albumScreen());
  void fillTitleBar();
  if (parentsOk) {
    // 親の欄を読むところから、割れたときに待つ（読み終わる前に割れても、画面とサーバーで同じ親になる。D136）
    parentsLocked = false;
    parentsSaving = fillParents();
  }
  void showHall();
  void fillRoomPredict();
  void showNews();
  void showPickNews();
  app.querySelector('[data-week]')?.addEventListener('click', () => void weekScreen());
  app.querySelector('[data-shop]')?.addEventListener('click', () => void shopScreen());
  if (online)
    void refreshWallet().then(() => {
      const el = app.querySelector('[data-pt]');
      if (el && wallet) el.textContent = `${wallet.pt} pt`;
    });
  app.querySelector('[data-next-day]')?.addEventListener('click', () => {
    date = nextDay(date);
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

/** 卵の画面の「親を選ぶ」欄（今週の卵。自分が育てたカモから、父はオス・母はメス。はじめは前回のカモ）。選んでいる親を1行で出し、一覧は「親を変える」で開く（D308）。 */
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
  // 一覧を開いているか（D308。はじめは閉じて、選んでいる親だけを1行で出す）
  let open = false;
  const all = [...data.candidates, ...(data.studs ?? [])];
  /** 選んでいる親の1行（「父 〇〇・母 なし」）。 */
  const now = (slot: 'sire' | 'dam'): string => {
    const c = all.find((x) => x.id === sel[slot]);
    return `<span class="par-now-one">${slot === 'sire' ? tr('父') : tr('母')} ${c ? `${duck(c.look, 0, 2)}<b>${esc(c.name)}</b>` : tr('なし')}</span>`;
  };
  /** 選んでいる親の子が生まれる、の1行（D325。「父 〇〇・母 なし」だけでは、今日の卵が昨日のカモの子だと伝わらない）。 */
  const child = (): string => {
    const names = (['sire', 'dam'] as const).map((slot) => all.find((x) => x.id === sel[slot])?.name).filter((n): n is string => !!n);
    return names.length ? `<span class="par-child">${tr('{names}の子が生まれます', { names: names.map(esc).join(lang === 'en' ? ' & ' : 'と') })}</span>` : '';
  };
  const render = () => {
    const row = (slot: 'sire' | 'dam', sex: 'm' | 'f') => {
      // 父は、自分のオスのあとに種カモ（ほかの人の優勝したオス。D142）
      const list = [...data.candidates.filter((c) => c.sex === sex), ...(slot === 'sire' ? (data.studs ?? []) : [])];
      return `<div class="small dot">${slot === 'sire' ? tr('父（オス）') : tr('母（メス）')}</div><div class="par-list">${list.length ? [`<button class="chip" data-par="${slot}:" aria-pressed="${sel[slot] === null}">${tr('なし')}</button>`, ...list.map((c) => `<button class="chip par" data-par="${slot}:${c.id}" aria-pressed="${sel[slot] === c.id}">${duck(c.look, 0, 2)}<span>${esc(c.name)}${c.owner || c.note ? `<span class="tag yellow stud-tag">${tr('種カモ')}</span>` : ''}<span class="owner">${c.note ? esc(trx(c.note)) : `${c.owner ? `${esc(c.owner)}${tr('さんのカモ')}・` : ''}${jpDay(c.date)}${tr('の週')}・${esc(trx(c.head))}${c.gen >= 2 ? `・${tr('{n}代目', { n: c.gen })}` : ''}`}</span></span></button>`)].join('') : `<span class="small muted">${sex === 'm' ? tr('オスのカモをまだ育てていません') : tr('メスのカモをまだ育てていません')}</span>`}</div>`;
    };
    box.innerHTML = enPunct(`<section class="frame parents-box"><h2>${tr('親を選ぶ（血統）')}</h2>
      <div class="par-now dot" data-par-now>${now('sire')}${now('dam')}${child()}</div>
      <details class="par-more" data-par-more${open ? ' open' : ''}><summary class="btn mini dot" data-par-open>${tr('親を変える')}</summary>
      <div class="small">${tr('育てたカモを親にすると、親の得意な区間と天気を受け継ぎやすくなります（強さの合計は全員おなじ）。父には、ほかの人が育てた優勝したオス（種カモ）も選べます。名物のカモは何も受け継がず、名前と代だけ。親の得意を知っているほど、読みやすい。')}</div>
      ${row('sire', 'm')}${row('dam', 'f')}</details>
      <div class="small err" data-par-err></div></section>`);
    box.querySelector<HTMLDetailsElement>('[data-par-more]')!.addEventListener('toggle', (ev) => {
      open = (ev.currentTarget as HTMLDetailsElement).open;
    });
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
  if (inherited.length) career = { ...c0, name: inherited[0]! };
  const c = career!;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('かえった！')}</div>
    ${guide('名前をつけて「1戦目へ」。はじめの調教とエサは、おすすめで決まります')}
    <div class="intro">${duck(c.look, 0, DUCK_SCALE_HERO)}</div>
    <form data-name-form>
    <section class="frame"><h2>${tr('名前をつける')}</h2>
      <div class="name-row"><input class="f dot" data-name name="duck-name" maxlength="${DUCK_NAME_MAX}" value="${esc(c.name)}" aria-label="${tr('カモの名前')}" aria-describedby="name-rule name-err" autocomplete="off" enterkeyhint="go"><button type="button" class="btn mini" data-suggest>${tr('ほかの案')}</button></div>
      <div class="small muted" id="name-rule">${DUCK_NAME_MAX}${tr('文字まで（かな・漢字・英字）。そのままでもOK')}</div>
      <div class="err" id="name-err" data-err aria-live="polite"></div></section>
    <div class="center">
      <div class="small">${tr('見た目 #')}${String(c.look).padStart(LOOK_DIGITS, '0')}　${esc(lookLabel(c.look) || tr('ふつう'))}</div>
      <div class="small muted">${tr('見た目は1000種類（強さとは関係なし）')}</div></div>
    ${(c.kuse ?? []).length ? `<section class="frame small kuse-box"><h2>${tr('生まれつきのくせ')}</h2>${(c.kuse ?? []).map((k) => `<div>${kuseChips([k], rulesOfCareer(c))}　${esc(tr(kuseNote(k, rulesOfCareer(c))))}</div>`).join('')}<div class="muted">${tr('くせがあるぶん、得意な区間が速い（くせ1つで +1）。くせが出る場面を避けるのが腕の見せどころ')}</div></section>` : ''}
    <button type="submit" class="go dot" data-go>${tr('1戦目へ')}</button>
    </form>`);
  const input = app.querySelector<HTMLInputElement>('[data-name]')!;
  // ほかの案: 親の名前を受け継いだ案を先に、そのあとはふつうの名前
  // 名前の案は約1000（D220）。表の順だと「ポチャ丸・ポチャ太…」と似た名前が続くので、とびとびに出す。11/27 の卵からは版3の表（D326。組み合わせを減らし、ひとこと・もの・場所などを足した）
  const pool = [...inherited, ...duckNamesFor(c.date)];
  let k = Math.max(0, pool.indexOf(c.name));
  let shown = 0;
  app.querySelector('[data-suggest]')!.addEventListener('click', () => {
    shown++;
    k = shown <= inherited.length ? shown - 1 : (k + NAME_SUGGEST_STRIDE) % pool.length;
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
    if (pendingDuel) {
      const code = pendingDuel;
      pendingDuel = null;
      return void duelScreen(code);
    }
    if (beta?.mine === null && online) {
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
    void startSeasonRace();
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
 * 上のクラスへの進み具合（D112）。未勝利戦・L は「上がるには 1着で〇〇へ」（「昇級」と書くと、昇級したように読めた。D260）。重賞は G1 までの収得賞金（●●○ あと1）。
 * @param gained このレースで入った収得賞金（出さないときは null）
 */
function ptsHtml(c: Career, gained: number | null): string {
  const stage = c.stage;
  // 決まりの版3から、1・2戦目の未勝利戦は勝てば L をとばして重賞へ（D224）。そのときは「1着で重賞へ」（D275）
  const next = stage === 'maiden' && earlyStakesRules(c) && c.races.length < EARLY_STAKES_RACES ? 'junkessho' : CLASS_ORDER[classIndex(stage) + 1]!;
  if (stage === 'maiden' || stage === 'yosen')
    return `<div class="small pts-row"><span class="dot">${tr('上がるには')}</span><span>${tr('1着で {cls} へ', { cls: next === 'junkessho' && stage === 'maiden' ? tr('重賞') : tr(CLASS_LABEL[next]) })}</span></div>`;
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
  // 着順の下に、どの格のレースだったか（D219。持ち主の「どの格のレースに出ての成績なのかがわかるといい」）。KAMO CUP は SG
  const cells = c.races.map(
    (r) =>
      `<span class="sc"><span class="cell p${Math.min(r.place, STRIP_PLACE_CLASSES)} dot" title="${esc(titleWithGrade(r.stage, r.title))}">${r.place}</span><span class="sg g-${r.cup !== undefined ? 'sg' : r.stage} dot">${r.cup !== undefined ? 'SG' : tr(STRIP_GRADE[r.stage])}</span></span>`,
  );
  return `<div class="strip">${cells.join('') || tr('<span class="muted small">まだ走っていません</span>')}</div>`;
}

/** 名前の「ほかの案」で、表をとばす数（表の長さと割り切れない数。D220）。 */
const NAME_SUGGEST_STRIDE = 97;

/** 戦績の並びの、格の短い名前（D219）。 */
const STRIP_GRADE: Record<Stage, string> = { maiden: '未', yosen: 'L', junkessho: 'G3', g2: 'G2', kessho: 'G1', retired: '' };

/** 下見所の見出し（何戦目と、いまのクラス）。 */
function stageTitle(c: Career): string {
  const n = c.races.length + 1;
  // 今日の卵（D147）は戦数の上限をクラスで変えるので、見出しには出さない
  const head = `${tr('今日の')}${n}${tr('戦目')}`;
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

/** 予想オッズのしまい場所に置く数の上限。 */
const ODDS_CACHE_MAX = 32;
/** 出走表の予想オッズのしまい場所（同じ出走表なら計算しなおさない。D266。1回に数百ミリ秒かかる）。 */
const oddsCache = new Map<string, number[]>();
/**
 * 出走表の予想オッズ（コンピューターが何度も走らせた勝つ見こみから。D266）。
 * 自分のカモは、調教の前の能力で見る（D272。調教・エサ・作戦を変えてもオッズが動かないように。作戦と調子は simOdds がそろえる）。
 * @param base 自分のカモの、調教の前の能力
 */
function fieldOdds(field: Entrant[], option: RaceOption, rules: number, base: Ability): number[] {
  const view = field.map((e) => (e.isPlayer ? { ...e, ability: base } : e));
  const key = `${option.seed}:${JSON.stringify(view.map((e) => (e.isPlayer ? [e.ability] : [e.ability, e.cond, e.tactic, e.kuse, e.waza])))}`;
  const hit = oddsCache.get(key);
  if (hit) return hit;
  const odds = simOdds(view, option.course, option.weather, option.going ?? 'ryo', rules, option.seed);
  if (oddsCache.size > ODDS_CACHE_MAX) oddsCache.clear();
  oddsCache.set(key, odds);
  return odds;
}

/**
 * 下見所。出るレース・調教・エサを選んで、出走表を見てから走らせる（相手はサーバーに先に聞いておく）。
 * @param cupPick KAMO CUP の出走権があるとき、KAMO CUP に出る（cup）か、いつもの札で走る（other）か（D257）
 */
function paddock(cupPick: 'cup' | 'other' = 'cup'): void {
  const c = career!;
  const all = raceOptions(c, KEY);
  // KAMO CUP の出走権（D257）: 出る → KAMO CUP の札だけ。まだ走る → いつもの札だけ（サーバーへ送る番号は all の中の番号）
  const ticket = hasKamoCupTicket(c);
  const cupRace = ticket && cupPick === 'cup';
  const opts = ticket ? (cupRace ? all.slice(0, 1) : all.slice(1)) : all;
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
  let food: Food | null = null;
  let mood: FoodMood | null = null;
  let mot: Motivation = c.motivation;
  const lastTraining = c.races.length ? c.races[c.races.length - 1]!.training : null;
  /** 出走表の下見に使うカモ（エサでその1戦だけ変わる気質。サーバーの prepareTurn と同じ。D158）。 */
  const prepCareer = (): Career => (food ? { ...cr, ability: foodRaceEffect(cr.ability, food).ability } : cr);
  /** エサで、その1戦だけ変わる調子（D158）。 */
  const extraCond = (): number => (food ? foodRaceEffect(cr.ability, food).cond : 0);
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
  /** 「おまかせで出走」を押した（そろったら、そのまま出走する。D208）。 */
  let autoGo = false;
  /** おすすめで選ぶエサ（調教のアニメーションが終わってから選ぶ。調教とエサのようすを順に見せる。D194）。 */
  let autoFood: Food | null = null;
  /** 次に選ぶところへ画面を送る（もう見えていれば動かさない）。 */
  let lastStep: string | null = 'start';
  const nextStep = (sel: string | null) => {
    if (sel === lastStep) return;
    // 開いたときは動かさない（上の「おすすめで決める」を見せる）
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
  // 2戦目からも、はじめは「おまかせで出走」とカモだけ（D314。辛口レビューの「字の壁」で、結局おまかせを押し続ける）。レース・調教・エサの欄と説明は「自分で選ぶ」で開く（開いた人は、次からも開いたまま）
  const simple = !first && !manualPref();
  const waitText = opts.length > 1 ? tr('レース・調教・エサを選ぶと出走') : tr('調教とエサを選ぶと出走');
  // 分かっている好物ときらいなエサ（版5は、とくべつなエサの好物ときらいなエサも。D277）
  const lovedFoods = new Set(c.races.filter((x) => x.food && (Boolean(x.clues?.loveSection) || x.clues?.liked === 'love')).map((x) => x.food!));
  const dislikedFoods = new Set(c.races.filter((x) => x.food && x.clues?.liked === 'dislike').map((x) => x.food!));
  const foodStreak = (f: Food) => {
    let n = 0;
    for (let k = foodHistory.length - 1; k >= 0 && foodHistory[k] === f; k--) n++;
    return n;
  };
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${cupRace ? tr('KAMO CUP（最後の1戦）') : esc(stageTitle(c))}</div>
    ${simple ? guide('「おまかせで出走」で、そのまま走れます。レース・調教・エサを選ぶなら「自分で選ぶ」') : guide('上から順に、レース・調教・エサを選んで「出走！」。迷ったら「おまかせで出走」')}
    <div data-risk-slot>${cupRace ? '' : riskLine(c, option?.grade ?? c.stage)}</div>
    <div data-room-votes></div>
    <div class="auto-pick adv"><button class="go dot" data-auto>${tr('おまかせで出走')}</button><span class="small muted">${simple ? tr('おすすめのレース・調教・エサで、そのまま走ります') : tr('おすすめのレース・調教・エサで、そのまま走ります。自分で選ぶときは下から')}</span></div>
    ${simple ? `<div class="center manual-row"><button type="button" class="btn dot" data-manual>${tr('自分で選ぶ（レース・調教・エサ）')}</button></div>` : ''}
    ${
      first
        ? `<section class="frame first-run"><h2>${myDuck(c.look, 2)}${esc(c.name)}${tr('、はじめての出走')}</h2>
      <div class="mot-row">${tr('やる気')} <span data-mot>${motivationTag(c.motivation)}</span><span class="small muted" data-mot-note></span></div>
      <div class="first-guide">${easy ? `${tr('はじめは、おすすめの調教とエサで走ります。')}<b>${tr('出走！')}</b>${tr('を押すだけ。走りを見れば、得意なことが分かってきます')}` : `${tr('調教とエサを選んで、')}<b>${tr('出走！')}</b>　${tr('走りを見れば、得意なことが分かってきます')}`}</div></section>`
        : `<details class="frame history-fold"><summary><h2>${myDuck(c.look, 2)}${esc(c.name)}${tr('のこれまで')}<span class="fold-mark dot" aria-hidden="true"></span></h2>${c.races.length ? `<div class="small rec-line">${esc(recordLine(c, lang === 'en'))}</div>` : ''}${stripHtml(c)}</summary>
      <div class="mot-row">${tr('やる気')} <span data-mot>${motivationTag(c.motivation)}</span><span class="small muted" data-mot-note>${tr('好物・休み・勝利で上がる')}</span></div>
      <div class="waza-row" data-waza-row>${wazaRow(c)}</div>
      <div class="small muted">${lang === 'en' ? `Race ${c.races.length + 1} · Prize` : `${c.races.length + 1}レース目　賞金`} ${c.prize} pt${foodHistory.length ? `${lang === 'en' ? ' · ' : '　'}${tr('エサ：')}${foodHistory.map((f) => tr(FOOD_LABEL[f])).join(lang === 'en' ? ', ' : '・')}` : ''}${lastTraining ? `${lang === 'en' ? ' · ' : '　'}${tr('前の調教：')}${tr(TRAINING_LABEL[lastTraining])}` : ''}</div></details>`
    }
    ${first ? '' : memoHtml(memo, trust, growthNote(c, trust))}
    <section class="frame step-box adv" data-step="1"><h2><span class="stepno dot">1</span>${opts.length > 1 ? tr('出るレースを選ぶ') : tr('このレースに出ます')}</h2>
      <div class="opts-list">${opts
        .map(
          (
            o,
            i,
          ) => `<button class="race-opt" data-o="${i}" aria-pressed="${opts.length === 1}">${o.grade && classIndex(o.grade) > classIndex(c.stage) ? `<span class="tag up-tag dot">${tr('格上挑戦')}</span>` : ''}
        ${titleOf(o.grade ?? c.stage, o.title) ? `<span class="race-name dot">${esc(titleOf(o.grade ?? c.stage, o.title))}</span>` : ''}<span class="ro-head">${o.cup !== undefined ? '<span class="tag grade kessho">SG</span>' : o.grade || c.stage === 'yosen' || c.stage === 'kessho' ? `<span class="tag grade ${o.grade ?? c.stage}">${STAGE_LABEL[o.grade ?? c.stage]}</span>` : ''}<b><span class="nobr">${esc(courseLabel(o.course))}</span></b>${weatherTag(o.weather)}${goingTag(o.going)}</span>${courseBar(o.course)}${
          first
            ? ''
            : (() => {
                const fit = optionFit(memo, o);
                return `<span class="fit f${fit.mark === '？' ? 0 : MARK_CLASS[fit.mark]} dot">${tr(fit.label)}</span><span class="small muted">${esc(tr(o.course.note))}。${o.going && o.going !== 'ryo' ? `${esc(`${tr(GOING_LABEL[o.going])}${tr('：')}${tr(GOING_NOTE[o.going])}`)}。` : ''}${esc(trx(fit.why))}</span>`;
              })()
        }</button>`,
        )
        .join('')}${opts.length > 1 ? `<button type="button" class="link small o-change" data-o-change>${tr('レースを変える')}</button>` : ''}</div></section>
    <section class="frame step-box" data-step="2"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.train)}</span>${easy ? tr('調教（おすすめ）') : tr('調教（1つ選ぶ）')}</h2>
      <div class="small muted fx-legend adv">${tr(first ? '速＝今日のレースの速さ　伸＝能力の伸び　気＝やる気' : '速＝今日のレースの速さ　伸＝能力の伸び　気＝やる気　信＝信頼（読みメモが増える）')}</div>
      <div class="train adv">${(first ? (['run', 'swim', 'fly', 'rest'] as Training[]) : (['run', 'swim', 'fly', 'rest', 'fureai'] as Training[])).map((t) => `<button class="chip big" data-t="${t}" aria-pressed="false" ${option ? '' : 'disabled'}${t === 'fureai' ? ` title="${esc(trustNextText(trust))}"` : ''}>${tr(TRAINING_LABEL[t])}${t === 'fureai' ? `<span class="chip-trust" data-trust="${trust}" aria-label="${tr('信頼')} ${trust}/${TRUST_MAX}">${trustHearts(trust)}</span>` : ''}<span class="fx" data-fx></span></button>`).join('')}</div>
      ${first ? '' : `<div class="small muted adv trust-next">${px('heart', 1)} ${esc(trustNextText(trust))}</div>`}
      <div class="ok-row adv"><button type="button" class="btn yellow dot" data-t-ok hidden></button></div>
      <div class="small tag-legend adv"><span class="lg rec dot">${tr('効く')}</span>${tr('今日のレースで速くなる')}<span class="lg ex dot">${tr('読める')}</span>${tr('得意・苦手がはっきり分かる（次のレース選びに）')}</div>
      <div class="small train-hint adv" data-train-hint>${tr('レースを選ぶと、おすすめが出ます')}</div>
      <div class="mini-box hide" data-mini-train><canvas data-c-train style="width:${MINI_W * miniScale()}px;height:${MINI_H * miniScale()}px"></canvas></div>
      <div class="feel" data-feel-train></div></section>
    <section class="frame step-box" data-step="3"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.food)}</span>${tr('エサをあげる')}</h2>
      <div class="train adv">${foodChoices(c)
        .map((f) => foodChip(c, f, !!option, fxHtml(foodChipFx(f)), option?.weather))
        .join('')}</div>
      <div class="small food-fit adv" data-food-fit></div>
      <div class="ok-row adv"><button type="button" class="btn yellow dot" data-f-ok hidden></button></div>
      <div class="small adv">${rulesOfCareer(c) >= FOOD_LIKE_RULES ? tr('パンは飛びこみ・小魚は泳ぎこみ・青菜は走りこみといっしょだと、調教の伸びが大きい。好物ならやる気が上がり、きらいなエサや、同じエサが続くとすねる') : tr('パンは空・小魚は水・青菜は陸が得意なカモの好物になりやすい。同じエサが続くとすねる')}</div>
      <div class="adv">${foodNotes(c)}</div>
      <div class="mini-box hide" data-mini-food><canvas data-c-food style="width:${MINI_W * miniScale()}px;height:${MINI_H * miniScale()}px"></canvas></div>
      <div class="feel" data-feel-food></div></section>
    <div data-field></div>
     <div class="go-dock"><button class="go dot" data-start disabled>${waitText}</button></div><div class="small center err" data-go-err></div>
     <div class="center"><button class="link" data-home>${tr('今日のカモへ')}</button>${careerV2(c) && c.races.length > 0 ? `<br><button class="link small" data-retire>${tr('このカモを引退させる')}</button>` : ''}</div>`);
  app.querySelector('[data-home]')?.addEventListener('click', () => void seasonHome(), { once: true });
  // 出走前からも引退させられる（D318。結果のあとはそのまま出走前に進むので、今日のカモの画面にしかないと見つからなかった）
  app.querySelector('[data-retire]')?.addEventListener('click', () => confirmRetire(c));
  const goBtn = app.querySelector<HTMLButtonElement>('[data-start]')!;
  // かんたんな出走前（D314）: 選ぶ欄と説明をしまう。「おまかせで出走」なら、調教とエサのようすだけ見せる。「自分で選ぶ」なら全部
  if (simple) app.querySelectorAll('.adv:not(.auto-pick), .step-box, .go-dock').forEach((el) => el.classList.add('simple-hide'));
  app.querySelector('[data-manual]')?.addEventListener('click', (ev) => {
    sfx('tap');
    setManualPref(true);
    (ev.currentTarget as HTMLElement).closest('.manual-row')?.remove();
    app.querySelectorAll('.simple-hide').forEach((el) => el.classList.remove('simple-hide'));
    refresh();
  });
  app.querySelector<HTMLDetailsElement>('[data-memo]')?.addEventListener('toggle', (ev) => setMemoOpen((ev.currentTarget as HTMLDetailsElement).open));
  let fieldInfo: { field: Entrant[]; option: RaceOption; marks: string[]; odds: number[] | null; crowd: number[] | null } | null = null;
  let betLane: number | null = null;
  let trained = false;
  let fed = false;

  /** 選んだ区間の調教に、伸びが大きくなるいつものエサ（D333。版5から。なければ null）。 */
  function fitFood(t: Training | null): BaseFood | null {
    return t ? (BASE_FOODS.find((f) => foodGrow(c.date, f, t) > 1) ?? null) : null;
  }
  /** エサの札の効き目（調教を選んだあとは、区間がそろうエサに「伸↑」。D333）。 */
  function foodChipFx(f: Food): Fx {
    if (dislikedFoods.has(f)) return [['気', -1]];
    const fx = foodFx(f, lovedFoods.has(f), foodStreak(f));
    return f === fitFood(training) ? [...fx, ['伸', 1]] : fx;
  }
  /** 調教に合うエサの1行と、札の効き目を出し直す（D333。持ち主の「餌の効能が見えないよね」）。 */
  const showFoodFit = () => {
    const fit = fitFood(training);
    const line = app.querySelector('[data-food-fit]');
    if (line)
      line.innerHTML =
        training && fit
          ? enPunct(
              tr('{t}に合うエサ：{f}（調教の伸び {x}倍）', { t: tr(TRAINING_LABEL[training]), f: tr(FOOD_LABEL[fit]), x: foodGrow(c.date, fit, training) }),
            )
          : '';
    app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => {
      const html = fxHtml(foodChipFx(b.dataset.f as Food));
      let fx = b.querySelector('.fx');
      if (!fx && html) {
        fx = document.createElement('span');
        fx.className = 'fx';
        b.append(fx);
      }
      if (fx) fx.innerHTML = html;
    });
  };
  /** エサをあげたあとの、調教の伸びの1行（D333。区間の調教の日だけ）。 */
  const foodGrowLine = (f: Food): string => {
    if (!training || !trainedSection(training)) return '';
    const x = foodGrow(c.date, f, training);
    const t = tr(TRAINING_LABEL[training]);
    if (x > 1 && isBaseFood(f)) return `<br><span class="spark dot">${tr('＋ {f}と{t}がそろって、調教の伸び {x}倍', { f: tr(FOOD_LABEL[f]), t, x })}</span>`;
    if (x !== 1) return `<br><span class="spark dot${x < 1 ? ' down' : ''}">${tr(x > 1 ? '＋ 調教の伸び {x}倍' : '－ 調教の伸び {x}倍', { x })}</span>`;
    const fit = fitFood(training);
    return fit
      ? `<br><span class="small muted">${tr('{t}に合うのは{f}（調教の伸び {x}倍）', { t, f: tr(FOOD_LABEL[fit]), x: foodGrow(c.date, fit, training) })}</span>`
      : '';
  };
  /** やる気を出し直す（調教とエサが決まったら）。 */
  const showMot = () => {
    const r = motivationPrep(c.motivation, trained ? training : null, lastTraining, fed ? mood : null, fed ? food : null, c.ability);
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
    const tag = dislikedFoods.has(f)
      ? tr('きらい')
      : st >= 2
        ? `${tr('すねる')}${st >= SULK_STREAK_HIGH ? SULK_TENTHS_HIGH : SULK_TENTHS_LOW}${tr('割')}`
        : lovedFoods.has(f)
          ? tr('好物')
          : '';
    if (tag) b.dataset.tag = tag;
    b.classList.toggle('risk', st >= 2 || dislikedFoods.has(f));
    b.classList.toggle('rec', !st && lovedFoods.has(f));
  });
  const refresh = () => {
    showFoodFit();
    if (option) {
      // 調教は「今日のレースに効く」か「まだ分からない区間を読む」かを選ぶ（答えを1つにしない）
      const rec = recommendedTraining(option.course);
      // まだ調教していない区間（調教の手ごたえで、得意・苦手がいちばんはっきり分かる）
      const trainedBefore = new Set(c.races.map((x) => x.training));
      const unread = first ? [] : SECTIONS.filter((x) => !trainedBefore.has(x) && x !== rec);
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
      if (!rec) lines.push(tr('3つの区間が同じ長さ。今日の効き目はどれも同じ'));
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
    goBtn.disabled = !ready;
    // 「おまかせで出走」を押したら、そろったところで出走まで進む（D208）
    if (autoGo && ready && !goBtn.dataset.done) {
      autoGo = false;
      setTimeout(() => goBtn.click(), AUTO_GO_DELAY_MS);
    }
    const missing = [!option ? tr('レース') : '', !training ? tr('調教') : '', !food ? tr('エサ') : ''].filter(Boolean);
    goBtn.textContent = ready
      ? tr('出走！')
      : missing.length
        ? tr('{x}を選ぶと出走', { x: missing.join(lang === 'en' ? ' & ' : '・') })
        : !trained || !fed
          ? tr('調教とエサのようすを見ています…')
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
    // 出走前の見かけの種（D164）
    const pdSeed = option.seed;
    // 印は、予想オッズの低い順（D272。持ち主の「しるしとオッズが全然あってない」）。予想オッズを出さない段（未勝利戦）と版1の G1 は前のまま
    let marks = newspaperMarks(field, option.seed + MARKS_SEED_SHIFT, option.course);
    // 記者の印と予想オッズは、未勝利戦を勝ち上がってから（D248。レビューの「1戦目から倍率と印が並んで、賭けごとっぽい」。はじめの数戦は、カモと戦績だけ）
    const oddsShown = c.stage !== 'maiden';
    // 出走前の予想の欄は、版1の G1 だけ（版2は KAMO CUP（SG）を予想の画面で予想する。持ち主の「この画面で出走表の予想は要らない」。D219）
    const final = c.stage === 'kessho' && !careerV2(c);
    // 予想オッズは、どのレースの出走表にも（持ち主の「未勝利とかG2,G3とかだったら予想オッズおいてもらえるといい」。D219）
    const bets = crowdBets(marks, option.seed + CROWD_SEED_SHIFT);
    // 予想オッズは、出走表のレースを何度か走らせた勝つ見こみから（D266。持ち主の「オッズに信憑性を感じない」。前は見物人の人気の作り話）
    const odds = oddsShown ? fieldOdds(field, option, rulesOfCareer(c), c.ability) : parimutuelOdds(bets.stakes);
    if (oddsShown && !final) marks = oddsMarks(odds);
    fieldInfo = { field, option, marks, odds, crowd: final ? bets.counts : null };
    // 作戦のすすめ: おまかせのときの作戦に使う。版8からは画面に出さない（答えを言うことになり、予想ペースと数え方もずれる。D330。辛口レビュー第5回）
    const advice = tournament ? tacticAdvice(field, memo, rulesOfCareer(c)) : null;
    if (advice && autoTactic) {
      autoTactic = false;
      tactic = advice.pick;
      refresh();
      return;
    }
    app.querySelector('[data-field]')!.innerHTML = `
      <section class="frame"><h2><span class="stepno dot">${stepNo(PADDOCK_STEP.field)}</span>${tr('出走表')}　<span class="nobr">${esc(courseLabel(option.course))}</span> ${weatherTag(option.weather)}</h2>
        <table class="entries">${field
          .map(
            (e, i) => `<tr class="${e.isPlayer ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${lookDuck(e, pdSeed, field.length, 2)}</td>
          <td>${esc(e.name)}${e.isPlayer ? tr('<span class="tag yellow">あなた</span>') : ''}${e.nemesis ? `<span class="tag red">${tr('宿敵')}</span>` : ''}${e.listener ? `<span class="tag yellow" data-listener>${tr('リスナー')}</span>` : ''}${e.streamer ? `<span class="tag yellow" data-streamer>${tr('配信者')}</span>` : ''}<div class="owner">${e.isPlayer ? tr('あなたのカモ') : e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : tr('CPU のカモ')}${e.record ? `<span class="rec dot" data-rec>${recShort(e.record)}</span>` : ''}${e.record?.recent?.length ? recentHtml(e.record.recent) : ''}</div></td>
          ${tournament ? `<td class="tac dot ${isFront(e.tactic) ? 'senko' : ''}">${tr(TACTIC_LABEL[e.tactic ?? 'jizai'])}</td>` : ''}${oddsShown ? `<td class="mark dot">${markIcon(marks[i])}</td><td class="r dot">${odds[i]!.toFixed(1)}${tr('倍')}</td>` : ''}</tr>`,
          )
          .join('')}</table>
        <details class="paddock"><summary class="small dot">${tr('見かた')}</summary><div class="small muted">${oddsShown ? markLegend() : ''}${tr('持ち主のいるカモは、ほかの人が同じ段で走らせたカモ（自動マッチング）。持ち主のないカモは CPU。')}${oddsShown ? tr('予想オッズは、コンピューターがこのレースを何度も走らせた勝つ見こみに、人気のぶれを足したもの（あなたのカモは、隠れた得意を知らないものとして）。印は、予想オッズの低い順。') : tr('印と予想オッズは、未勝利戦を勝ち上がると出ます。')}</div></details></section>
      ${
        tournament
          ? `<section class="frame step-box"><h2><span class="stepno dot">5</span>${tr('作戦')}</h2>
        <div class="train tacs">${tacticsFor(rulesOfCareer(c))
          .map(
            (t) =>
              `<button class="chip big tac-btn" data-tac="${t}" aria-pressed="${t === tactic}">${tr(TACTIC_LABEL[t])}<span class="tac-plain">${tr(TACTIC_PLAIN[t])}</span></button>`,
          )
          .join('')}</div>
        <div class="small">${esc(tr(TACTIC_LABEL[tactic]))}${tr('：')}${esc(tr(TACTIC_NOTE[tactic]))}</div>
        ${paceHintHtml(field, rulesOfCareer(c), option.course)}
        ${advice && rulesOfCareer(c) < PACE_RULES ? `<div class="small train-hint">${px('kuma', 1)}${esc(trx(advice.text))}${advice.pick !== tactic ? ` <button type="button" class="link small" data-tac-advice="${advice.pick}">${tr('「{t}」にする', { t: tr(TACTIC_LABEL[advice.pick]) })}</button>` : ''}</div>` : ''}</section>`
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
    // 選んだ作戦がクマのおすすめとちがうとき、おすすめにするボタン（D260。レビューの「クマの助言と選んだ作戦がちがう」）
    app.querySelector<HTMLButtonElement>('[data-tac-advice]')?.addEventListener('click', (ev) => {
      tactic = (ev.currentTarget as HTMLButtonElement).dataset.tacAdvice as Tactic;
      refresh();
    });
  };

  // みんなで予想（D244）: 配信者なら、リスナーの予想の人数
  void fillRoomVotes();
  // レースを変える（D219）: 調教・エサのあとでも、出走を押すまでは選び直せる（出走表は選んだレースで描き直す）
  app.querySelector('[data-o-change]')?.addEventListener('click', (ev) => {
    (ev.currentTarget as HTMLElement).closest('section')?.classList.add('reopen');
    // エサを決めたあとは、そのエサを出せない天気のレースには変えられない（はちみつ湯は雨・氷のかけらは晴れ。D242）
    if (food) {
      const f = food;
      app.querySelectorAll<HTMLButtonElement>('[data-o]').forEach((x) => (x.disabled = !foodAvailable(c, f, opts[Number(x.dataset.o)]?.weather)));
    }
  });
  app.querySelectorAll<HTMLButtonElement>('[data-o]').forEach((b) =>
    b.addEventListener('click', () => {
      b.closest('section')?.classList.remove('reopen');
      option = opts[Number(b.dataset.o)]!;
      // 引退の予告は、選んだレースの格で出し直す（格上のレースは、4着以下の続きに数えない。D245）
      const slot = app.querySelector('[data-risk-slot]');
      if (slot && !cupRace) slot.innerHTML = riskLine(c, option.grade ?? c.stage);
      app.querySelectorAll('[data-o]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
      if (!training) app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((x) => (x.disabled = false));
      // 天気しだいのエサ（はちみつ湯・氷のかけら。D242）は、選んだレースの天気で押せるかが変わる
      if (!food)
        app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((x) => {
          const locked = !foodAvailable(c, x.dataset.f as Food, option?.weather);
          x.dataset.locked = locked ? '1' : '';
          x.disabled = locked;
        });
      refresh();
    }),
  );
  /** おまかせ・はじめての1戦目（選ぶ札をそのまま決める。D219）。 */
  let autoMode = false;
  /** 選んだが、まだ決めていない調教とエサ（D219）。 */
  let pickT: HTMLButtonElement | null = null;
  let pickF: HTMLButtonElement | null = null;
  /** 調教の札を押した: 選ぶだけ（「〇〇で決める」で決まる。間違えて押しても選び直せる。D219）。おまかせは、そのまま決める。 */
  const pickTraining = (b: HTMLButtonElement) => {
    if (training) return;
    if (autoMode) {
      commitTraining(b);
      return;
    }
    pickT = b;
    app.querySelectorAll('[data-t]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const ok = app.querySelector<HTMLButtonElement>('[data-t-ok]')!;
    ok.textContent = tr('「{x}」で決める', { x: tr(TRAINING_LABEL[b.dataset.t as Training]) });
    ok.hidden = false;
  };
  /** エサの札を押した: 選ぶだけ（調教と同じ。D219）。 */
  const pickFood = (b: HTMLButtonElement) => {
    if (food) return;
    if (autoMode) {
      commitFood(b);
      return;
    }
    pickF = b;
    app.querySelectorAll('[data-f]').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    const ok = app.querySelector<HTMLButtonElement>('[data-f-ok]')!;
    ok.textContent = tr('「{x}」で決める', { x: tr(FOOD_LABEL[b.dataset.f as Food]) });
    ok.hidden = false;
  };
  app.querySelector<HTMLButtonElement>('[data-t-ok]')!.addEventListener('click', (ev) => {
    if (!pickT) return;
    (ev.currentTarget as HTMLButtonElement).hidden = true;
    commitTraining(pickT);
  });
  app.querySelector<HTMLButtonElement>('[data-f-ok]')!.addEventListener('click', (ev) => {
    if (!pickF) return;
    (ev.currentTarget as HTMLButtonElement).hidden = true;
    commitFood(pickF);
  });
  app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => b.addEventListener('click', () => pickTraining(b)));
  app.querySelectorAll<HTMLButtonElement>('[data-f]').forEach((b) => b.addEventListener('click', () => pickFood(b)));
  /** 調教を決める（1回だけ。選び直しで手ごたえを何度も見られないようにする）。 */
  function commitTraining(b: HTMLButtonElement): void {
    if (training) return;
    const t = b.dataset.t as Training;
    training = t;
    const auto = app.querySelector<HTMLButtonElement>('[data-auto]');
    // 自分で選びはじめたら、おまかせは使わない。灰色のボタンだけだと壊れて見えるので、文で知らせる（D259）
    if (auto && !auto.disabled) {
      auto.disabled = true;
      auto.textContent = tr('自分で選んで出走します');
    }
    app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((x) => {
      x.setAttribute('aria-pressed', String(x === b));
      x.disabled = x !== b;
    });
    const feelEl = app.querySelector<HTMLElement>('[data-feel-train]')!;
    app.querySelector<HTMLElement>('[data-mini-train]')!.classList.remove('hide');
    playMini(app.querySelector('[data-c-train]')!, { type: 'train', t }, myLook(c.look), COLORS, () => {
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
        `<span class="feel-mark stars dot m${MARK_CLASS[f.mark]}">${t === 'rest' ? 'zzz' : t === 'fureai' ? px('heart', 2) : stars}</span><span>${esc(trx(f.text))}${sec ? `<br><span class="spark dot">＋ ${tr(SECTION_LABEL[sec])}${tr('が少し身についた')}</span>${weakHint(c, f.mark)}` : t === 'fureai' ? `<br>${trustUpText(trust)}` : ''}${th ? `<br><span class="peek">${tr('性格のかけら：')}${esc(trx(th.text))}</span>` : ''}</span>`,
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
              : `<div class="kotsu"><span class="dot">${tr('わざを覚えかけ！')}</span> <b>${name}</b> <span class="kotsu-pips">${kotsuPips(ks.kotsu.count)}</span><div class="small muted">${tr('同じ調教でもう一度つかむと覚える')}</div></div>`,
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
  }
  /** エサを決める（1回だけ）。 */
  function commitFood(b: HTMLButtonElement): void {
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
    playMini(app.querySelector('[data-c-food]')!, { type: 'food', f, mood: r.mood }, myLook(c.look), COLORS, () => {
      const mark = r.mood === 'love' ? px('heart', HEART_SCALE) : r.mood === 'sulk' ? '×' : '○';
      const effect = r.mood === 'love' ? tr('＋ やる気が上がった') : r.mood === 'sulk' ? tr('－ やる気が下がった') : tr('おなかいっぱい');
      feelEl.innerHTML = enPunct(
        `<span class="feel-mark dot m${MOOD_CLASS[r.mood]}">${mark}</span><span>${esc(trx(r.text))}<br><span class="spark dot ${r.mood === 'sulk' ? 'down' : ''}">${effect}</span>${foodGrowLine(f)}</span>`,
      );
      fed = true;
      sfx(r.mood === 'sulk' ? 'sulk' : 'eat');
      showMot();
      refresh();
    });
    refresh();
  }
  // おすすめで決める（D137）: ヒントの札のとおりに、レース（合いそうがいちばん高い）→ 調教（効く）→ エサ（好物。分からなければ、いちばん長い区間に合うエサ。すねるものはさける）→ 作戦（目安）を選ぶ
  /** おすすめで決める（ボタンと、はじめての人の1戦目の両方から呼ぶ）。 */
  const autoPick = () => {
    if (training || food) return;
    autoMode = true;
    const btn = app.querySelector<HTMLButtonElement>('[data-auto]');
    if (btn) btn.disabled = true;
    if (!option) {
      const rank = (k: number) => {
        const m = first ? '' : optionFit(memo, opts[k]!).mark;
        return FIT_RANK[m] ?? 1;
      };
      let best = 0;
      for (let k = 1; k < opts.length; k++) if (rank(k) > rank(best)) best = k;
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
    autoGo = true;
    // かんたんな出走前（D314）: 調教とエサのようす（手ごたえ）は見せる。選ぶ札と説明はしまったまま
    app.querySelector('.manual-row')?.remove();
    app.querySelectorAll('.step-box.simple-hide, .go-dock.simple-hide').forEach((el) => el.classList.remove('simple-hide'));
    app.querySelectorAll('.step-box .adv').forEach((el) => el.classList.add('simple-hide'));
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
      option: all.indexOf(o),
      training,
      food,
      ...(tournament ? { tactic } : {}),
      ...(match ? { match: match.id } : {}),
    };
    if (match) rivalLog[String(match.id)] = match.rivals;
    if (c.races.length === 1) count('race2');
    // 今日の卵: サーバーが同じ手順で再現して残す（通信できないときは走らない）
    const err = await seasonPost('/api/kamo/season/turn', { week: c.date, name: c.name, turn: choice });
    if (err) {
      app.querySelector('[data-go-err]')!.textContent = err;
      delete goBtn.dataset.done;
      return;
    }
    saveAlbum(addDay(loadAlbum(), season?.today ?? date));
    const out = playTurn(c, KEY, choice, true, match?.rivals ?? []);
    turnLog.push(choice);
    raceScreen(out.prep.field, out.result, {
      outcome: out,
      ...(o.going ? { going: o.going } : {}),
      // KAMO CUP（D227）は、格をつけずに「KAMO CUP」
      title: o.cup !== undefined ? 'KAMO CUP' : titleOf(o.grade ?? c.stage, o.title) ? titleWithGrade(o.grade ?? c.stage, o.title) : stageTitle(c),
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
        <td>${e.isPlayer ? duck(myLook(e.look), e.lane, 2) : `<span class="shadow">${duck(0, e.lane, 2)}</span>`}</td>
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
        `<td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td><td>${esc(e.name)}${e.nemesis ? `<span class="tag red">${tr('宿敵')}</span>` : ''}${e.listener ? `<span class="tag yellow" data-listener>${tr('リスナー')}</span>` : ''}${e.streamer ? `<span class="tag yellow" data-streamer>${tr('配信者')}</span>` : ''}<div class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : tr('CPU のカモ')}</div></td>`,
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
    const c = courseOf(p.courseId);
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
  const senko = field.filter((x) => isFront(x.tactic)).length;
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
const TACTIC_PLAIN: Record<Tactic, string> = {
  oonige: 'はじめから飛ばす',
  nige: '先頭で逃げる',
  senko: '前の方で粘る',
  jizai: 'おまかせ',
  sashi: '後ろから追いこむ',
  oikomi: '最後方から一気',
};

/** 記者の予想の印のドット絵（D175。フォントの ◎○▲△ はなめらかな線で、ドットの画面で浮くので、9×9 の絵にする）。 */
const MARK_SPRITE: Record<string, string> = { '◎': 'mark-honmei', '○': 'mark-taiko', '▲': 'mark-tanana', '△': 'mark-renka' };
/** 印をドット絵で出す（絵のない印は文字のまま）。 */
const markIcon = (m: string | undefined): string => (m && MARK_SPRITE[m] ? px(MARK_SPRITE[m], 2, { title: m }) : (m ?? ''));

/** 出走表の印の意味（1行）。 */
function markLegend(): string {
  const item = (m: string, w: string) => `<span class="ml">${markIcon(m)}${tr(w)}</span>`;
  return `<span class="mark-legend">${tr('予想の印：')}${item('◎', 'いちばん強そう')}${item('○', '2番手')}${item('▲', '3番手')}${item('△', '穴')}</span><br>`;
}

/** 自動の見回り（検索エンジン・広告の審査・SNS のリンクの下見など）の名前。 */
// 語の切れ目で見る（D275。「Cubot」のような端末の名前を外さないように。「preview」は人のブラウザにも入るので外した）
const BOT_UA = /bot\/|bot;|\bbot\b|crawl|spider|slurp|mediapartners|lighthouse|facebookexternalhit|embedly|inspectiontool|googleother/i;

/** 「開いた」を送った日（日本時間）。開いたまま日をまたいで戻ってきたら、その日の「開いた」も送る（D275）。 */
let openedOn = '';

/** 開いたまま日をまたいで画面に戻ってきたら、その日の「開いた」を送る（次の日も来た を取りこぼさないように。D275）。 */
function watchDayChange(): void {
  const again = () => {
    if (document.visibilityState !== 'visible' || !openedOn) return;
    const today = new Date(Date.now() + JST_OFFSET_MS).toISOString().slice(0, ISO_DATE_LEN);
    if (today === openedOn) return;
    openedOn = today;
    count('open');
  };
  document.addEventListener('visibilitychange', again);
  window.addEventListener('pageshow', again);
}

/**
 * どこでやめているかを数える出来事を送る（D099。返事は待たない。送れなくても遊びは止めない）。
 * 1人1日1回だけ数えるので、何度呼んでもよい。
 */
function count(
  name:
    | 'open'
    | 'land'
    | 'land_play'
    | 'hatch'
    | 'race1'
    | 'race2'
    | 'retire'
    | 'share'
    | 'final_pick'
    | 'duel_run'
    | 'egg_view'
    | 'egg_tap'
    | SourceKind
    | ViaKind,
): void {
  // 検索エンジンなどの自動の見回りは数えない（D270。人の数を見たいので）
  if (BOT_UA.test(navigator.userAgent)) return;
  // 自動操作のブラウザ（navigator.webdriver）も数えない（D303。画面の見えない自動のブラウザが、ブラウザのふりをして画面を動かし、人として数えに入っていた）
  if (navigator.webdriver) return;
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

/** 信頼で次に読めるようになるもの（「ふれあう」の札の説明。D196・D226）。 */
function trustNextText(trust: number): string {
  const next = TRUST_UNLOCK.find((u) => u.at > trust);
  return next ? `${tr('信頼（ふれあうで上がる）：次は「')}${tr(next.what)}${tr('」が読める')}` : tr('信頼はいちばん上。メモが全部読める');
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
 * trust（信頼）で、印や性格が見えるようになる（D196）。
 */
function memoHtml(memo: Memo, trust: number, growth = ''): string {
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
  const knownW = ws.filter((w) => memo.weather[w].grade !== '？');
  const unknown = [
    ...ws.filter((w) => !knownW.includes(w)).map((w) => tr(WEATHER_LABEL[w])),
    ...STATS.filter((s) => !knownStats.includes(s)).map((s) => tr(STAT_NAME[s])),
    ...(memo.traits.length ? [] : [tr('性格')]),
  ];
  // たたんだときの1行（区間と、分かった天気の印だけ）。レースの「合いそう」にも同じ読みが出ているので、はじめはたたんでおく（D138）
  // 信頼が足りなくて区間が「？」のままのときは、たたんでいても理由を出す（D262。レビューの「何戦しても？のまま」）
  const word = (g: Grade) => (g === '◎' ? tr('得意') : g === '○' ? tr('ふつう') : g === '△' ? tr('苦手') : '？');
  const mini = [
    ...SECTIONS.map((s) => `${tr(SECTION_LABEL[s])} ${word(memo.sections[s].grade)}`),
    ...knownW.map((w) => `${tr(WEATHER_LABEL[w])} ${word(memo.weather[w].grade)}`),
  ].join(lang === 'en' ? ', ' : '・');
  return `<details class="frame memo memo-fold" data-memo ${memoOpen() ? 'open' : ''}><summary><h2>${tr('読みメモ')}<span class="fold-mark dot" aria-hidden="true"></span></h2><div class="small memo-mini">${esc(mini)}</div>${trust < TRUST_FOR.sections ? `<div class="small memo-hint">${tr('区間の得意・苦手は、調教の「ふれあう」で信頼を上げると読めます')}</div>` : ''}</summary>
    <div class="small muted memo-lead">${tr('見えた手がかりから自動で書きます')}</div>
    ${growth}
    <div class="memo-row">${SECTIONS.map((s) => `<span class="memo-cell"><span class="dot">${tr(SECTION_LABEL[s])}</span>${gradeHtml(memo.sections[s].grade)}</span>`).join('')}${knownW.map((w) => `<span class="memo-cell"><span class="dot">${tr(WEATHER_LABEL[w])}</span>${gradeHtml(memo.weather[w].grade)}</span>`).join('')}</div>
    ${statsRow}${traitsRow}
    ${unknown.length ? `<div class="small memo-unknown">${tr('まだ分からない：')}${unknown.join(lang === 'en' ? ', ' : '・')}${tr('（走って、ふれあうと見えてきます）')}</div>` : ''}
    ${notes.length ? `<details class="memo-more"><summary class="small">${tr('手がかりをくわしく見る')}</summary><ul class="memo-notes">${notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></details>` : ''}</details>`;
}

/** 前に図鑑を見たときの、出会ったカモの数（端末に覚える。D262）。 */
function albumViewed(): number {
  try {
    const n = Number(localStorage.getItem('kamo_album_viewed') ?? '');
    return Number.isInteger(n) && n >= 0 ? n : 0;
  } catch {
    return 0;
  }
}

/** 図鑑を見たときの、出会ったカモの数を覚える。 */
function setAlbumViewed(n: number): void {
  remember('kamo_album_viewed', String(n));
}

/** 読みメモをひらいておくか（一度ひらいた人は、次からもひらいたまま。はじめはたたむ。D138）。 */
function memoOpen(): boolean {
  try {
    return localStorage.getItem('kamo_memo_open') === '1';
  } catch {
    return false;
  }
}
/** 出走前で「自分で選ぶ」を開いた人か（D314。端末に覚える。覚えられなければ、かんたんなまま）。 */
function manualPref(): boolean {
  try {
    return localStorage.getItem('kamo_paddock_manual') === '1';
  } catch {
    return false;
  }
}
/** 出走前で「自分で選ぶ」を開いたことを端末に覚える（次の出走前からも開いたまま）。 */
function setManualPref(on: boolean): void {
  remember('kamo_paddock_manual', on ? '1' : '0');
}
/** 読みメモを開いておくかを端末に覚える。 */
function setMemoOpen(open: boolean): void {
  remember('kamo_memo_open', open ? '1' : '0');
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
  /** 当てたときに的中カードを作れる予想（夜の予想レースは race が main。毎時の予想レースは予想の帳面の番号。D227）。 */
  hitOf?: { date: string; race: string };
  /** 当たりの払い戻しのもと（pt。既定は夜の100pt。毎時の予想レースは20pt。D217）。 */
  betBase?: number;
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
      <div class="hud-title dot">${esc(rc.title)}　<span class="nobr">${esc(courseLabel(rc.course))}</span> ${weatherTag(rc.weather)}</div>
      ${courseBar(rc.course, true)}
      <div class="order" data-order></div>
    </div>
    <div class="race-wrap"><canvas data-canvas style="width:${width * scale}px;height:${VIEW_H * scale}px"></canvas>
      <div class="photo dot hide" data-photo>${tr('写真判定')}</div><div class="cut-in dot hide" data-cut></div><div class="ahead dot hide" data-ahead aria-live="off"></div></div>
    ${guide('レースを見よう。下は実況。「結果へ」でとばせます')}
    <div class="talk" data-talk role="log" aria-label="${tr('実況')}" tabindex="0"></div>
    <div class="btns"><button class="btn dot" data-speed>${fast ? tr('ふつうの速さ') : tr('2倍で見る')}</button><button class="btn dot" data-skip>${tr('結果へ')}</button></div>`,
    'race',
  );
  const talk = app.querySelector<HTMLElement>('[data-talk]')!;
  const orderEl = app.querySelector<HTMLElement>('[data-order]')!;
  const marker = app.querySelector<HTMLElement>('[data-marker]')!;
  // 実況は、1行ずつ間をあけて出す（D330。持ち主の「実況の発言が流れすぎてる」）。古くなった大事でない行は捨てる
  // 出した行は消さずに上へ積み、欄の中でさかのぼって読める（D332。前は3行で消えて、読む前に流れていた）
  let talkQ: TalkQueue = { wait: [], lastAt: -Infinity };
  const talkTimer = window.setInterval(() => {
    const n = nextTalk(talkQ, performance.now());
    talkQ = n.q;
    if (!n.show) return;
    talk.insertAdjacentHTML('afterbegin', n.show.html);
    sfx(n.show.trip ? 'trip' : 'talk');
  }, TALK_TICK_MS);
  let left = false;
  const done = () => {
    if (left) return;
    left = true;
    window.clearInterval(talkTimer);
    if (rc.onDone) rc.onDone();
    else resultScreen(field, result, rc);
  };
  const play = playRace({
    canvas: app.querySelector('[data-canvas]')!,
    // 絵だけ、自分のカモを着せ替える（D214。結果の計算は field のまま）
    field: field.map((e) => (e.isPlayer ? { ...e, look: myLook(e.look) } : e)),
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
      marker.style.left = `${Math.min(100, (leaderPos / courseLen(rc.course)) * 100)}%`;
    },
    // 先頭が画面の外（右）にいるときの知らせ（D237）
    onAhead: (a) => {
      const el = app.querySelector<HTMLElement>('[data-ahead]');
      if (!el) return;
      el.classList.toggle('hide', !a);
      if (a) el.innerHTML = `${tr('先頭')} ${laneChip(field[a.lead]!.lane)} ${a.meters}m ${tr('先')} →`;
    },
    onEvent: (e) => {
      const mine = e.i !== undefined && field[e.i]?.isPlayer === true;
      // ハプニングの実況は、赤い札をつけて目立たせる（D198）。大事な行（スタート・自分のカモ・ハプニング）は捨てない（D330）
      talkQ = pushTalk(
        talkQ,
        {
          html: `<div class="line${e.hap ? ' hap' : ''}">${px(e.who, 2, { flip: e.who === 'kitsune' })}<span>${e.hap ? `<span class="hap-tag dot">${tr('ハプニング')}</span>` : ''}${esc(trx(e.text))}</span></div>`,
          key: e.tick === 0 || mine || e.hap !== undefined,
          // 自分のカモが転んだら「ずっこけ」の音（D198）。ほかの実況は短い文字送りの音
          trip: e.hap === 'trip' && mine,
        },
        performance.now(),
      );
    },
    onPhoto: (on) => app.querySelector('[data-photo]')?.classList.toggle('hide', !on),
    // 見せ場のカットイン（D229。大逆転・KAMO CUP 優勝。配信で切り抜きたくなる瞬間）
    onGoal: () => {
      const hl = raceHighlight(
        result,
        field.findIndex((x) => x.isPlayer),
        rc.title === 'KAMO CUP',
      );
      const cut = app.querySelector<HTMLElement>('[data-cut]');
      if (!hl || !cut) return;
      cut.textContent = hl === 'kamocup' ? tr('KAMO CUP 優勝！') : tr('大逆転！');
      cut.dataset.cut = hl;
      cut.classList.remove('hide');
      sfx('levelup');
      window.setTimeout(() => cut.classList.add('hide'), CUT_IN_MS);
    },
    onEnd: () => {
      const meIdx = field.findIndex((x) => x.isPlayer);
      sfx(meIdx >= 0 && result.order[0] === meIdx ? 'win' : 'finish');
      setTimeout(done, RACE_END_PAUSE_MS);
    },
  });
  stop = () => {
    window.clearInterval(talkTimer);
    play.stop();
  };
  sfx('start');
  app.querySelector('[data-speed]')!.addEventListener('click', (ev) => {
    fast = !fast;
    (ev.target as HTMLElement).textContent = fast ? tr('ふつうの速さ') : tr('2倍で見る');
  });
  app.querySelector('[data-skip]')!.addEventListener('click', done);
}

// ---------------------------------------------------------------- 結果

function resultScreen(field: Entrant[], result: RaceResult, rc: RaceCtx): void {
  if (rc.outcome?.career.races.length === 1) count('race1'); // 走ったあとのカモで見る（D343。前はレース前のカモを見て、2戦目の結果まで数えていなかった）
  const me = field.findIndex((e) => e.isPlayer);
  const place = me >= 0 ? result.order.indexOf(me) + 1 : 0;
  // 列はコースの順（D255。前は、いつも陸・水・空の順だった）
  const kinds = sectionOrder(rc.course);
  const best = kinds.map((s) => Math.min(...result.table.map((x) => x[SECTIONS.indexOf(s)]!)));
  const rows = result.order.map((i, k) => {
    const e = field[i]!;
    return `<tr class="${e.isPlayer ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${laneChip(e.lane)}</td><td>${esc(e.name)}</td>${kinds
      .map((s, j) => {
        const v = result.table[i]![SECTIONS.indexOf(s)]!;
        return `<td class="r dot ${v === best[j] ? 'best' : ''}">${v.toFixed(1)}</td>`;
      })
      .join('')}<td class="r dot total">${kinds.reduce((a, s) => a + result.table[i]![SECTIONS.indexOf(s)]!, 0).toFixed(1)}</td></tr>`;
  });
  let betText = '';
  if (rc.odds && rc.crowd) {
    const winIdx = result.order[0]!;
    const winner = field[winIdx]!;
    const losers = rc.crowd.reduce((a, b) => a + b, 0) - rc.crowd[winIdx]!;
    const meCrowd = me >= 0 ? rc.crowd[me]! : 0;
    betText = `<section class="frame"><h2>${tr('予想の結果')}</h2><div class="small">
      ${rc.bet === null ? tr('予想はしませんでした。') : rc.bet === winner.lane ? `<b class="hit">${tr('的中！')}</b> ${winner.lane}${tr('番に')}${rc.betBase ?? CUP_PICK_PT}pt → ${pickPayout(rc.betBase ?? CUP_PICK_PT, rc.odds[winIdx]!)}pt${rc.hitOf && online ? `<br><button class="btn yellow dot hit-btn" data-hitcard>${tr('的中カードをシェア')}</button>` : ''}` : `${tr('はずれ（')}${rc.bet}${tr('番）。')}`}<br>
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
  // このレース（G1 の勝ち）で KAMO CUP の出走権を獲得した（D227）
  const ticketNow = !demo && !!rc.outcome && hasKamoCupTicket(rc.outcome.career) && !hasKamoCupTicket(c);
  // このレースで引退が決まった（D218。開き直して初めて分かる、とならないように、結果の画面で理由といっしょに知らせる）
  const retiredNow = !demo && rc.outcome?.career.stage === 'retired';
  const retNote = retiredNow && !champ ? retireNote(rc.outcome!.career) : '';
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
      // 図鑑は生まれつきの見た目で数える（ほかの人のカモは、かぶりものをかぶった番号で走る。D217）
      field.map((e) => bornLook(e.look)),
    );
    saveAlbum(album);
    if (fresh.length) albumLine = `<div class="small album-new">${tr('カモ図鑑 +')}${fresh.length}（${album.seen.length}/${LOOK_TOTAL}）</div>`;
  }
  // このレースで覚えたわざ
  const learned = rc.outcome?.career.races[rc.outcome.career.races.length - 1]?.learned ?? [];
  // このレースで直ったくせ（D236）
  const cured = rc.outcome?.career.races[rc.outcome.career.races.length - 1]?.cured ?? [];
  const curedLine = cured.length
    ? `<div class="waza-new" data-cured><span class="dot">${tr('くせが直った！')}</span>${cured.map((k) => `<div class="small"><b>${esc(tr(KUSE_NAME[k]))}</b>　${tr(CURED_TEXT[k])}</div>`).join('')}</div>`
    : '';
  // 会心の調教（D294）: このレースの調教で、大きく伸びた
  const boostRec = rc.outcome?.career.races[rc.outcome.career.races.length - 1];
  const boostLine = boostRec?.boost
    ? `<div class="waza-new" data-boost><span class="dot">${tr('会心の調教！')}</span><div class="small">${tr('{t}で、いつもよりぐんと伸びた', { t: tr(TRAINING_LABEL[boostRec.training]) })}</div></div>`
    : '';
  if (boostRec?.boost) sfx('levelup');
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
  const senkoN = field.filter((e) => isFront(e.tactic)).length;
  // 版8（D327）: 走ったレースのペース
  const paceNow = result.pace;
  // 版8（D327）: 自分のカモのスタミナのふりかえり（ばてた・前が壁で脚を余した・脚を余した・使いきった）
  const staminaText = paceNow && me >= 0 ? staminaReview(result.staminaLeft?.[me] ?? 0, result.spentAt?.[me] ?? -1, place, (result.walled?.[me] ?? 0) > 0) : '';
  const staminaLine = staminaText ? `${tr('。')}${tr(staminaText)}` : '';
  // 決め手の1行（D315。辛口レビューの「選んだことが効いたのか、負けた理由が見えない」）。着順のすぐ下に出す
  const keyLine = demo ? '' : raceKeyLine(result, me, rc.course, rc.training, field.length, place);
  const keyHtml = keyLine
    ? `<div class="key-line" data-key-line>${keyLine
        .split('。')
        .map((x) => esc(trx(x)))
        .join(lang === 'en' ? '. ' : '。')}</div>`
    : '';
  const sixTactics = c !== null && tacticsFor(rulesOfCareer(c)).length > TACTICS.length;
  const extraReview = [
    ...(rc.tactic
      ? [
          paceNow
            ? `${tr('作戦は「')}${tr(TACTIC_LABEL[rc.tactic])}${tr('」。ペースは「{p}」。{r}', { p: tr(PACE_LABEL[paceNow]), r: tr(PACE_REVIEW[paceNow]) })}${staminaLine}`
            : `${tr('作戦は「')}${tr(TACTIC_LABEL[rc.tactic])}${sixTactics ? tr('」。このレースの前に行くカモは') : tr('」。このレースの先行は')}${senkoN}${tr('羽')}${senkoN >= SENKO_CROWD ? tr('（前が競り合ってばてやすい）') : ''}`,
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
    ${retiredNow ? guide('着順と、走りの手がかり（ふりかえり）。このカモは、このレースで引退です') : guide('着順と、走りの手がかり（ふりかえり）。「次へ」で次のレースへ')}
    ${
      demo
        ? ''
        : `<div class="result-hero"><span class="hop-${happy ? 'up' : 'down'}">${myDuck(c.look, DUCK_SCALE_CARD, happy ? 'joy' : place >= SAD_PLACE ? 'sad' : 'run1')}</span>
      <div><div class="badge dot ${happy ? '' : 'gray'}">${place}${tr('着')}</div>
        <div class="dot hero-line${champ ? ' champ' : ''}">${champ ? `${trx(careerHead(rc.outcome!.career))}${lang === 'en' ? '!' : '！'}` : happy ? (up ? (rc.outcome!.career.stage === 'retired' ? `${tr(CLASS_LABEL[CLASS_ORDER[rc.outcome!.career.peak ?? 0]!])}${tr('に届いた！（今日はここまで）')}` : `${tr(CLASS_LABEL[CLASS_ORDER[rc.outcome!.career.peak ?? 0]!])}${tr('へ昇級！')}`) : ticketNow ? tr('KAMO CUP の出走権を獲得！') : tr('やったー！')) : `${tr('1着まで あと')} ${gap.toFixed(1)}${tr('秒')}`}</div>
        ${keyHtml}${retNote ? `<div class="retire-note" data-retire-note>${tr(retNote)}</div>` : ''}${ptsLine}${beat > 0 ? `<div class="small">${tr('ほかの人のカモに')} <b class="hit">${beat}${tr('羽')}</b> ${tr('勝った')}</div>` : ''}${nemesisLine}${boostLine}${learnedLine}${curedLine}${albumLine}
        ${retiredNow ? '' : `<div class="mot-row">${tr('やる気')} ${motivationTag(after.m)}${after.m !== before ? `<span class="mot-change ${after.m > before ? 'up' : 'down'} dot">${after.m > before ? 'UP!' : '↓'}</span>` : ''}</div>${after.note ? `<div class="small mot-note">${esc(tr(after.note))}</div>` : ''}`}</div></div>`
    }
    ${demo ? betText : ''}
    ${!demo ? `<section class="frame review"><h2>${px('kuma', 2)}${tr('ふりかえり')} <span class="small muted">${tr('→ 読みメモへ')}</span></h2>${[...raceReview(field, result, me, rc.course, rc.weather, rc.training), ...extraReview].map((l) => `<div class="small">・${esc(trx(l))}</div>`).join('') || tr('<div class="small">目立った区間はなし。別のコースや天気も試そう</div>')}</section>` : ''}
    <details class="frame splits-box" ${demo ? 'open' : ''}><summary class="dot">${tr('着順と区間タイム（秒）')}　<span class="nobr">${esc(courseLabel(rc.course))}</span> ${weatherTag(rc.weather)}</summary>
      <table class="final splits"><tr><td></td><td></td><td></td>${kinds.map((s) => `<td class="r dot">${tr(SECTION_LABEL[s])}</td>`).join('')}<td class="r dot total">${tr('合計')}</td></tr>${rows.join('')}</table>
      <div class="small muted">${tr('黄色は区間でいちばん速かったカモ')}</div></details>
    ${demo ? '' : betText}
    <div class="go-dock"><button class="go dot" data-next>${demo ? tr('卵にもどる') : retiredNow ? tr('読み当てと引退カードへ') : tr('次へ')}</button></div>`);
  // 1戦ごとの賞金が手もちの pt に入っている（D210）。上の帯を読みなおして、増えた分を見せる
  if (online && !demo) void refreshWallet();
  app.querySelector('[data-next]')!.addEventListener('click', (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    if (btn.dataset.done) return;
    btn.dataset.done = '1';
    if (demo || !rc.outcome) return void goHome();
    career = rc.outcome.career;
    // 引退したら、読み当ての前に引退の場面（D238。いきなり読み当てにしない）
    if (career.stage === 'retired') farewellScreen(() => quizScreen(rc.crowd && me >= 0 ? rc.crowd[me]! : null, place));
    else if (career.stage !== c.stage) stageScreen(c.stage, place, rc.motivation ?? c.motivation);
    else void nextRace();
  });
}

/** 勝ち上がり・負けの合間の画面。 */
function stageScreen(prev: string, place: number, before: Motivation): void {
  const c = career!;
  // 早く重賞に上がったカモが、試しの戦で勝てずに L へ下がった（D224）
  const down = c.stage !== 'retired' && prev !== 'retired' && classIndex(c.stage) < classIndex(prev as Stage);
  const up = c.stage !== prev && !down;
  const trialNote =
    up && nextIsStakesTrial(c)
      ? `<br>${tr('{n}戦目までに重賞で1つ勝てないと、次から L に下がります（それまでは、負けが続いても引退しません）', { n: STAKES_TRIAL_LAST })}`
      : '';
  const motLine =
    c.motivation !== before
      ? `<div class="mot-row center">${tr('やる気')} ${motivationTag(before)} → ${motivationTag(c.motivation)}</div><div class="small center">${c.motivation > before ? tr('勝って、やる気が上がった') : tr('大きく負けて、少ししょんぼり。好物・ひと休み・勝利で戻ります')}</div>`
      : `<div class="mot-row center">${tr('やる気')} ${motivationTag(c.motivation)}</div>`;
  // デビュー戦で勝つと、残りの6戦をすべて上のクラスで走れる（早く上がるほど G1 に届きやすく、順位の点にも入る）
  const debut = up && prev === 'maiden' && c.races.length === 1;
  // 今日の卵（D147）: 未勝利は7戦まで、上のクラスは10戦まで（4着以下が続くと、その前に引退）
  // 版2（D204）は1日の上限がない（衰えるまで走れる）ので、L からは数えない
  // 版2からは数えない（L からは1日の上限がない。未勝利戦の残りは、成長の型が分かってしまうので出さない。D269）
  const left = careerV2(c) ? 0 : (c.stage !== 'maiden' ? DAY_RACES_MAX : maidenLimit(c)) - c.races.length;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${down ? tr('L へ降格') : debut ? tr('デビュー勝ち！') : up ? tr('勝ち上がり！') : tr('次のレースへ')}</div>
    ${guide('「次のレースへ」で、続けて走ります')}
    <div class="intro">${myDuck(c.look, DUCK_SCALE_INTRO, up ? 'joy' : down ? 'sad' : 'run1')}</div>
    <section class="frame small center">${
      down
        ? `${placeStr(place)}${tr('。')}${tr('{n}戦目までに重賞で勝てなかったので、L に下がりました。L で勝てば、また重賞へ', { n: STAKES_TRIAL_LAST })}`
        : up
          ? `${(() => {
              const r = c.races[c.races.length - 1];
              const t = r ? titleOf(r.stage, r.title) : null;
              return t ? `<b class="race-name-won">${esc(titleWithGrade(r!.stage, r!.title))}</b> ` : '';
            })()}${placeStr(place)}${tr('で')}<b>${tr(CLASS_LABEL[c.stage])}</b>${tr('へ。賞金')} ${c.prize} pt${left > 0 ? `<br>${tr('残り {n} 戦を、このクラスから走れます', { n: left })}` : ''}${trialNote}`
          : `${placeStr(place)}${tr('。')}${tr(CLASS_LABEL[c.stage])}${left > 0 ? `${tr('のまま。あと')} ${left} ${tr('戦')}` : tr('のまま。')}${ptsHtml(c, null)}`
    }</section>
    <section class="frame">${motLine}</section>
    <button class="go dot" data-go>${tr('次のレースへ')}</button>
    <div class="center"><button class="link" data-home>${tr('今日のカモへ')}</button></div>`);
  // 未勝利を脱出したあとの「次のレースへ」で、区切りの広告（D223。1羽に1回まで。お祝いを見せたあと）
  app.querySelector('[data-go]')!.addEventListener(
    'click',
    (ev) => {
      // 次の出走前が出るまで（広告の枠・サーバーを読むあいだ）、もう押せないことを見せる（二度押しで、入れかわる途中の画面を押さないように）
      (ev.currentTarget as HTMLButtonElement).disabled = true;
      if (isMaidenEscape(prev, c.stage)) adBreak(adsMode, () => void nextRace(), `${myDuck(c.look, DUCK_SCALE_INTRO, 'smile')}${px('zzz', AD_ZZZ_SCALE)}`);
      else void nextRace();
    },
    { once: true },
  );
  app.querySelector('[data-home]')!.addEventListener('click', () => void seasonHome(), { once: true });
}

// ---------------------------------------------------------------- 引退カード

/**
 * 引退の場面（D238。持ち主の「引退イベントが急だよね」）。最後のレースの結果のあと、読み当ての前に1画面。
 * カモの絵と、戦績（何戦何勝・主な勝ち。D239）・引退のわけ・着順の帯。ボタンで読み当てへ。
 */
function farewellScreen(next: () => void): void {
  const c = career!;
  const note = retireNote(c);
  mount(`
    <div role="heading" aria-level="1" class="res-head dot" data-farewell>${esc(c.name)} ${tr('引退')}</div>
    <div class="intro farewell-duck">${myDuck(c.look, DUCK_SCALE_INTRO, 'joy')}</div>
    <section class="frame center">
      <div class="dot farewell-record">${esc(recordLine(c, lang === 'en'))}</div>
      ${note ? `<div class="small">${tr(note)}</div>` : ''}
      ${stripHtml(c)}
      <div class="small train-hint">${px('kuma', 1)}${tr('おつかれさま！ よく走りました')}</div>
    </section>
    <div class="go-dock"><button class="go dot" data-farewell-go>${tr('読み当てと引退カードへ')}</button></div>`);
  sfx('reward');
  app.querySelector('[data-farewell-go]')!.addEventListener('click', next, { once: true });
}

/** 引退の前の「読み当て」。得意な区間・得意な天気・性格を予想する（当たった数と答えは、引退カードに載る。D355）。 */
function quizScreen(backers: number | null, lastPlace: number): void {
  const c = career!;
  let sec: Section | null = null;
  let wea: Weather | null = null;
  let trait: Quirk | null = null;
  const choices = traitChoices(c.ability, hashFor(c, 'quiz'));
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('引退の前に、読み当て')}</div>
    ${guide('このカモの得意な区間・天気・性格を当てよう。当たった数が引退カードに載ります')}
    <div class="intro">${myDuck(c.look, DUCK_SCALE_INTRO)}</div>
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

/** エンディングの思い出の行（D286）: まずまずの出だしとするデビュー戦の着（これ以内）。 */
const GOOD_DEBUT_PLACE = 3;
/** 初勝利の行を「〇戦勝てずに、ついに」にする、負けた数（これ以上）。 */
const LONG_WAIT_LOSSES = 3;

/**
 * 引退のエンディング（D212。持ち主の「エンディングがあっさりすぎる」）。スポットライトのカモ →「おつかれさま」→ 戦績のマスが1つずつ →
 * 思い出の行 → 答え合わせ（読み当ての〇×）→ そのカモだけの肩書きのハンコ → 引退カードへ。「とばす」で、いつでも最後まで。
 * @returns 止める関数（画面を離れたとき）
 */
function runEnding(c: Career, quiz: QuizAnswer | null, done: () => void): () => void {
  const marks = quiz ? quizMarks(c, quiz) : null;
  const ct = careerTitle(c);
  const hidden = answerWords(c.ability); // 答え（得意な区間と天気・性格。引退カードと同じ求め方。D355）
  const best = hidden.sections.map((w) => tr(w));
  const traits = hidden.nature.map((w) => tr(w));
  const memText = (m: Memory): string => {
    const n = m.n ?? 0;
    // 見せ場のレースの呼び名（名前があれば名前、なければ「〇戦目」）
    const race = (m.stage ? titleOf(m.stage, m.title) : null) ?? tr('{n}戦目', { n });
    switch (m.key) {
      case 'debutWin':
        return tr('デビュー戦で、いきなり1着！');
      case 'debut':
        return n <= GOOD_DEBUT_PLACE ? tr('デビュー戦は{n}着。まずまずの出だし', { n }) : tr('デビュー戦は{n}着。ほろにがいスタート', { n });
      case 'firstWin':
        return (m.losses ?? 0) >= LONG_WAIT_LOSSES ? tr('{l}戦勝てずに、{n}戦目でついに1着', { l: m.losses ?? 0, n }) : tr('{n}戦目で、はじめての1着', { n });
      case 'reach':
        return tr('{n}戦目から{c}へ', { n, c: tr(m.label ?? '') });
      case 'climb':
        return tr('{c}と、{n}戦目までにかけ上がった', { n, c: (m.labels ?? []).map((x) => tr(x)).join(lang === 'en' ? ', ' : '・') });
      case 'comeback':
        return tr('{r}は、出だしでおくれながら差し切った', { r: race });
      case 'bigWin':
        return tr('{r}で、{m}秒ちぎって圧勝', { r: race, m: (m.margin ?? 0).toFixed(1) });
      case 'photoWin':
        return tr('{r}は、クチバシ差で勝ちきった', { r: race });
      case 'streak':
        return tr('{w}連勝。止まらない勢いだった', { w: m.wins ?? 0 });
      case 'photoLoss':
        return tr('{r}は、クチバシ差の2着。くやしい', { r: race });
      case 'waza':
        return tr('{r}で、わざ「{w}」を覚えた', { r: race, w: m.waza ? tr(WAZA_NAME[m.waza]) : '' });
      case 'cured':
        return tr('{r}で、{k}が直った', { r: race, k: m.kuse ? tr(KUSE_NAME[m.kuse]) : '' });
      case 'g1win':
        return tr('G1 で1着！ 頂点に立った');
      case 'races': {
        const w = m.wins ?? 0;
        return w === 0
          ? tr('ぜんぶで{n}戦。勝てなかったけれど、最後まで走った', { n })
          : w === 1
            ? tr('ぜんぶで{n}戦1勝。その1勝が宝もの', { n })
            : tr('{n}戦{w}勝。よく走りきった', { n, w });
      }
    }
  };
  mount(`<section class="ending" data-ending>
      <div class="end-stage"><svg class="end-light" viewBox="0 0 32 6" shape-rendering="crispEdges" aria-hidden="true"><rect x="10" y="0" width="12" height="1"/><rect x="5" y="1" width="22" height="1"/><rect x="2" y="2" width="28" height="2"/><rect x="5" y="4" width="22" height="1"/><rect x="10" y="5" width="12" height="1"/></svg><div class="end-duck">${myDuck(c.look, DUCK_SCALE_INTRO, 'run1')}</div></div>
      <div role="heading" aria-level="1" class="end-thanks dot" data-e-thanks hidden>${tr('{name}、おつかれさま', { name: esc(c.name) })}</div>
      <div class="strip end-strip" data-e-strip></div>
      <ul class="end-mem" data-e-mem></ul>
      <div class="end-ans" data-e-ans></div>
      <div class="end-stamp" data-e-stamp hidden><span class="small dot">${tr('肩書き')}</span><b class="dot">${esc(lang === 'en' ? ct.en : ct.ja)}</b></div>
    </section>
    <div class="go-dock"><button class="go dot" data-end-next hidden>${tr('引退カードへ')}</button></div>
    <div class="center"><button class="link small" data-end-skip>${tr('とばす')}</button></div>`);
  const q = (sel: string) => app.querySelector<HTMLElement>(sel)!;
  let quiet = false;
  const sound = (n: Parameters<typeof sfx>[0]) => {
    if (!quiet) sfx(n);
  };
  /** 待ち時間（ミリ秒）と、そのあとに出すもの。 */
  const steps: [number, () => void][] = [];
  steps.push([
    ENDING_MS.thanks,
    () => {
      q('[data-e-thanks]').hidden = false;
      sound('hatch');
    },
  ]);
  c.races.forEach((r, k) =>
    steps.push([
      k === 0 ? ENDING_MS.firstCell : ENDING_MS.cell,
      () => {
        q('[data-e-strip]').insertAdjacentHTML('beforeend', `<span class="cell p${Math.min(r.place, STRIP_PLACE_CLASSES)} dot pop">${r.place}</span>`);
        sound(r.place === 1 ? 'reward' : 'tap');
      },
    ]),
  );
  for (const m of careerMemories(c))
    steps.push([ENDING_MS.memory, () => q('[data-e-mem]').insertAdjacentHTML('beforeend', `<li class="pop">${esc(memText(m))}</li>`)]);
  const row = (label: string, value: string, hit: boolean | null) =>
    `<div class="end-row pop"><span class="dot">${label}</span><b class="dot">${esc(value)}</b>${hit === null ? '' : `<span class="end-mark dot ${hit ? 'ok' : 'ng'}">${hit ? '〇' : '×'}</span>`}</div>`;
  const ans = [
    row(tr('得意な区間'), best.join(lang === 'en' ? ', ' : '・'), marks?.section ?? null),
    row(tr('得意な天気'), tr(hidden.weather), marks?.weather ?? null),
    row(tr('性格'), traits.join(lang === 'en' ? ', ' : '・'), marks?.trait ?? null),
    ...(careerV2(c) ? [row(tr('成長'), tr(GROWTH_LABEL[growthOf(c)]), null)] : []),
  ];
  steps.push([ENDING_MS.memory, () => q('[data-e-ans]').insertAdjacentHTML('beforeend', `<h2>${tr('答え合わせ')}</h2>`)]);
  const hitList = marks ? [marks.section, marks.weather, marks.trait] : [];
  ans.forEach((h, k) =>
    steps.push([
      ENDING_MS.answer,
      () => {
        q('[data-e-ans]').insertAdjacentHTML('beforeend', h);
        const hit = hitList[k];
        if (hit !== undefined) sound(hit ? 'reward' : 'sulk');
      },
    ]),
  );
  if (marks)
    steps.push([
      ENDING_MS.memory,
      () => q('[data-e-ans]').insertAdjacentHTML('beforeend', `<div class="end-hits dot pop">${tr('読み当て')} ${hitList.filter(Boolean).length}/3</div>`),
    ]);
  steps.push([
    ENDING_MS.stamp,
    () => {
      q('[data-e-stamp]').hidden = false;
      sound('card');
    },
  ]);
  steps.push([
    ENDING_MS.memory,
    () => {
      q('[data-end-next]').hidden = false;
      app.querySelector('[data-end-skip]')?.remove();
    },
  ]);
  let i = 0;
  let timer = 0;
  const next = () => {
    const st = steps[i];
    if (!st) return;
    timer = window.setTimeout(() => {
      st[1]();
      i++;
      next();
    }, st[0]);
  };
  next();
  q('[data-end-skip]').addEventListener('click', () => {
    window.clearTimeout(timer);
    quiet = true;
    for (; i < steps.length; i++) steps[i]![1]();
  });
  q('[data-end-next]').addEventListener('click', done, { once: true });
  return () => window.clearTimeout(timer);
}

/** 引退の画面。エンディング（D212）のあと、引退カード。順位はサーバーが決める（つながらなければ、手元でゴーストと比べる。D284）。 */
function retireScreen(backers: number | null, lastPlace: number, readHits: number): void {
  const c = career!;
  const saved = submitRun(c);
  // エンディング（D212）を見せているあいだに、記録を送り、手元でも比べておく（つながらないときの順位）
  let endDone = false;
  let pending: [number, number, boolean, Saved | null] | null = null;
  const endStop = runEnding(c, quizLog, () => {
    endDone = true;
    if (pending) show(...pending);
    else {
      // 記録の返事を待つ（画面は切りかえない。切りかえると、届いた返事を受け取れなくなる）
      const btn = app.querySelector<HTMLButtonElement>('[data-end-next]');
      if (btn) {
        btn.disabled = true;
        btn.textContent = tr('記録しています…');
      }
    }
  });
  // 手元でのゴーストとの比べ（サーバーと同じ決まり。走らせたレースの数で区切る。D284）
  const mineScore = careerScore(c);
  let better = 0;
  let k = 0;
  let ghostRaces = 0;
  let alive = true;
  stop = () => {
    alive = false;
    endStop();
  };
  let shown = false;
  const show = (top: number, trials: number, real: boolean, rec: Saved | null) => {
    if (shown || !alive) return;
    // エンディングが終わるまでは取っておく（サーバーの返事があれば、それを優先）
    if (!endDone) {
      if (!pending || rec) pending = [top, trials, real, rec];
      return;
    }
    shown = true;
    showCard(top, trials, real, rec);
  };
  void saved.then((r) => {
    if (r) show(r.topPercent, r.trials, r.real, r);
  });
  const step = () => {
    if (!alive || shown) return;
    for (let i = 0; i < GHOST_STEP && !ghostEnough(k, ghostRaces); i++) {
      const g = ghostCareer(c, k);
      ghostRaces += g.races.length;
      if (careerScore(g) > mineScore) better++;
      k++;
    }
    if (!ghostEnough(k, ghostRaces)) setTimeout(step, 0);
    else {
      const ghostTop = topPercentOf(better, k);
      // サーバーの返事を待ってから、手元のゴーストの順位で出す
      void saved.then((r) => (r ? show(r.topPercent, r.trials, r.real, r) : show(ghostTop, k, false, null)));
    }
  };
  setTimeout(step, 0);

  const showCard = (topPercent: number, trials: number, real: boolean, rec: Saved | null) => {
    // カモ小屋に1羽ふえた（D154）。引退で解除した実績を知らせる（D166）
    stableList = null;
    if (rec) checkUnlocks();
    const pt = rarityPoints(topPercent);
    // 本物のプレイヤーと比べた順位の言葉（D342。カード・シェアの文・下の1行で同じ）
    const rank = rankWords({ real, topPercent, trials, place: rec?.place ?? null }, lang === 'en');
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
    const strip = c.races.map((x) => x.place).join('-');
    // そのカモだけの肩書き（D211。順位の二つ名のかわり）
    const ct = careerTitle(c);
    const titleJa = ct.ja;
    const title = lang === 'en' ? ct.en : ct.ja;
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
    const dayName = jpDay(c.date) + eggSuffix(c.eggNo) + (c.lineage ? (lang === 'en' ? ` · Gen ${genOf(c.lineage)}` : `・${genOf(c.lineage)}代目`) : '');
    // 1日に何羽でも（D213）: 版2の今日のカモで、引退の記録が残ったら、次の卵を割れる
    const nextOk = !!rec && careerV2(c) && c.date === date;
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
        title,
        rank: rank?.share ?? null,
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
      ${guide('引退カードをシェアしよう（隠れていた得意と性格も載ります）。「次の卵を割る」で、もう1羽')}
      <section class="retire card-img"><div data-prev class="boot">${tr('カードを描いています…')}</div></section>
      <div class="btns"><button class="btn yellow dot" data-share>${tr('シェアする')}</button><button class="btn dot" data-save>${tr('画像を保存')}</button><button class="btn dot" data-copy>${tr('文をコピー')}</button><button class="btn dot" data-tall>${tr('縦の画像（ストーリー用）')}</button></div>
      <div class="small muted center saved-line" data-saved></div>
      ${rec ? guardNudge(c.races.some((x) => x.stage === 'kessho') || album.raised.length >= GUARD_NUDGE_RAISED) || guardLine() : ''}
      ${streakUp ? `<div class="streak-up dot">${tr('連続')} <b>${dayCount(nowStreak.count)}</b>${nowStreak.count >= 2 ? tr('　続いています！') : tr('　明日も来ると、連続2日')}</div>` : ''}
      ${beatAll > 0 || (losers !== null && losers > 0) ? `<section class="frame small center">${myDuck(c.look, 2)}${beatAll > 0 ? `${esc(c.name)}${tr('は、ほかの人のカモに')} <b class="hit">${beatAll}${tr('羽')}</b> ${tr('勝ちました')}` : ''}${losers !== null && losers > 0 ? `${beatAll > 0 ? tr('。') : ''}${tr('KAMO CUP であなたのカモを選んだ見物人')} ${losers}${tr('人が、泣きました')}` : ''}</section>` : ''}
      <section class="frame"><h2>${tr('答え合わせ（隠れていた能力）')}${tr('<span class="muted">（得意と性格は引退カードにも載ります）</span>')}</h2>${bars}
        <div class="small">${tr('得意な天気：')}<b>${tr(WEATHER_LABEL[c.ability.weather])}</b>　${tr('性格：')}<b>${traitNames}</b></div>${(c.waza ?? []).length ? `<div class="waza-row"><span class="dot">${tr('わざ')}</span>${wazaChips(c.waza ?? [])}</div>` : ''}${(c.kuse ?? []).length ? `<div class="waza-row"><span class="dot">${tr('くせ')}</span>${kuseChips(c.kuse ?? [])}</div>` : ''}
        <details class="tips ans-more"><summary class="dot">${tr('くわしく（性格と気質）')}</summary><div class="small traits-ans">${traitsHtml}</div>
        <div class="stat-ans"><div class="small muted">${tr('気質（生まれつき。両はしに得と損がある）')}</div>${STATS.map((s) => `<div class="sbar"><span class="dot">${tr(STAT_NAME[s])}</span><span class="small end">${tr(STAT_ENDS[s][0])}</span><span class="strack">${[-STAT_MAX, -1, 0, 1, STAT_MAX].map((x) => `<i class="${x === statOf(c.ability, s) ? 'on' : ''}"></i>`).join('')}</span><span class="small end">${tr(STAT_ENDS[s][1])}</span></div>`).join('')}</div></details></section>
      <section class="frame small">${tr('賞金')} ${c.prize} pt${tr('（1戦ごとに入っています）')} ${tr('＋ 珍しさ')} ${pt} pt${rank ? `<div class="muted">${esc(rank.note)}</div>` : ''}</section>
      ${
        nextOk
          ? `<div class="go-dock"><button class="go dot" data-next-egg>${tr('次の卵を割る')}</button></div>
      <div class="center"><button class="link" data-home>${tr('今日のカモへ')}</button></div>`
          : `<div class="go-dock"><button class="go dot" data-home>${tr('今日のカモへ')}</button></div>`
      }`);
    app.querySelector('[data-guard-later]')?.addEventListener('click', () => app.querySelector('[data-guard]')?.remove());
    // 引退の珍しさ pt は、記録を送ったときにサーバーが足す。上の pt の数を読みなおして合わせる（D260。レビューの「珍しさの pt が上の数に入らない」）
    if (rec) void refreshWallet();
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
        // 絵は着せ替えたかぶりもの（D214）。見た目の名前は生まれつき
        look: myLook(c.look),
        lookName: lookLabel(c.look),
        en: lang === 'en',
        dayLabel: dayName,
        head: trx(head),
        tone: c.endReason === 'mishori' ? 'bad' : c.endReason === 'haitai' ? 'good' : lastPlace === 1 ? 'win' : 'good',
        races: c.races.map((x) => ({ stage: x.stage, place: x.place, ...(x.cup === undefined ? {} : { cup: x.cup }) })),
        ...(({ head, main }) => ({ record: head, mainWin: main }))(recordParts(c, lang === 'en')), // 戦績（D241）
        topPercent,
        trials,
        title,
        rankReal: real,
        place: rec?.place ?? null,
        readHits,
        readOf: 3,
        answer: answerText(answerWords(c.ability), (w) => tr(w), lang === 'en'), // 隠れていた答え（D355）
        losers,
        waza: (c.waza ?? []).map((w) => tr(WAZA_NAME[w])),
        kuse: (c.kuse ?? []).map((k) => tr(KUSE_NAME[k])),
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
    // 引退のあとの分かれ道は1つ（D226。次の卵を割る、か、今日のカモへ。前は「今夜の予想レースへ」もあり、ホームでもう一度同じ分かれ道を通った）
    app.querySelector('[data-home]')!.addEventListener('click', () => void goHome(), { once: true });
    app.querySelector('[data-next-egg]')?.addEventListener('click', () => void hatchNextEgg(), { once: true });
  };
}

// ---------------------------------------------------------------- 人と人の対戦（挑戦状。D107）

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
const courseOf = (id: string): Course => courseById(id) ?? ALL_COURSES[0]!;
/** コースの名前と全長（D293。「公園の池コース 360m」）。 */
const courseLabel = (c: Course): string => `${tr(c.name)} ${courseLen(c)}m`;

/** コースの状態の札（D161。良なら出さない）。 */
function goingTag(g: Going | undefined): string {
  // 意味が分かるように、押したとき（長押し・ホバー）と読み上げに説明をつける（D259。レビューの「重・やや重の意味がない」）
  return g && g !== 'ryo'
    ? `<span class="tag going ${g} dot" title="${esc(tr(GOING_NOTE[g]))}" aria-label="${esc(`${tr(GOING_LABEL[g])}${tr('：')}${tr(GOING_NOTE[g])}`)}">${tr(GOING_LABEL[g])}</span>`
    : '';
}

/** 今日のお知らせ（今週のイベントとコースの状態。D226）の行（卵と今日のカモの画面。D161）。 */
function todayBar(day: string): string {
  // 今週のイベントと今日のコースの状態を1つの枠に（D226。黄色い枠が2つ並んでいた。仮想ユーザーのレビュー）
  const g = goingOf(day);
  const ev = weekEvent(day);
  return `<div class="event-bar today-bar"><span class="dot ev-tag">${tr('今日のお知らせ')}</span><div class="tb-row"><b class="dot">${tr(ev.name)}</b><span class="small">${tr(ev.note)}</span></div><div class="tb-row"><span class="small muted">${tr('コース：')}</span><b class="dot">${tr(GOING_LABEL[g])}</b><span class="small">${g === 'ryo' ? tr('ふつうのコース') : tr('昨夜の雨・風で、{note}', { note: tr(GOING_NOTE[g]) })}</span></div></div>`;
}

/** 出走前の予想ペースの1行（版8から。D327。前に行く作戦の数と、どの作戦が有利になりやすいか）。 */
function paceHintHtml(field: readonly Entrant[], rules: number, course: Course): string {
  if (rules < PACE_RULES) return '';
  const len = courseLen(course);
  const p = predictPace(
    field.map((e) => e.tactic),
    len,
  );
  const fronts = field.filter((e) => isFront(e.tactic)).length;
  // コースの長さと最後の区間のひとこと（D327。持ち主の「240m だとこのペースになりがち」「最後が空だと逆転しづらい」）
  const tips = [lengthTip(len), FINAL_TIP[course.segments[course.segments.length - 1]!.kind]].filter((x) => x).map((x) => tr(x));
  return `<div class="small pace-line dot" data-pace="${p}">${tr('予想ペース：{p}（前に行くカモ {n}羽）。{h}', { p: tr(PACE_LABEL[p]), n: fronts, h: tr(PACE_HINT[p]) })}</div><div class="small muted" data-course-tip>${tips.join(lang === 'en' ? '. ' : '。')}</div>`;
}

/** 出走前のカモの絵（見かけの顔と仕草の印。D164）。 */
function lookDuck(e: Entrant, seed: number, size: number, scale: number): string {
  const d = demeanor(e, seed, size);
  const frame: Frame = !d ? 'run1' : d.face === 'smile' ? 'smile' : d.face === 'droopy' ? 'droopy' : d.face === 'sad' ? 'sad' : 'run1';
  const mark = d?.tell === 'kira' ? 'kira' : d?.tell === 'ase' ? 'ase' : d?.tell === 'yawn' ? 'zzz' : null;
  const stomp = d?.tell === 'stomp';
  return `<span class="look-duck${stomp ? ' stomp' : ''}">${duck(entLook(e), e.lane, scale, frame)}${mark ? `<span class="tell">${px(mark, scale >= 2 ? 1 : 1)}</span>` : ''}</span>`;
}

/** 着順の書き方（日本語は「3着」、英語は「3rd」）。 */
function placeStr(n: number): string {
  if (lang !== 'en') return `${n}着`;
  const s = n % 100 >= ORDINAL_TEEN_MIN && n % 100 <= ORDINAL_TEEN_MAX ? 'th' : (['th', 'st', 'nd', 'rd'][n % DECIMAL_BASE] ?? 'th');
  return `${n}${s}`;
}

/** くせが直ったときのひとこと（D236・D277）。 */
const CURED_TEXT: Record<Kuse, string> = {
  deokure: '自信がついて、もう出遅れない',
  batekuse: '体がしっかりして、最後までばてない',
  amegirai: '雨の日も、平気で走れるようになった',
  kiokure: '根性がついて、並ばれても縮こまらない',
  yosomi: '気持ちが落ち着いて、もうよそ見しない',
};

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
  // 好物と分かっているとくべつなエサ（版5。D277）は、やる気も上がる
  const sp = specialFx(f);
  return loved && !sp.some(([k]) => k === '気') ? [['気', 1], ...sp] : sp;
}

/** とくべつなエサの効き目（一長一短）。 */
function specialFx(f: Exclude<Food, BaseFood>): Fx {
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
    donguri: [['速', 1]],
    hachimitsu: [['速', 1]],
    koori: [['速', -1]],
    kinomi: [['伸', 1]],
  };
  return SP[f];
}

/**
 * 出走前に出すエサ（D158）: いつもの3つとサイダー、その場で出るとくべつなエサ（おかゆ・お祝いケーキ）。pt のエサは D207 で外した。
 * 版3の日（D242）は、どんぐり・木の実と、天気しだいのはちみつ湯（雨）・氷のかけら（晴れ）も（天気が合わなければ押せない札で出す）。
 */
function foodChoices(c: Career): Food[] {
  const list: Food[] = [...BASE_FOODS, 'cider'];
  for (const f of ['okayu', 'cake'] as const) if (foodAvailable(c, f)) list.push(f);
  for (const f of NEW_FOODS_V3) if (foodAvailable(c, f, 'ame') || foodAvailable(c, f, 'hare')) list.push(f);
  return list;
}

/** エサの札（その場の条件で選べないなら押せない）。 */
function foodChip(c: Career, f: Food, enabled: boolean, fx = '', weather?: Weather): string {
  // locked: 選べないエサ（その場の条件）。レースを選ぶ前に押せないだけのときは locked にしない
  const locked = !foodAvailable(c, f, weather);
  return `<button class="chip big${isBaseFood(f) ? '' : ' special'}" data-f="${f}" aria-pressed="false" ${enabled && !locked ? '' : 'disabled'}${locked ? ' data-locked="1"' : ''}>${tr(FOOD_LABEL[f])}${fx ? `<span class="fx">${fx}</span>` : ''}</button>`;
}

/** とくべつなエサの説明（出しているものだけ）。 */
function foodNotes(c: Career): string {
  const sp = foodChoices(c).filter((f): f is Exclude<Food, BaseFood> => !isBaseFood(f));
  return `<details class="food-notes"><summary class="small dot">${tr('とくべつなエサ')}</summary>${sp.map((f) => `<div class="small"><b>${tr(FOOD_LABEL[f])}</b>${tr('：')}${tr(SPECIAL_FOODS[f].note)}</div>`).join('')}</details>`;
}

/** 対戦の手順を選ぶ欄（調教・エサ・作戦）。選んだものは onChange で返す。 */
function vsPrepHtml(p: VersusPrep): string {
  const row = (key: string, list: readonly string[], cur: string, label: (x: string) => string) =>
    `<div class="train">${list.map((x) => `<button class="chip" data-${key}="${x}" aria-pressed="${x === cur}">${label(x)}</button>`).join('')}</div>`;
  return `<section class="frame vs-prep"><h2>${tr('調教')}</h2>${row('vt', TRAININGS, p.training, (x) => tr(TRAINING_LABEL[x as Training]))}
    <h2>${tr('エサ')}</h2>${row('vf', PLAIN_FOODS, p.food, (x) => tr(FOOD_LABEL[x as Food]))}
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
      return `<tr class="${i === r.me ? 'me' : ''}"><td class="dot">${k + 1}</td><td>${laneChip(e.lane)}</td><td>${duck(i === r.me ? myLook(e.look) : e.look, e.lane, 2)}</td><td>${esc(e.name)}${i === r.me ? tr('<span class="tag yellow">あなた</span>') : ''}<div class="owner">${i === r.me ? tr('あなたのカモ') : e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : tr('CPU のカモ')}${e.back ? `・${tr('{m}m 後ろから', { m: e.back })}` : ''}</div></td></tr>`;
    })
    .join('');
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${head}</div>
    <div class="intro">${myDuck(r.field[r.me]!.look, DUCK_SCALE_INTRO, r.place === 1 ? 'joy' : 'run1')}</div>
    <section class="frame small center">${lines.join('<br>')}</section>
    <section class="frame"><table class="final">${rows}</table></section>
    ${extra}
    <div class="btns">${buttons}</div>`);
  sfx(r.place === 1 ? 'win' : 'reward');
  bind();
  // 対戦で解除した実績（D166）
  checkUnlocks();
}

/** 対戦のボタン（挑戦状）を結ぶ（あるときだけ）。 */
function bindVsButtons(): void {
  app.querySelector('[data-duel-new]')?.addEventListener('click', () => void duelNewScreen(), { once: true });
}

/** 対戦のメニュー（D118。今週の画面のボタンを減らすため、対戦をここにまとめる。いっせいレース・招待レースは D207 で外した）。 */
function versusMenuScreen(): void {
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('友だちと勝負')}</div>
    ${guide('挑戦状のリンクを友だちに送ると、1対1で勝負できます')}
    <section class="frame small center">${tr('今日のカモか、育てたカモで、挑戦状を作って友だちと1対1。今日の順位には入りません')}</section>
    <div data-stable></div>
    <section class="frame vs-menu">
      <button class="btn yellow dot" data-duel-new>${tr('挑戦状を作る')}</button><div class="small">${tr('リンクを送って、1対1で勝負（相手の都合のよいときに）')}</div>
      <div data-duels></div>
    </section>
    <section class="frame vs-menu" data-room>
      <h2>${tr('リスナー参戦（配信者向け）')}</h2>
      <div class="small">${tr('部屋を作ってリンクを配ると、入ったリスナーのカモが、今日のあなたのレースの相手に出ます。あなたのカモも、リスナーのレースに出ます（今日だけ）')}</div>
      <div data-room-info></div>
    </section>
    <div class="btns"><button class="btn dot" data-back>${tr('もどる')}</button></div>`);
  bindVsButtons();
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
  void fillVsBox();
  void fillStablePicker();
  void fillRoomBox();
}

/** みんなで予想（D244）の選びかたと、画面の言葉。 */
type RoomChoice = 'win' | 'top3' | 'out';
const ROOM_CHOICES: readonly RoomChoice[] = ['win', 'top3', 'out'];
const ROOM_CHOICE_LABEL: Record<RoomChoice, string> = { win: '勝つ', top3: '2・3着', out: '4着以下' };

/** みんなで予想の人数の1行（「勝つ 3人・2・3着 1人・4着以下 0人」）。 */
function roomVotesLine(counts: Record<RoomChoice, number>): string {
  return ROOM_CHOICES.map((c) => `${tr(ROOM_CHOICE_LABEL[c])} <b>${counts[c]}</b>${tr('人')}`).join('　');
}

/** 出走前の画面: 配信者に、部屋のリスナーの予想の人数を出す（実況で読み上げられるように。部屋がなければ出さない）。 */
async function fillRoomVotes(): Promise<void> {
  try {
    const st = await api<RoomState>('/api/kamo/room');
    const box = app.querySelector<HTMLElement>('[data-room-votes]');
    if (!box || !st.predict) return;
    box.innerHTML = `<section class="frame small room-votes">${px('kuma', 1)}${tr('みんなの予想')}（${st.predict.raceNo + 1}${tr('戦目')}）<div class="room-votes-line">${roomVotesLine(st.predict.counts)}</div></section>`;
  } catch {
    /* 出さない */
  }
}

/** リスナーの「みんなで予想」の中身（サーバーから）。 */
interface RoomPredict {
  open: { host: string; raceNo: number; counts: Record<RoomChoice, number>; mine: RoomChoice | null } | null;
  results: { raceNo: number; place: number; mine: RoomChoice; won: boolean; pt: number }[];
}

/** 当たり・はずれを見せる、終わったレースの数。 */
const ROOM_RESULTS_SHOWN = 3;

/** ホーム: 部屋に入っているリスナーの「みんなで予想」の欄（配信者のカモの次のレースの着を予想。D244）。 */
async function fillRoomPredict(anchor = '[data-news]'): Promise<void> {
  let v: RoomPredict;
  try {
    v = await api<RoomPredict>('/api/kamo/room/predict');
  } catch {
    return;
  }
  if (!v.open && !v.results.length) return;
  const news = app.querySelector(anchor);
  if (!news) return;
  const sec = document.createElement('section');
  sec.className = 'frame room-predict';
  sec.dataset.roomPredict = '';
  news.insertAdjacentElement('beforebegin', sec);
  const draw = (x: RoomPredict) => {
    const open = x.open
      ? `<div class="small">${esc(
          tr('{0}さんのカモの次のレース（{1}戦目）は？')
            .replace('{0}', x.open.host)
            .replace('{1}', String(x.open.raceNo + 1)),
        )}</div>
        <div class="train">${ROOM_CHOICES.map((c) => `<button class="chip big" data-rp="${c}" aria-pressed="${x.open?.mine === c}">${tr(ROOM_CHOICE_LABEL[c])}<span class="fx">${x.open?.counts[c] ?? 0}${tr('人')}</span></button>`).join('')}</div>`
      : `<div class="small">${tr('配信者のカモは引退しました。次の卵を待ちましょう')}</div>`;
    const res = x.results
      .slice(0, ROOM_RESULTS_SHOWN)
      .map(
        (r) =>
          `<div class="small">${r.raceNo + 1}${tr('戦目')}　${placeStr(r.place)}　${tr(ROOM_CHOICE_LABEL[r.mine])}${tr('と予想')} → ${r.won ? `<b class="hit">${tr('当たり')} +${r.pt} pt</b>` : tr('はずれ')}</div>`,
      )
      .join('');
    sec.innerHTML = enPunct(`<h2>${tr('みんなで予想')}</h2>${open}${res}`);
    sec.querySelectorAll<HTMLButtonElement>('[data-rp]').forEach((b) =>
      b.addEventListener('click', () => {
        void api<RoomPredict>('/api/kamo/room/predict', { choice: b.dataset.rp })
          .then((x) => {
            draw(x);
            // 受け付けたことを知らせる（D252。レビューの「押したあとが分からない」）
            sec.insertAdjacentHTML(
              'beforeend',
              `<div class="small hit" data-rp-ok>${tr('予想を受け付けました。配信者が走ったあと、ここに当たり・はずれが出ます')}</div>`,
            );
          })
          .catch(() => undefined);
      }),
    );
  };
  draw(v);
}

/** 部屋のようす（D243）。 */
interface RoomState {
  code: string | null;
  members: number;
  joined: { code: string; host: string } | null;
  /** みんなで予想（D244）の人数（配信者のとき）。 */
  predict?: { raceNo: number; counts: Record<RoomChoice, number> } | null;
}

/** 「リスナー参戦」の欄: 部屋がなければ作るボタン、あれば合言葉・リンク・リスナーの数。入っている部屋も出す。 */
async function fillRoomBox(): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-room-info]');
  if (!box) return;
  let st: RoomState;
  try {
    st = await api<RoomState>('/api/kamo/room');
  } catch {
    box.innerHTML = `<div class="small muted">${tr('つながっていないので、部屋は作れません')}</div>`;
    return;
  }
  const draw = (s: RoomState) => {
    const joined = s.joined ? `<div class="small">${esc(tr('{0}さんの部屋に入っています').replace('{0}', s.joined.host))}</div>` : '';
    if (!s.code) {
      box.innerHTML = `${joined}<button class="btn yellow dot" data-room-open>${tr('部屋を作る')}</button>`;
      box.querySelector('[data-room-open]')!.addEventListener(
        'click',
        () =>
          void api<{ code: string; members: number }>('/api/kamo/room', {})
            .then((r) => draw({ ...s, code: r.code, members: r.members }))
            .catch(() => undefined),
        { once: true },
      );
      return;
    }
    const url = `${location.origin}/duck.html?join=${s.code}`;
    box.innerHTML = `${joined}<div class="room-code dot" data-room-code>${esc(s.code)}</div>
      <div class="small">${tr('参加のリンク')}: <span class="room-url">${esc(url)}</span></div>
      <div class="small">${tr('入ったリスナー')} <b>${s.members}</b>${tr('人')}</div>
      <button class="btn dot" data-room-copy>${tr('リンクをコピー')}</button>`;
    box.querySelector<HTMLButtonElement>('[data-room-copy]')!.addEventListener('click', (ev) => {
      const b = ev.currentTarget as HTMLButtonElement;
      void navigator.clipboard
        .writeText(url)
        .then(() => (b.textContent = tr('コピーしました')))
        .catch(() => undefined);
    });
  };
  draw(st);
}

/** 部屋のリンク（?join=合言葉）から来たリスナー（D243）: 部屋に入って、どうなるかを知らせる。 */
async function joinRoomScreen(code: string): Promise<void> {
  let text: string;
  let ok = false;
  try {
    const r = await api<{ host: string }>('/api/kamo/room/join', { code });
    text = tr('{0}さんの部屋に入りました。今日、あなたのカモは{0}さんのレースの相手に出ます。{0}さんのカモも、あなたのレースに出ます').replaceAll(
      '{0}',
      r.host,
    );
    ok = true;
  } catch (e) {
    text = e instanceof Error ? e.message : tr('部屋に入れませんでした');
  }
  mount(`
    <div role="heading" aria-level="1" class="res-head dot" data-room-joined>${tr('リスナー参戦')}</div>
    <section class="frame small center${ok ? '' : ' err'}">${esc(text)}</section>
    <div data-rp-anchor></div>
    <div class="go-dock"><button class="go dot" data-to-home>${tr('今日のカモへ')}</button></div>`);
  if (ok) void fillRoomPredict('[data-rp-anchor]');
  app.querySelector('[data-to-home]')!.addEventListener('click', () => void goHome(), { once: true });
}

/** シーズンの画面の「対戦」の欄（自分の挑戦状の結果）。 */
async function fillVsBox(): Promise<void> {
  try {
    const duels = await api<DuelView[]>('/api/kamo/duels');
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
    <section class="frame small">${vsDuckRow(v.duck.name, myLook(v.duck.look), `${tr('あなたのカモ')}・${trx(v.duck.stage)}`)}
      <div class="vs-course"><b><span class="nobr">${esc(courseLabel(course))}</span></b> ${weatherTag(v.weather)}</div>${courseBar(course)}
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
    <section class="frame small">${vsDuckRow(v.duck.name, myLook(v.duck.look), `${tr('あなたのカモ')}・${trx(v.duck.stage)}`)}
      <div class="vs-course"><b>${esc(courseLabel(courseOf(v.course)))}</b> ${weatherTag(v.weather)}</div>${courseBar(courseOf(v.course))}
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
      <div class="vs-course"><b><span class="nobr">${esc(courseLabel(course))}</span></b> ${weatherTag(v.weather)}</div>${courseBar(course)}</section>${v.myTry ? '' : inviteLine()}`;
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
            app.querySelector('[data-back]')!.addEventListener('click', () => ((season?.races ?? 0) === 0 && career ? void startSeasonRace() : void goHome()));
          },
        );
      });
    } catch (e) {
      app.querySelector('[data-err]')!.textContent = (e as Error).message;
      btn.disabled = false;
    }
  });
}

// ---------------------------------------------------------------- カモ図鑑

/** 自分の引退カード（D297。持ち主の「自分の引退カードを全部見たい」）: 育てたカモの引退カードを、新しい順にすべて。サーバーの図鑑とあわせてから出す。 */
async function myCardsScreen(): Promise<void> {
  mount(tr('<div class="boot">引退カードをひらいています…</div>'));
  await syncAlbum();
  const cards = loadAlbum()
    .raised.filter((e) => e.id !== undefined)
    .toReversed();
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('自分の引退カード')}</div>
    ${guide('育てたカモの引退カード（新しい順）。押すと大きく見られて、シェアもできます')}
    ${
      cards.length
        ? cards
            .map(
              (e) =>
                `<a class="my-card" href="/k/${e.id}"><img class="card-png" src="/og/k/${e.id}.png" alt="${esc(e.name)}${tr('の引退カード')}" width="1200" height="630" loading="lazy"><span class="small">${jpDay(e.date)}　<b>${esc(e.name)}</b>　${esc(trx(e.head))}</span></a>`,
            )
            .join('')
        : `<section class="frame small center">${tr('まだ引退カードがありません')}</section>`
    }
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  app.querySelector('[data-back]')?.addEventListener('click', () => void goHome());
}

/** 最近引退したカモ1羽（サーバーの /api/kamo/runs/recent）。 */
interface RecentRun {
  id: number;
  date: string;
  name: string;
  look: number;
  head: string;
  owner: string;
  /** 順位の言葉の材料（D342。ゴーストとの比べは rankWords が出さない）。 */
  rank: RankFacts | null;
}

/** 最近引退したカモの順位の言葉（「・7人中 2位」。本物のプレイヤーと比べたときだけ。D342）。 */
function recentRank(r: RecentRun): string {
  const w = r.rank ? rankWords(r.rank, lang === 'en') : null;
  return w ? `・${esc(w.short)}` : '';
}

/** サーバーから届いた、最近引退したカモか（形だけ確かめる）。 */
function isRecentRun(x: unknown): x is RecentRun {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  const texts = ['name', 'head', 'owner', 'date'].every((k) => typeof o[k] === 'string');
  return typeof o.id === 'number' && texts && typeof o.rank === 'object';
}

/**
 * 最近引退したカモ（D329。持ち主の「KAMOCUP内でコミュニティみたいに、カモの引退カードを他の人からも見られるようにしたい」）。
 * みんなの引退カードを新しい順に。押すと大きく見られる（シェアの着地ページ /k/番号）。
 */
async function recentCardsScreen(): Promise<void> {
  mount(tr('<div class="boot">引退カードをひらいています…</div>'));
  let runs: RecentRun[] = [];
  try {
    const res = await fetch('/api/kamo/runs/recent', { credentials: 'same-origin' });
    const body = res.ok ? ((await res.json()) as { runs?: unknown }) : {};
    runs = Array.isArray(body.runs) ? body.runs.filter(isRecentRun) : [];
  } catch {
    runs = [];
  }
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('最近引退したカモ')}</div>
    ${guide('みんなの引退カード（新しい順）。押すと大きく見られます')}
    ${
      runs.length
        ? runs
            .map(
              (r) =>
                `<a class="my-card recent-card" href="/k/${r.id}"><img class="card-png" src="/og/k/${r.id}.png" alt="${esc(r.name)}${tr('の引退カード')}" width="1200" height="630" loading="lazy"><span class="small"><b>${esc(r.name)}</b>　${esc(r.owner)}${tr('さんのカモ')}・${esc(trx(r.head))}${recentRank(r)}</span></a>`,
            )
            .join('')
        : `<section class="frame small center">${tr('まだ引退カードがありません')}</section>`
    }
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  app.querySelector('[data-back]')?.addEventListener('click', () => void goHome());
}

/** カモ図鑑。出会った見た目を番号順に並べ、育てたカモには印をつける。下に育てたカモの記録。 */
function albumScreen(notice = '', bad = false): void {
  const al = loadAlbum();
  const raisedLooks = new Set(al.raised.map((e) => e.look));
  const st = streak(al.days, date);
  const seen = al.seen.toSorted((a, b) => a - b);
  // 前に図鑑を見たときより後に出会ったカモに「NEW」（D262。レビューの「図鑑に NEW がない」）。見たら、いまの数を覚える
  const fresh = new Set(al.seen.slice(albumViewed()));
  setAlbumViewed(al.seen.length);
  // 記録を守る（ログイン・引き継ぎ）は、いちばん上に（D251。持ち主の「ホームの記録の中でいちばん上に」）
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('記録')}</div>
    ${guide('続けて遊んだ日・実績・出会ったカモ（図鑑）の記録')}
    ${
      online && login.providers.length
        ? `<section class="frame login-box"><h2>${tr('記録を守る')}</h2>
      <div class="small">${tr('{0} とつなぐと、端末を替えても、ブラウザのデータが消えても、同じ記録で続けられます。').replace('{0}', login.providers.map((p) => PROVIDER_NAME[p] ?? p).join(tr(' か ')))}<br><b>${tr('受け取るのはアカウントの番号だけ。名前・メール・写真は受け取りません。投稿もしません。')}</b></div>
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
    <button class="album-bar title-bar" data-titles><span class="dot">${px('trophy', 1)} ${tr('実績の一覧')}</span><span class="dot">${titleCount ? `${titleCount.earned}/${titleCount.total}` : ''}</span></button>
    <h2 class="dot album-head">${tr('カモ図鑑')} ${al.seen.length}/${LOOK_TOTAL}</h2>
    <section class="frame small center">${tr('連続')} <b class="hit">${dayCount(st.count)}</b>　${tr('育てたカモ')} ${al.raised.length}${tr('羽')}<br><span class="muted">${tr('一緒に走ったカモも図鑑に入ります。黄色の枠と右上の三角は、あなたが育てたカモ')}</span></section>
    <section class="frame">${seen.length ? `<div class="album-grid">${seen.map((l) => `<span class="album-cell ${raisedLooks.has(l) ? 'mine' : ''}${fresh.has(l) ? ' new' : ''}" title="#${String(l).padStart(LOOK_DIGITS, '0')} ${esc(lookLabel(l) || tr('ふつう'))}">${duck(l, 0, 2)}</span>`).join('')}</div>` : tr('<div class="small muted">まだいません。卵をかえして走らせましょう</div>')}</section>
    ${
      al.raised.length
        ? `<section class="frame"><h2>${tr('育てたカモ')}</h2><div class="btns one"><button class="btn dot" data-my-cards>${tr('自分の引退カードをすべて見る')}</button></div><table class="album-list">${al.raised
            .toReversed()
            .slice(0, ALBUM_RAISED_SHOW)
            .map(
              (e) =>
                `<tr><td>${duck(e.look, 0, 2)}</td><td>${esc(e.name)}<div class="owner">${e.eggNo && e.date < ALL_EGGS_FROM ? `${jpDay(e.date)}${tr(' おかわり')}` : `${jpDay(e.date)}${e.eggNo ? eggSuffix(e.eggNo) : tr('の週')}`}　${esc(e.strip)}</div></td><td class="r small">${esc(trx(e.head))}<div class="owner">${esc(tr(e.title))}</div>${e.id ? `<a class="card-link" href="/k/${e.id}">${tr('カードを見る')}</a>` : ''}</td></tr>`,
            )
            .join('')}</table></section>`
        : ''
    }
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome());
  app.querySelector('[data-titles]')!.addEventListener('click', () => void titlesScreen());
  app.querySelector('[data-my-cards]')?.addEventListener('click', () => void myCardsScreen());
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
      enPunct(`<div role="heading" aria-level="1" class="res-head dot">${tr('21:00 メインレース')}</div>
      <section class="frame small center">${tr('今夜の出走表は{t}に決まります。その日に G1 まで上がった人のカモが走ります（いなければ、みんなのカモのレース）。予想はそこから21時まで。', { t: jstTime(mv.openAt ?? v.closeAt) })}</section>
      <div class="go-dock"><button class="go dot" data-back>${tr('卵にもどる')}</button></div>`),
    );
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
async function hitCardScreen(date: string, race: string, kind: 'win' | TicketKind = 'win'): Promise<void> {
  mount(`<div class="boot">${tr('的中カードを作っています…')}</div>`);
  let h: { code: string; card: HitCard };
  try {
    // 毎時の予想レース（D227）は、予想の帳面の番号だけ送る
    h = await api<{ code: string; card: HitCard }>('/api/kamo/hitcard', race === 'main' ? { date, race, kind, lang } : { race, lang });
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

/** 的中カードの着地ページ（/h/合言葉。D167）: カードと、毎時の予想レースへの誘い。 */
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
      <section class="frame small center"><b class="hit">${esc(hitRare(h.card))}</b><br>${tr('毎時0分の予想レースを、だれでも無料で予想できます。当てた人が少ないほど、もらえる pt が多い。')}</section>`
        : `<section class="frame small center">${tr('カードが見つかりませんでした')}</section>`
    }
    ${inviteLine()}
    <div class="go-dock"><button class="go dot" data-play>${tr('予想レースに参加する')}</button></div>
    <div class="btns"><button class="btn dot" data-egg>${tr('今日の卵で遊ぶ')}</button></div>`);
  app.querySelector('[data-play]')!.addEventListener(
    'click',
    () => {
      count('land_play');
      history.replaceState(history.state, '', '/duck.html');
      void predictScreen(); // 毎時の予想レース（D348。前は版3でなくなった21時の予想の画面を開いていた）
    },
    { once: true },
  );
  app.querySelector('[data-egg]')!.addEventListener(
    'click',
    () => {
      history.replaceState(history.state, '', '/duck.html');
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
  const course = courseOf(v.race?.course ?? v.course ?? '');
  const weather = v.race?.weather ?? v.weatherOf ?? 'hare';
  const title = v.kind === 'cup' ? `KAMO CUP ${tr('本戦')}` : tr('G1 メインレース');
  // 出走表（走らせたあとは、残った組から）。倍率と人数は枠番の順
  const rows: CupEntry[] = v.race
    ? v.race.field.map((e, i) => ({ lane: e.lane, name: e.name, look: e.look, owner: e.owner ?? '', me: i === v.race!.me, places: [] }))
    : v.entries;
  const total = v.counts.reduce((a, b) => a + b, 0);
  mount(`
        <div role="heading" aria-level="1" class="res-head dot">${jpDay(v.date)}${tr('のメインレース')}</div>
    <section class="frame small center"><b>${esc(title)}</b><br>${
      v.closed
        ? `${tr('予想は締め切りました（')}${total}${tr('人が予想）。全員で同じレースを見ます')}`
        : `${v.kind === 'cup' ? (v.heats === 1 ? tr('人のカモだけの G1。今夜は本戦だけです。') : tr('人のカモだけの G1。今夜は{h}組で、いちばん上の組（本戦）を予想します。', { h: v.heats })) : tr('今夜の G1。前の日までの G1 のカモも走ります。')}<br>${tr('1羽を選んで予想します（1人1つ、100pt 分。外れても減りません）。締切')} <b>${jstTime(v.closeAt)}</b>`
    }</section>
    <section class="frame"><h2><span class="nobr">${esc(courseLabel(course))}</span> ${weatherTag(weather)}</h2>${courseBar(course)}
      <div class="opts-list bet-list">${rows
        .map(
          (e) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="${v.mine === e.lane}" ${v.closed ? 'disabled' : ''}>
        <span class="br-duck">${laneChip(e.lane)}${duck(e.me ? myLook(e.look) : e.look, e.lane, 2)}</span>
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
`);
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
      raceScreen(field, simulateRace(field, r.seed, course, r.weather, true, 'ryo', 1, raceGapOn(v.date), raceCapOn(v.date), raceTacticOn(v.date)), {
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

// ---------------------------------------------------------------- 予想する（毎時の予想レース・昼の KAMO CUP・21時。D217）

/** 予想の画面の1レース（src/server/kamopick.ts の PickRaceView）。 */
interface PickRace {
  race: string;
  kind: 'hourly' | 'sg';
  /** SG の予想レースの回か（D268）。 */
  sg?: boolean;
  startAt: string;
  closed: boolean;
  base: number;
  entries: CupEntry[];
  counts: number[];
  odds: number[];
  mine: number | null;
  course: string;
  weather: Weather;
  result: { field: Entrant[]; seed: number; order: number[]; winnerLane: number } | null;
  payout: number | null;
}

/** 予想の画面（src/server/kamopick.ts の PredictHub）。 */
interface PredictHub {
  now: string;
  next: PickRace;
  last: PickRace | null;
  /** ここ24時間に自分が予想して発走したレース（新しい順。D329。前のサーバーにはない）。 */
  history?: PickRace[];
  cups: PickRace[];
  /** 夜21時の予想レース（版3の日はない。D227）。 */
  night: { startAt: string; openAt: string; open: boolean; closed: boolean; mine: number | null; payout: number | null } | null;
}

/** サーバーから届いた予想の画面の中身か（形だけ確かめる）。 */
function isPredictHub(x: unknown): x is PredictHub {
  if (!x || typeof x !== 'object') return false;
  const o = x as Record<string, unknown>;
  const race = (r: unknown) => !!r && typeof r === 'object' && typeof (r as Record<string, unknown>).race === 'string';
  return typeof o.now === 'string' && race(o.next) && Array.isArray(o.cups) && (o.night === null || typeof o.night === 'object');
}

/**
 * 予想の画面のカモ柱（D267。持ち主の「予想にはカモ柱あったほうがいい。得意なコース形態も書いてほしい」）。
 * 1行目は戦績・近走・作戦、2行目はコンピューターの見立て（得意な区間・苦手な区間・得意な天気）。どれもなければ出さない。
 */
function entryFormHtml(f: EntryForm | undefined): string {
  if (!f) return '';
  const head = [
    f.runs !== null && f.wins !== null
      ? lang === 'en'
        ? `${f.wins}W ${f.runs}R`
        : `${f.runs}${tr('戦')}${f.wins}${tr('勝')}`
      : f.kind === 'star'
        ? tr('名物のカモ（G1 並み）')
        : '',
    f.recent.length ? `${tr('近走')} ${f.recent.map((p) => `<b class="rp${p === 1 ? ' win' : ''}">${placeStr(p)}</b>`).join(' ')}` : '',
    tr(TACTIC_LABEL[f.tactic]),
  ].filter(Boolean);
  const sec = (xs: Section[]) => xs.map((x) => tr(SECTION_LABEL[x])).join(lang === 'en' ? ', ' : '・');
  const fit = [
    f.strong.length ? `${tr('得意')} ${sec(f.strong)}` : '',
    f.weak.length ? `${tr('苦手')} ${sec(f.weak)}` : '',
    f.kind === 'star' && !f.strong.length && !f.weak.length ? tr('どの区間も同じ') : '',
    f.weather ? `${tr(WEATHER_LABEL[f.weather])}${tr('が得意')}` : '',
  ].filter(Boolean);
  return `<span class="kamo-form small"><span class="kf-head">${head.join(lang === 'en' ? ' · ' : '・')}</span>${fit.length ? `<span class="kf-fit">${fit.join(lang === 'en' ? ' · ' : '・')}</span>` : ''}</span>`;
}

/** 予想の画面の1レースの名前（「15:00 毎時の予想レース」「12:15 KAMO CUP（SG）」）。 */
const pickTitle = (v: PickRace): string =>
  `${jstTime(v.startAt)} ${v.sg ? tr('SG 予想レース（G1 を勝ったカモ）') : v.kind === 'hourly' ? tr('毎時の予想レース') : tr('KAMO CUP（SG）')}`;

/** 残り時間（「12:05」。分:秒）。 */
const countdownText = (ms: number): string => {
  const sec = Math.max(0, Math.ceil(ms / SECOND_MS));
  return `${Math.floor(sec / MINUTE_SEC)}:${String(sec % MINUTE_SEC).padStart(2, '0')}`;
};

/**
 * 発走の前のレース: 出走表から1羽を選ぶ（当たったらもらえる pt と、予想した人数つき）。
 * 倍率ではなく、もらえる pt で見せる（D260。レビューの「× 倍率が賭けごとっぽい」。サーバーの払い戻しと同じく、切り捨て）。
 */
function pickSection(v: PickRace): string {
  const course = courseOf(v.course);
  const total = v.counts.reduce((a, b) => a + b, 0);
  return `<section class="frame pick-race" data-pk-race="${esc(v.race)}"><h2>${esc(pickTitle(v))}</h2>
    <div class="small">${tr('発走まで')} <b class="dot" data-countdown="${esc(v.startAt)}">${countdownText(Date.parse(v.startAt) - Date.now())}</b>${tr('・当てた人が少ないほど、もらえる pt が多い')}</div>
    <div class="small muted"><span class="nobr">${esc(courseLabel(course))}</span> ${weatherTag(v.weather)}</div>${courseBar(course)}
    <div class="opts-list bet-list">${v.entries
      .map(
        (e) => `<button class="race-opt bet-row" data-pk="${esc(v.race)}|${e.lane}" aria-pressed="${v.mine === e.lane}">
      <span class="br-duck">${laneChip(e.lane)}${duck(e.me ? myLook(e.look) : e.look, e.lane, 2)}</span>
      <span><b>${esc(e.name)}</b>${e.me ? tr('<span class="tag yellow">あなた</span>') : ''}<span class="owner">${e.owner ? `${esc(e.owner)}${tr('さんのカモ')}` : starByName(e.name) ? tr('名物のカモ') : tr('CPU のカモ')}${placeCells(e.places)}${tr('・予想')} ${v.counts[e.lane - 1] ?? 0}${tr('人')}</span>${e.note ? `<span class="form-note">${esc(trx(e.note))}</span>` : ''}${entryFormHtml(e.form)}</span>
      <span class="mark dot"></span><span class="odds dot">${total ? `${pickPayout(v.base, v.odds[e.lane - 1] ?? 1)}pt` : '—'}</span></button>`,
      )
      .join('')}</div>
    <div class="small muted">${total ? '' : tr('まだだれも予想していません。最初の予想で、もらえる pt が出ます。')}${v.mine ? tr('{n}番を予想中（発走までは変えられます）', { n: v.mine }) : tr('1羽選ぶと予想できます')}</div></section>`;
}

/** 発走のあとのレース: 1着と、自分の予想の結果（当たりの pt）。結果のレースを見られる。 */
function pickDone(v: PickRace): string {
  const r = v.result;
  const win = r ? r.field.find((e) => e.lane === r.winnerLane) : undefined;
  const mine = v.mine === null ? tr('予想はしませんでした。') : pickOutcome(v);
  return `<section class="frame small pick-done" data-pk-done="${esc(v.race)}"><h2>${esc(pickTitle(v))}${tr('の結果')}</h2>
    ${win ? `<div class="pk-win">${tr('1着')} ${laneChip(win.lane)}${duck(win.look, win.lane, 2)} <b>${esc(win.name)}</b></div>` : `<div>${tr('発走のしたくをしています。少しあとで開いてください')}</div>`}
    <div>${mine}</div>
    ${r ? `<div class="btns one"><button class="btn dot" data-pk-see="${esc(v.race)}">${tr('結果のレースを見る')}</button></div>` : ''}</section>`;
}

/** 今夜21時の KAMO CUP の欄（予想は、これまでの21時の予想の画面で）。 */
function nightCard(n: NonNullable<PredictHub['night']>): string {
  const state = n.closed
    ? n.mine === null
      ? tr('予想は締め切りました。')
      : n.payout === null
        ? tr('{n}番を予想（集計中）', { n: n.mine })
        : n.payout > 0
          ? `<b class="hit">${tr('的中！')}</b> +${n.payout}pt`
          : tr('はずれ（{n}番）', { n: n.mine })
    : n.open
      ? n.mine === null
        ? tr('出走表が決まりました。締切は21:00')
        : tr('{n}番を予想中（発走までは変えられます）', { n: n.mine })
      : tr('出走表は{t}に決まります。予想はそこから21時まで', { t: jstTime(n.openAt) });
  return `<section class="frame small pick-night"><h2>${tr('21:00 KAMO CUP')}</h2><div>${state}</div>
    <div class="small muted">${tr('当たりは {b}pt × 倍率', { b: CUP_PICK_PT })}</div>
    <div class="btns one"><button class="btn yellow dot" data-final>${n.closed ? tr('21時のレースの結果') : tr('21時のレースを予想する')}</button></div></section>`;
}

/**
 * 予想する（D217）: 発走のあとのレースの結果（ひとつ前の毎時のレース・昼の KAMO CUP（SG））・次の毎時の予想レース（その場で1羽を選ぶ）・組が決まった昼の KAMO CUP（SG）・今夜21時。
 * 発走の時刻を過ぎたら、開き直して結果を出す。
 */
async function predictScreen(msg = '', keepScroll = false): Promise<void> {
  if (!online) {
    finalPractice();
    return;
  }
  const y = keepScroll ? window.scrollY : 0;
  if (!keepScroll) mount(tr('<div class="boot">予想のレースをひらいています…</div>'));
  let h: unknown = null;
  try {
    h = await api<unknown>('/api/kamo/predict');
  } catch {
    h = null;
  }
  if (!isPredictHub(h)) {
    finalPractice();
    return;
  }
  renderPredict(h, msg, y);
}

/**
 * 予想したレースの発走の通知の行（D261。持ち主の「発走時に通知してあげて見られるようにするべき」）。使えないブラウザでは出さない。
 * @param state わかっている状態（なければ調べる）
 * @param msg 下に出すまちがいの知らせ
 */
async function fillPush(row: HTMLElement, state?: PushState, msg = ''): Promise<void> {
  const st = state ?? (await pushState(lang));
  if (!app.contains(row)) return;
  const note = msg ? `<div class="small err">${esc(msg)}</div>` : '';
  row.innerHTML = enPunct(
    st === 'off'
      ? `<div class="btns one"><button class="btn yellow dot" data-push-on>${tr('発走したら通知で知らせる')}</button></div><div class="small muted">${tr('予想したレースが発走したとき、この端末に通知します（画面を閉じていても）')}</div>${note}`
      : st === 'on'
        ? `<div class="small push-on">${px('kuma', 1)}${tr('予想したレースが発走したら、この端末に通知します')}</div><div class="btns one"><button class="btn dot" data-push-off>${tr('通知をやめる')}</button></div>${note}`
        : st === 'need-install'
          ? `<div class="small muted">${tr('ホーム画面に置くと、発走の通知も受け取れます（共有ボタン →「ホーム画面に追加」）')}</div>`
          : st === 'denied'
            ? `<div class="small muted">${tr('通知はブラウザの設定で止められています。受け取るときは、ブラウザの設定でこのサイトの通知を許可してください')}</div>`
            : '',
  );
  // 状態が分かるまでは隠しておく（空の枠を見せない）。使えないブラウザでは出さない
  row.hidden = !row.innerHTML;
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

/**
 * 苦手を鍛える意味のひとこと（版9。D331）。手ごたえが「いまひとつ」（△）のときだけ。苦手な区間は、レースで余計に遅れ、鍛えると大きく伸びる。
 */
function weakHint(c: Career, mark: '◎' | '○' | '△'): string {
  return mark === '△' && rulesOfCareer(c) >= WEAK_RULES
    ? `<br><span class="small muted">${tr('苦手な区間ほど、鍛えると大きく伸びる（レースでの遅れも減る）')}</span>`
    : '';
}

/** 予想したことがあるかのしるし（D329。卵の画面で結果を見に行くのは、予想したことのある人だけ）。 */
const PICKED_KEY = 'kamo_picked';
/** 見た予想の結果（レースの番号。D329）。 */
const PICK_SEEN_KEY = 'kamo_pick_seen';
/** 見た予想の結果を覚えておく数（新しい分だけ）。 */
const PICK_SEEN_MAX = 60;

/** 予想したことを覚える。 */
function setPicked(): void {
  remember(PICKED_KEY, '1');
}

/** 見た予想の結果（レースの番号）。 */
function seenPicks(): string[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(PICK_SEEN_KEY) ?? '[]');
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

/** 予想の結果を見たことにする。 */
function markPicksSeen(races: string[]): void {
  if (!races.length) return;
  const all = [...new Set([...seenPicks(), ...races])].slice(-PICK_SEEN_MAX);
  remember(PICK_SEEN_KEY, JSON.stringify(all));
}

/** 予想の結果の1行（的中・はずれ・集計中）。 */
function pickOutcome(v: PickRace): string {
  if (v.mine === null) return '';
  return v.payout === null
    ? tr('{n}番を予想（集計中）', { n: v.mine })
    : v.payout > 0
      ? `<b class="hit">${tr('的中！')}</b> ${tr('{n}番', { n: v.mine })} +${v.payout}pt`
      : tr('はずれ（{n}番）', { n: v.mine });
}

/**
 * 卵の画面に、まだ見ていない予想の結果を知らせる（D329。持ち主の「予想したレースが見られるようにしてほしい」）。
 * 予想して閉じた人は、これまで自分の予想した回の結果を見る道がなかった。押すと予想の画面の「あなたの予想」へ。
 */
async function showPickNews(): Promise<void> {
  if (!online) return;
  try {
    if (localStorage.getItem(PICKED_KEY) !== '1') return;
  } catch {
    return;
  }
  try {
    const res = await fetch('/api/kamo/predict/results', { credentials: 'same-origin' });
    if (!res.ok) return;
    const body = (await res.json()) as { results?: unknown };
    const results = Array.isArray(body.results)
      ? body.results.filter((r): r is PickRace => !!r && typeof r === 'object' && typeof (r as PickRace).race === 'string')
      : [];
    const seen = new Set(seenPicks());
    const fresh = results.filter((r) => r.result && !seen.has(r.race));
    const box = app.querySelector<HTMLElement>('[data-pick-box]');
    const top = fresh[0];
    if (!box || !top?.result) return;
    const win = top.result.field.find((e) => e.lane === top.result?.winnerLane);
    box.innerHTML = enPunct(
      `<button class="frame small pick-news" data-pick-news><span class="dot pick-news-head">${esc(pickTitle(top))}${tr('の結果')}</span>${win ? `<span>${tr('1着')} ${laneChip(win.lane)}${duck(win.look, win.lane, 1)} <b>${esc(win.name)}</b></span>` : ''}<span>${pickOutcome(top)}${fresh.length > 1 ? `　${tr('ほか{n}件', { n: fresh.length - 1 })}` : ''}</span><span class="small muted">${tr('押すと、結果のレースを見られます')}</span></button>`,
    );
    box.querySelector('[data-pick-news]')?.addEventListener('click', () => {
      sfx('tap');
      void predictScreen();
    });
  } catch {
    /* 出さない */
  }
}

/** 予想したレースの発走の知らせの予約（ほかの画面にいるとき用。D261）。 */
let raceStartTimer: number | null = null;
/** 発走の知らせを、発走の時刻（この端末の時計で）に出すよう予約する（1時間より先・過ぎたものは予約しない）。 */
function watchRaceStart(startMs: number): void {
  if (raceStartTimer !== null) window.clearTimeout(raceStartTimer);
  raceStartTimer = null;
  const wait = startMs - Date.now();
  if (wait <= 0 || wait > HOUR_MS) return;
  raceStartTimer = window.setTimeout(() => {
    raceStartTimer = null;
    // 予想の画面にいるときは、その画面が自分で結果を出す
    if (app.querySelector('[data-pk-race], [data-pk-done]')) return;
    const el = document.createElement('button');
    el.type = 'button';
    el.className = 'race-start-toast dot';
    el.dataset.raceStart = '';
    el.innerHTML = `${tr('発走！')}<span class="small">${tr('予想したレースを見る')}</span>`;
    el.addEventListener('click', () => {
      el.remove();
      void predictScreen();
    });
    document.body.appendChild(el);
    sfx('levelup');
    window.setTimeout(() => el.remove(), RACE_START_TOAST_MS);
  }, wait + RACE_START_DELAY_MS);
}

/** 予想の画面を描く（y は描いたあとに戻すスクロールの位置）。 */
function renderPredict(h: PredictHub, msg: string, y: number): void {
  const skew = Date.parse(h.now) - Date.now();
  // 自分の予想の結果（D329）: ここ24時間に予想した回を「あなたの予想」に。ひとつ前の回が自分の予想した回なら、そちらにだけ出す
  const history = Array.isArray(h.history) ? h.history : [];
  const done = [...(h.last && !history.some((v) => v.race === h.last?.race) ? [h.last] : []), ...h.cups.filter((c) => c.closed)];
  markPicksSeen([...history, ...done].filter((v) => v.result).map((v) => v.race));
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('予想する')}</div>
    ${guide('1羽を選んで予想（無料）。当てた人が少ないほど、もらえる pt が多い')}
    <section class="frame small center">${tr('1羽を選んで予想します（1レースに1つ。無料で、外れても減りません）。当てた人が少ないほど、もらえる pt が多い。')}</section>
    <div class="small err center" data-pk-msg>${esc(msg)}</div>
    ${history.length ? `<section class="my-picks" data-my-picks><h2 class="dot my-picks-head">${tr('あなたの予想')}</h2>${history.map(pickDone).join('')}</section>` : ''}
    ${done.map(pickDone).join('')}
    ${pickSection(h.next)}
    ${h.next.mine !== null && !h.next.closed ? '<div class="frame small push-box" data-push-row hidden></div>' : ''}
    ${h.cups
      .filter((c) => !c.closed)
      .map(pickSection)
      .join('')}
    ${h.night ? nightCard(h.night) : ''}
    <div class="go-dock"><button class="go dot" data-back>${tr('卵にもどる')}</button></div>`);
  if (y) window.scrollTo(0, y);
  // 予想したレースの発走を知らせる（D261）: 通知の行と、ほかの画面にいるときの知らせ
  const pushRow = app.querySelector<HTMLElement>('[data-push-row]');
  if (pushRow) void fillPush(pushRow);
  if (h.next.mine !== null && !h.next.closed) watchRaceStart(Date.parse(h.next.startAt) - skew);
  // 発走までの残り時間を1秒ごとに。発走を過ぎたら開き直して結果を出す（1回だけ）
  let reloaded = false;
  const tick = () => {
    for (const el of app.querySelectorAll<HTMLElement>('[data-countdown]')) {
      const left = Date.parse(el.dataset.countdown ?? '') - (Date.now() + skew);
      el.textContent = countdownText(left);
      if (left <= 0 && !reloaded) {
        reloaded = true;
        void predictScreen('', true);
      }
    }
  };
  tick();
  const timer = window.setInterval(tick, SECOND_MS);
  stop = () => window.clearInterval(timer);
  app.querySelectorAll<HTMLButtonElement>('[data-pk]').forEach((b) =>
    b.addEventListener('click', async () => {
      const [race, lane] = (b.dataset.pk ?? '').split('|');
      app.querySelectorAll<HTMLButtonElement>('[data-pk]').forEach((x) => (x.disabled = true));
      try {
        const next = await api<unknown>('/api/kamo/predict/pick', { race, lane: Number(lane) });
        if (!isPredictHub(next)) throw new Error(tr('うまくいきませんでした。時間をおいてもう一度どうぞ'));
        sfx('tap');
        count('final_pick');
        setPicked();
        renderPredict(next, '', window.scrollY);
      } catch (e) {
        void predictScreen((e as Error).message, true);
      }
    }),
  );
  app.querySelectorAll<HTMLButtonElement>('[data-pk-see]').forEach((b) =>
    b.addEventListener(
      'click',
      () => {
        const v = [...history, ...done].find((x) => x.race === b.dataset.pkSee);
        const r = v?.result;
        if (!v || !r) return;
        const course = courseOf(v.course);
        // 見物人として見る（予想の画面のレースは、だれのシーズンにも入らない）
        const field = r.field.map((e) => ({ ...e, isPlayer: false }));
        raceScreen(
          field,
          simulateRace(
            field,
            r.seed,
            course,
            v.weather,
            true,
            'ryo',
            1,
            raceGapAt(Date.parse(v.startAt)),
            raceCapAt(Date.parse(v.startAt)),
            raceTacticAt(Date.parse(v.startAt)),
          ),
          {
            title: pickTitle(v),
            course,
            weather: v.weather,
            training: null,
            food: null,
            marks: [],
            bet: v.mine,
            betBase: v.base,
            odds: field.map((e) => v.odds[e.lane - 1] ?? 1),
            crowd: field.map((e) => v.counts[e.lane - 1] ?? 0),
            crowdName: tr('予想した'),
            // 当てたら的中カード（D227。「〇人中△人だけ」をシェア）
            hitOf: { date: '', race: v.race },
          },
        );
      },
      { once: true },
    ),
  );
  // 21時の欄は、21時の回がある日だけ（版3からはない。D227・D247）
  app.querySelector('[data-final]')?.addEventListener('click', () => void finalScreen(), { once: true });
  app.querySelector('[data-back]')!.addEventListener('click', () => void goHome(), { once: true });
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
        <div role="heading" aria-level="1" class="res-head dot">${jpDay(v.date)}${tr('の予想レース')}</div>
    <section class="frame small center">${
      v.closed
        ? `${tr('予想は締め切りました（')}${total}${tr('人が予想）。全員で同じレースを見ます')}`
        : `${tr('みんなのカモが走る予想レース。1羽を選んで予想します（1人1つ、100pt 分。締切までは変えられ、外れても減りません）。')}<br>${tr('締切')} <b>${closeLabel}</b>${tr('。結果は締切のあと、全員で同じレースを見ます')}`
    }</section>
    <section class="frame"><h2><span class="nobr">${esc(courseLabel(option.course))}</span> ${weatherTag(option.weather)}</h2>${courseBar(option.course)}${formGuide(field)}
      <div class="opts-list bet-list">${field
        .map(
          (e, i) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="${v.mine === e.lane}" ${v.closed ? 'disabled' : ''}>
        <span class="br-duck">${laneChip(e.lane)}${duck(e.look, e.lane, 2)}</span>
        <span><b>${esc(e.name)}</b><span class="owner">${esc(e.owner ?? '')}${tr('さんのカモ・')}${tr(TACTIC_LABEL[e.tactic ?? 'jizai'])}${e.record ? `・${recShort(e.record)}` : ''}${tr('・予想')} ${v.counts[i] ?? 0}${tr('人')}</span></span>
        <span class="mark dot">${markIcon(marks[i])}</span><span class="odds dot">${(v.odds[i] ?? 1).toFixed(1)}${tr('倍')}</span>${formHtml(forms[i]!, e)}</button>`,
        )
        .join('')}</div>
      <div class="small muted">${markLegend()}${tr('倍率は予想した人の数から（当てた人が少ないほど高い）。')}</div></section>
    ${
      v.closed && v.seed !== null
        ? tr('<div class="go-dock"><button class="go dot" data-see>結果のレースを見る</button></div>')
        : `<div class="go-dock"><button class="go dot" data-back>${v.mine ? `${v.mine}${tr('番を予想中。卵にもどる')}` : tr('1羽選ぶと予想できます')}</button></div>`
    }
`);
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
      raceScreen(
        field,
        simulateRace(field, v.seed!, option.course, option.weather, true, 'ryo', 1, raceGapOn(v.date), raceCapOn(v.date), raceTacticOn(v.date)),
        {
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
        },
      );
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
    <section class="frame"><h2><span class="nobr">${esc(courseLabel(option.course))}</span> ${weatherTag(option.weather)}</h2>${courseBar(option.course)}${formGuide(field)}
      <div class="opts-list bet-list">${field
        .map(
          (e, i) => `<button class="race-opt bet-row" data-b="${e.lane}" aria-pressed="false">
        <span class="br-duck">${laneChip(e.lane)}${duck(e.look, e.lane, 2)}</span>
        <span><b>${esc(e.name)}</b><span class="owner">${esc(e.owner ?? '')}${tr('さんのカモ・')}${tr(TACTIC_LABEL[e.tactic ?? 'jizai'])}${e.record ? `・${recShort(e.record)}` : ''}</span></span>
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
    raceScreen(field, simulateRace(field, option.seed, option.course, option.weather, true, 'ryo', 1, raceGapOn(date), raceCapOn(date), raceTacticOn(date)), {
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
function confirmRetire(c: Career, onCancel?: () => void): void {
  let done = false;
  const sheet = openSheet(
    tr('引退させる'),
    `<div class="retire-ask"><p>${tr('{name}を、本当に引退させますか？', { name: esc(c.name) })}</p><p class="small muted">${tr('引退すると、このカモはもう走れません。いまの戦績で引退カードになります。')}</p>
    <div class="btns"><button class="btn dot" data-no>${onCancel ? tr('やめる') : tr('まだ走る')}</button><button class="btn red dot" data-yes>${tr('引退させる')}</button></div></div>`,
  );
  sheet.querySelector('[data-no]')!.addEventListener('click', () => sheet.close());
  // やめたとき（やめる・閉じる・外を押す）は、呼んだところへもどす（D275。KAMO CUP のダイアログから来たとき、画面が先へ進めなくなっていた）
  if (onCancel)
    sheet.addEventListener('close', () => {
      if (!done) onCancel();
    });
  sheet.querySelector('[data-yes]')!.addEventListener(
    'click',
    () => {
      done = true;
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
  watchDayChange();
  initBackGuard(() => void goHome()); // スマホの「戻る」でゲームの外に出ない（D345）
  // 配信モード（D227 で外した）を前に入れた端末の印は消す
  forget('kamo_stream');
  try {
    const res = await fetch('/api/kamo/me', { signal: AbortSignal.timeout(ME_TIMEOUT_MS), credentials: 'same-origin' });
    if (res.ok) {
      count('open');
      openedOn = new Date(Date.now() + JST_OFFSET_MS).toISOString().slice(0, ISO_DATE_LEN);
      // 来た元（D270。5つの分け方だけ。アドレスは送らない）。ログインから戻ったとき・通知から開いたときは来た元を数えない（D275）
      const qs = new URLSearchParams(location.search);
      if (!qs.has('account') && !qs.has('from')) count(sourceOf(document.referrer, location.pathname, location.host));
      // 来た元のしるし（D320）: 投稿サイト・記事のリンクの ?via=itch など。決まったしるしだけ
      const via = viaOf(location.search);
      if (via) count(via);
      const me = (await res.json()) as { key?: unknown; today?: unknown };
      if (typeof (me as { operator?: unknown }).operator === 'string') operator = (me as { operator: string }).operator;
      // 決まりの版（D117）: サーバーのほうが新しければ、この画面は古い。開き直してもらう（古い決まりで走ると、サーバーではねられる）
      const rules = (me as { rules?: unknown }).rules;
      if (typeof rules === 'number' && rules > RULES_LATEST) {
        oldVersionScreen();
        return;
      }
      if (typeof (me as { contact?: unknown }).contact === 'string') contact = (me as { contact: string }).contact;
      beta = parseBeta((me as { beta?: unknown }).beta);
      adsMode = parseAds((me as { ads?: unknown }).ads);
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
    /* サーバーなし・オフライン。つながっていない知らせを出す（goHome） */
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
    history.replaceState(history.state, '', '/duck.html');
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
  // リスナー参戦の部屋のリンク（D243）
  const join = new URLSearchParams(location.search).get('join');
  if (join && online) {
    history.replaceState(history.state, '', '/duck.html');
    return joinRoomScreen(join);
  }
  // 発走の通知から来たら、予想の画面へ（D261）
  if (new URLSearchParams(location.search).get('from') === 'push' && online) {
    history.replaceState(history.state, '', '/duck.html');
    return predictScreen();
  }
  // 一緒に見る部屋のリンク（D143）は D227 で外した。前のリンクから来たら、ふつうのはじめの画面へ
  if (new URLSearchParams(location.search).has('watch')) history.replaceState(history.state, '', '/duck.html');
  const dl = /^\/c\/([0-9A-Za-z]{6})$/.exec(location.pathname);
  if (dl) {
    if (online) {
      season = await fetchSeason();
      if (season?.name && season.turns.length) career = seasonCareer(season);
    }
    return duelScreen(dl[1]!.toUpperCase());
  }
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
    <div>${tr('{0} とつなぐと、端末を替えても、ブラウザのデータが消えても、同じ記録で続けられます。').replace('{0}', login.providers.map((p) => PROVIDER_NAME[p] ?? p).join(tr(' か ')))}<br><b>${tr('受け取るのはアカウントの番号だけ。名前・メール・写真は受け取りません。投稿もしません。')}</b></div>
    <div class="btns">${login.providers.map((p) => `<a class="btn dot" href="/auth/${p}/start">${tr('{0} とつなぐ').replace('{0}', PROVIDER_NAME[p] ?? p)}</a>`).join('')}<button class="btn dot" data-guard-later>${tr('あとで')}</button></div>
    <div class="muted">${tr('このカードは、図鑑からいつでもひらけます。あとでつなぐときも図鑑から')}</div></section>`;
}

/**
 * 引退の画面の、記録を守る1行（D251。持ち主の「引退画面に入れる」）。大きな知らせ（guardNudge）を出さない回は、いつもこの1行を出す。
 * つないでいない・つなげる提供元があるときだけ。
 */
function guardLine(): string {
  if (!online || !login.providers.length || login.linked.length) return '';
  return `<div class="small center guard-line" data-guard-line>${tr('この記録を守る')}${tr('：')}${login.providers.map((p) => `<a class="link" href="/auth/${p}/start">${tr('{0} とつなぐ').replace('{0}', PROVIDER_NAME[p] ?? p)}</a>`).join(' ')}</div>`;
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

/**
 * お店（D103）: pt 専用のカードの飾り（買う・つける・はずす）と、着せ替えのかぶりもの（D214）と、最近の出し入れ。
 * pt は売り買いできず、ほかの人にも渡せない。着せ替えは絵だけで、強さ・点・順位は変わらない。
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
  mount(
    enPunct(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('お店')}</div>
    ${guide('レースの賞金でたまった pt で、見た目の品を買えます（強さは変わりません）')}
    <div data-shop-root>${shopBodyHtml(wallet)}</div>
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`),
  );
  app.querySelector('[data-back]')!.addEventListener('click', back);
  bindShop(app.querySelector<HTMLElement>('[data-shop-root]')!);
}

/** お店の中身（pt・カードの飾り・着せ替え・最近の出し入れ）。お店の画面と、どの画面からでも開けるお店のシート（D219）の両方で使う。 */
function shopBodyHtml(w: Wallet): string {
  const swatch = (colors: readonly string[]) => colors.map((c) => `<i class="sw" style="background:var(--${c})"></i>`).join('');
  const colorsOf = (id: string): string[] =>
    FRAME_COLORS[id] ? [FRAME_COLORS[id].outer, FRAME_COLORS[id].inner] : STAGE_STYLES[id] ? [STAGE_STYLES[id].sky, ...STAGE_STYLES[id].dots.slice(0, 2)] : [];
  const kindLabel = (r: Wallet['recent'][number]) =>
    r.kind === 'run'
      ? `${tr('引退の賞金・珍しさ pt')}（${esc(r.note ?? '')}）`
      : r.kind === 'prize'
        ? `${tr('レースの賞金')}（${esc(r.note ?? '')}）`
        : r.kind === 'final'
          ? `${tr('今夜の予想レースの的中')}（${r.ref}）`
          : // 毎時の予想レース（番号 h:日付:時）・昼の KAMO CUP（SG）（番号 sg:組）の的中（D217）
            r.kind === 'pick'
            ? `${tr('予想の的中')}（${r.ref.startsWith('h:') ? `${esc(r.ref.split(':').pop() ?? '')}:00 ${tr('毎時の予想レース')}` : tr('KAMO CUP（SG）')}）`
            : // D207 で外したファイナルレース・おかわりの卵の道具・pt のエサの、前の出し入れ
              r.kind === 'last'
              ? `${tr('ファイナルレースの予想の的中')}（${r.ref}）`
              : r.kind === 'buy'
                ? `${esc(tr(r.note ?? ''))}${tr('を買った')}`
                : r.kind === 'item'
                  ? tr('道具を使った')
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
  return `
    <section class="frame center"><div class="dot shop-pt">${w.pt} pt</div>
      <div class="small">${tr('pt は、レースの賞金（1戦ごと）・引退の珍しさ pt と、予想の的中でたまります。予想は無料で、外れても減りません。pt は売り買いできず、ほかの人にも渡せません')}</div></section>
    <section class="frame"><h2>${tr('カードの飾り（pt 専用）')}</h2><div class="small muted">${tr('つけた飾りは、引退カードとシェアの絵に描かれます')}</div>
      <div class="shop-list">${DECOS.filter((d) => d.slot !== 'hat')
        .map((d) => {
          const own = w.owned.includes(d.id);
          const on = w.equip[d.slot] === d.id;
          const btn = !own
            ? `<button class="btn mini" data-buy="${d.id}" ${w.pt < d.price ? 'disabled' : ''}>${d.price}pt ${tr('で買う')}</button>`
            : on
              ? `<button class="btn mini" data-unequip="${d.slot}">${tr('はずす')}</button>`
              : `<button class="btn mini" data-equip="${d.id}" data-slot="${d.slot}">${tr('つける')}</button>`;
          return `<div class="shop-row"><span class="sws">${swatch(colorsOf(d.id))}</span><span><b>${tr(d.name)}</b>${on ? `<span class="tag yellow">${tr('つけている')}</span>` : ''}<span class="small muted block">${tr(d.note)}</span></span>${btn}</div>`;
        })
        .join('')}</div><div class="small" data-shop-msg></div></section>
    ${hatShopHtml(w)}
    ${w.recent.length ? `<section class="frame small"><h2>${tr('最近の出し入れ')}</h2>${w.recent.map((r) => `<div class="pt-row"><span>${kindLabel(r)}</span><b class="${r.amount > 0 ? 'hit' : ''}">${r.amount > 0 ? '+' : ''}${r.amount}pt</b></div>`).join('')}</section>` : ''}
`;
}

/**
 * お店のボタンの動き（買う・つける・はずす）。買うときは、もう一度「買う」を押して決める（D219。持ち主の「間違えて選択すると戻れない」）。
 * 終わったら中身を描きなおし、上の pt の帯と、画面の自分のカモの絵（着せ替え）も合わせる。
 * @param render 描きなおす中身（お店ぜんぶ・着せ替えのシートは、かぶりものの欄だけ）
 */
function bindShop(root: HTMLElement, render: (w: Wallet) => string = shopBodyHtml): void {
  const post = async (path: string, body: unknown) => {
    const msg = root.querySelector('[data-shop-msg]');
    try {
      const res = await fetch(path, {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
      const r = (await res.json()) as Wallet & { error?: unknown };
      if (!res.ok) {
        if (msg) msg.textContent = typeof r.error === 'string' ? trx(r.error) : tr('できませんでした');
        return;
      }
      const before = wallet?.pt;
      wallet = r;
      sfx('reward');
      root.innerHTML = enPunct(render(r));
      bindShop(root, render);
      showPtBar(before);
      redrawMyDucks();
    } catch {
      if (msg) msg.textContent = tr('通信できませんでした');
    }
  };
  root.querySelectorAll<HTMLButtonElement>('[data-buy]').forEach((b) =>
    b.addEventListener('click', () => {
      if (b.dataset.ask) return void post('/api/kamo/shop/buy', { id: b.dataset.buy });
      // 1回目は確かめ: 「〇〇pt で買う？」と「やめる」
      const label = b.textContent;
      b.dataset.ask = '1';
      b.classList.add('yellow');
      b.textContent = tr('買う（{p}）', { p: label.replace(tr('で買う'), '').trim() });
      const no = document.createElement('button');
      no.type = 'button';
      no.className = 'btn mini';
      no.dataset.buyNo = '';
      no.textContent = tr('やめる');
      no.addEventListener('click', () => {
        delete b.dataset.ask;
        b.classList.remove('yellow');
        b.textContent = label;
        no.remove();
      });
      b.after(no);
    }),
  );
  root
    .querySelectorAll<HTMLButtonElement>('[data-equip]')
    .forEach((b) => b.addEventListener('click', () => void post('/api/kamo/shop/equip', { slot: b.dataset.slot, id: b.dataset.equip })));
  root.querySelector('[data-dress-shop]')?.addEventListener('click', () => void shopSheet());
  root
    .querySelectorAll<HTMLButtonElement>('[data-unequip]')
    .forEach((b) => b.addEventListener('click', () => void post('/api/kamo/shop/equip', { slot: b.dataset.unequip, id: null })));
}

/** どの画面からでも開けるお店（上の pt の帯から。D219: 持ち主の「レース中でもショップに行って賞金で何か買える」）。いまの画面はそのまま。 */
async function shopSheet(): Promise<void> {
  await refreshWallet();
  if (!wallet) return void shopScreen();
  const sheet = openSheet(tr('お店'), `<div class="shop-sheet" data-shop-root>${enPunct(shopBodyHtml(wallet))}</div>`);
  bindShop(sheet.querySelector<HTMLElement>('[data-shop-root]')!);
}

/** かぶりものを1つでも持っているか（今日のカモの画面に「着せ替え」を出すか。D258）。 */
function hasHats(): boolean {
  return !!wallet && HAT_DECOS.some((d) => wallet!.owned.includes(d.id));
}

/** 着せ替えのシート（D258。今日のカモの画面から。かぶりものを替える・生まれつきにもどす。お店へ行かなくてよい）。 */
async function dressSheet(): Promise<void> {
  await refreshWallet();
  if (!wallet) return;
  // 着せ替えのシートは、持っているかぶりものだけ（買うのはお店で。D259。レビューの「お店と同じ買うの一覧」）
  const owned = (w: Wallet) => hatShopHtml(w, true);
  const sheet = openSheet(tr('着せ替え'), `<div class="shop-sheet" data-shop-root>${enPunct(owned(wallet))}</div>`);
  bindShop(sheet.querySelector<HTMLElement>('[data-shop-root]')!, owned);
}

/**
 * お店の「着せ替え（かぶりもの）」の欄（D214）。いまのカモがそれぞれをかぶった絵・値段・買う／かぶるのボタンと、生まれつきにもどすボタン。
 * カモをまだ育てていなければ、ふつうのカモ（見た目 0）で見せる。ボタンの動きは shopScreen の data-buy・data-equip・data-unequip と同じ。
 * @param ownedOnly 持っているかぶりものだけ（今日のカモの画面の着せ替えのシート。D259）
 */
function hatShopHtml(w: Wallet, ownedOnly = false): string {
  const base = career?.look ?? 0;
  const rows = HAT_DECOS.filter((d) => !ownedOnly || w.owned.includes(d.id))
    .map((d) => {
      const own = w.owned.includes(d.id);
      const on = w.equip.hat === d.id;
      const btn = !own
        ? `<button class="btn mini" data-buy="${d.id}" ${w.pt < d.price ? 'disabled' : ''}>${d.price}pt ${tr('で買う')}</button>`
        : on
          ? ''
          : `<button class="btn mini" data-equip="${d.id}" data-slot="hat">${tr('かぶる')}</button>`;
      return `<div class="shop-row hat-row" data-hat="${d.id}"><span class="hat-pre">${duck(dressedLook(base, hatOfDeco(d.id)), 0, 2)}</span><span><b>${tr(d.name)}</b>${on ? `<span class="tag yellow">${tr('かぶっている')}</span>` : own ? `<span class="tag">${tr('持っている')}</span>` : ''}</span>${btn}</div>`;
    })
    .join('');
  return `<section class="frame" data-hat-shop><h2>${tr('着せ替え（かぶりもの）')}</h2><div class="small muted">${tr('あなたのカモの絵だけが変わります。強さ・点・順位は変わりません。引退カードにも描かれます')}</div><div class="small muted">${ownedOnly ? tr('かぶりものは、これから育てるカモにもかぶせます。いつでも替えたり、生まれつきにもどしたりできます。') : tr('かぶりものは、これから育てるカモにもかぶせます。いつでも替えたり、生まれつきにもどしたりできます（今日のカモの画面の「着せ替え」から）')}</div><div class="small err" data-shop-msg></div>
      <div class="shop-list">${rows}</div>
      ${w.equip.hat ? `<div class="btns"><button class="btn mini" data-unequip="hat">${tr('生まれつきにもどす')}</button></div>` : ''}${ownedOnly ? `<div class="center"><button type="button" class="link" data-dress-shop>${tr('お店で、ほかのかぶりものを見る')}</button></div>` : ''}</section>`;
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
  const row = (r: Row, rank: number) =>
    `<tr class="${r.me ? 'me' : ''}"><td class="dot">${rank}</td><td>${esc(r.duck)}${r.me ? `<span class="tag yellow">${tr('あなた')}</span>` : ''}<div class="small muted">${titleTag(r.title)}${esc(r.nick)}${tr('さん')}</div></td><td class="r"><span class="tag${r.stage === '優勝' ? ' yellow' : ''}">${esc(trx(r.stage))}</span></td><td class="r small">${r.races}${tr('戦')}</td></tr>`;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('今日の順位')}</div>
    ${guide('今日の1羽目のカモで決まる、今日の順位')}
    ${todayBar(date)}
    <section class="frame">${w?.rows.length ? `<table class="final week-table">${w.rows.map((r, i) => row(r, i + 1)).join('')}${w.mine && w.mine.rank > WEEK_TOP_ROWS ? `<tr><td colspan="4" class="center muted">…</td></tr>${row(w.mine, w.mine.rank)}` : ''}</table><div class="small">${tr('今日走っている人')} ${w.total}${tr('人')}</div>` : `<div class="small muted">${tr('今日は、まだだれも走っていません')}</div>`}
      <div class="small muted">${tr('上がったクラス → G1 の着順 → 重賞の賞金 → 上がった早さ の順。1戦ごとに入れかわり、毎日0時にリセット')}<br>${tr('引退カードの順位は、同じ卵を引退まで育てた人が3人からは「〇人中 △位」、30人からは「上位〇%」です')}</div></section>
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

/** 解除した実績の数（記録の画面の「実績の一覧」のボタンに出す。D226）。読めるまでは null。 */
let titleCount: { earned: number; total: number } | null = null;

/** 記録の欄の実績の数を書く（数えなおしたときも、欄があれば書きなおす。D226: 実績の欄は別に出さない）。 */
function renderTitleBar(v: TitlesView): void {
  const pick = v.titles.find((t) => t.id === v.pick);
  myTitle = pick?.name ?? null;
  titleCount = { earned: v.earned, total: v.total };
  const box = app.querySelector('[data-ach-count]');
  if (box) box.innerHTML = `${px('trophy', 1)}${tr('実績')} <b>${v.earned}</b>/${v.total}`;
}

/** もう知らせた実績（同じ実績を二重に知らせない。D194: 2つの読みが「見た」の記録より先に届くと、同じ実績が2回出た）。 */
const announced = new Set<string>();

/**
 * 新しく解除した実績を知らせる（Steam の実績解除のように。D166・D175）。画面の下（大きなボタンの上）に出し、上のボタンにかぶらない。
 * いくつも同時に解除したときは、1つの知らせにまとめる（D248。レビューの「知らせが上に出たままで、ボタンを隠す」）。
 */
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
  // まとめて1つ（いちばん珍しい実績を見出しに）
  const head = [...fresh].sort((a, b) => (a.rate || Infinity) - (b.rate || Infinity))[0]!;
  [head].forEach((t, k) =>
    setTimeout(() => {
      // 押せる知らせ（D219。持ち主の「実績解除しましたって出ると、押したくなる」）: 押すと、その実績のくわしいシート
      const el = document.createElement('button');
      el.type = 'button';
      el.className = `ach-toast${t.rate > 0 && t.rate < ACH_RARE_RATE ? ' rare' : ''}`;
      el.dataset.achToast = t.id;
      el.addEventListener('click', () => {
        el.remove();
        achSheet(t, v.earned, v.total);
      });
      el.innerHTML = enPunct(
        `<span class="ach-icon">${px('trophy', ACH_ICON_SCALE)}</span><span><span class="small dot">${tr('実績解除')}${fresh.length > 1 ? ` ×${fresh.length}` : ''}</span><b class="dot">${esc(trx(t.name))}${fresh.length > 1 ? `<span class="small">${tr('ほか')}</span>` : ''}</b><span class="small muted">${t.rate > 0 && t.rate < ACH_SHOW_RATE ? tr('全体の {r}% が解除', { r: t.rate }) : ''}</span></span>`,
      );
      layer.appendChild(el);
      sfx('levelup');
      setTimeout(() => el.classList.add('out'), ACH_TOAST_OUT_MS);
      setTimeout(() => el.remove(), ACH_TOAST_REMOVE_MS);
    }, k * ACH_TOAST_GAP_MS),
  );
}

/**
 * 解除した実績のくわしいシート（D219）: 大きなトロフィーと紙ふぶき・実績の名前・解除の条件・解除した人の割合・集めた数。
 * 名前の横に出す（称号にする）ボタンと、実績の一覧へのボタン。いまの画面はそのまま。
 */
function achSheet(t: TitlesView['titles'][number], earned: number, total: number): void {
  const rare = t.rate > 0 && t.rate < ACH_RARE_RATE;
  const sheet = openSheet(
    tr('実績解除'),
    enPunct(`<div class="ach-detail${rare ? ' rare' : ''}" data-ach-detail>
      <div class="ach-burst" aria-hidden="true">${Array.from({ length: ACH_CONFETTI }, (_, k) => `<i class="cf c${k % ACH_CONFETTI_COLORS}" style="--k:${k}"></i>`).join('')}<span class="ach-big">${px('trophy', ACH_SHEET_SCALE)}</span></div>
      <b class="dot ach-name">${esc(trx(t.name))}</b>
      <div class="small">${esc(trx(t.note))}</div>
      <div class="small muted">${t.rate > 0 ? tr('全体の {r}% が解除', { r: t.rate }) : tr('いちばん乗り！ まだだれも解除していなかった')}${rare ? `<span class="tag red">${tr('レア')}</span>` : ''}</div>
      <div class="small">${tr('集めた実績')} <b class="dot">${earned}/${total}</b></div>
      <div class="btns"><button class="btn yellow dot" data-ach-pick>${tr('名前の横に出す')}</button><button class="btn dot" data-ach-list>${tr('実績の一覧へ')}</button></div>
      <div class="small" data-ach-msg aria-live="polite"></div></div>`),
  );
  sfx('levelup');
  sheet.querySelector('[data-ach-pick]')!.addEventListener('click', async (ev) => {
    const b = ev.currentTarget as HTMLButtonElement;
    b.disabled = true;
    try {
      await api('/api/kamo/titles/pick', { id: t.id });
      myTitle = t.name;
      sheet.querySelector('[data-ach-msg]')!.textContent = tr('名前の横に出しました（今日の順位やシェアに出ます）');
    } catch {
      b.disabled = false;
      sheet.querySelector('[data-ach-msg]')!.textContent = tr('通信できませんでした');
    }
  });
  sheet.querySelector('[data-ach-list]')!.addEventListener('click', () => {
    sheet.close();
    void titlesScreen();
  });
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
    ${guide('条件を満たすと解除。名前の横に出せます')}
    <section class="frame small center">${tr('解除した実績から1つ選ぶと、名前の横（今日の上位）とシェアの文に出ます')}${msg ? `<div class="err">${esc(msg)}</div>` : ''}</section>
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
    // 最近引退したカモ（D329）の入口は、育てたことのある人にだけ（はじめての人の最初の画面には足さない）
    const recent =
      loadAlbum().raised.length > 0 ? `<div class="btns one"><button class="btn dot" data-recent-cards>${tr('最近引退したカモ')}</button></div>` : '';
    if (!box || (!h.entries?.length && !recent)) return;
    box.innerHTML = enPunct(
      `${h.entries?.length ? `<section class="hall"><div class="hall-title dot">${tr('昨日の殿堂')}</div>${h.entries.map((e, i) => `<div class="hall-row"><span class="hall-rank dot r${i + 1}">${i + 1}</span>${duck(Number(e.look) || 0, 0, 2, i === 0 ? 'joy' : 'run1')}<span><b>${esc(String(e.name))}</b><span class="owner">${esc(String(e.owner))}${tr('さんのカモ')}・${esc(trx(String(e.head)))}</span></span></div>`).join('')}</section>` : ''}${recent}`,
    );
    box.querySelector('[data-recent-cards]')?.addEventListener('click', () => void recentCardsScreen(), { once: true });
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
  /** 本物のプレイヤーの中での着と人数（D342）。 */
  place: { n: number; of: number } | null;
}

/**
 * 引退したカモの手順をサーバーに送る（サーバーが再現して結果を決め、保存する）。
 * @returns 保存された記録の番号（送れなければ null）
 */
async function submitRun(c: Career): Promise<Saved | null> {
  if (!quizLog || turnLog.length === 0) return null;
  count('retire');
  const payload = { date: c.date, eggNo: c.eggNo, name: c.name, turns: turnLog, quiz: quizLog, lang, ...(retiredByPlayer ? { retire: true } : {}) };
  retiredByPlayer = false;
  // 前のおかわりの卵の途中の保存（D207 で使わなくなった）が残っていれば消す（送れなければ、送り直しの列に入れる）
  forget('kamo_progress');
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
    const row = (await res.json()) as Record<string, unknown> & { rank?: { total?: unknown } | null };
    if (typeof row.id !== 'number' || typeof row.top_percent !== 'number' || typeof row.trials !== 'number') return null;
    const total = typeof row.rank?.total === 'number' ? row.rank.total : 0;
    const place = typeof row.rank_place === 'number' && typeof row.rank_total === 'number' ? { n: row.rank_place, of: row.rank_total } : null;
    return { id: row.id, total, topPercent: row.top_percent, trials: row.trials, real: row.rank_kind === 'real', place };
  } catch {
    return null;
  }
}

/** シェアの着地ページ（/k/番号）。その人の引退カードを見せて、今週の卵へ誘う。 */
async function landingScreen(id: number): Promise<void> {
  count('land');
  mount(tr('<div class="boot">引退カードをひらいています…</div>'));
  let run: { name?: unknown; head?: unknown; mine?: unknown } | null = null;
  try {
    const res = await fetch(`/api/kamo/run/${id}`, { credentials: 'same-origin' });
    if (res.ok) run = (await res.json()) as { name?: unknown; head?: unknown; mine?: unknown };
  } catch {
    run = null;
  }
  const name = typeof run?.name === 'string' ? run.name : '';
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${name ? `${esc(name)}${tr('の引退カード')}` : 'KAMO CUP'}</div>
    ${run ? `<section class="retire card-img"><img class="card-png" src="/og/k/${id}.png" alt="${esc(name)}${tr('の引退カード')}" width="1200" height="630"></section>` : tr('<section class="frame small center">カードが見つかりませんでした</section>')}
    ${inviteLine()}
    <section class="frame small center">${tr('お金を賭けない、ドット絵のカモレース。毎日の卵を、その日のうちに未勝利から G1 へ。')}<br>${tr('G1 を勝つと、最後の1戦の KAMO CUP へ。')}<br>${tr('1戦1分ほど、登録なし。')}</section>
    ${run?.mine === true ? `<div class="btns one"><button class="btn dot" data-my-cards>${tr('自分の引退カードをすべて見る')}</button></div>` : ''}
    <div class="go-dock"><button class="go dot" data-play>${tr('今日の卵で遊ぶ')}</button></div>`);
  // 自分のカモのカードなら、ほかの引退カードへ（D297）
  app.querySelector('[data-my-cards]')?.addEventListener('click', () => {
    history.replaceState(history.state, '', '/duck.html');
    void myCardsScreen();
  });
  app.querySelector('[data-play]')!.addEventListener(
    'click',
    () => {
      count('land_play');
      history.replaceState(history.state, '', '/duck.html');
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
for (const type of ['error', 'unhandledrejection']) window.addEventListener(type, showCrash);

void boot();
