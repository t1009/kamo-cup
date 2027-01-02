/**
 * KAMO CUP（カモカップ）の試作。カモのレース（サーバーなしで動く）。1ゲーム約3分。
 * 今週の卵 → かえる（名前をつける）→ 1日1戦: レースを選ぶ → 調教（アニメと手ごたえ）→ エサ（アニメと反応）→ 出走 → 今週の画面
 * → 未勝利戦・L は1着で上のクラス、重賞は G3 の1着か G2 の2着以内で G1 へ（D410。前は収得賞金。D112）→ 7戦か G1 優勝で終わり → 読み当て → 引退カード（画像）。D106
 * 相手のカモは、ほかの人のカモの記録（ゴースト）として走る（試作では持ち主の名前は架空）。
 */
import '../style.css';
import './duck.css';
import './stage.css';
import { COLORS, esc, px } from '../ui.ts';
import { enPunct, lang, t as tr } from './i18n.ts';
import { screenHold } from './hold.ts';
import { adBreak, isMaidenEscape, parseAds, type AdsMode } from './ads.ts';
import { raceHighlight } from '../../core/duckhighlight.ts';
import { chooseLater, initPwa, installWay, isIos, promptInstall, whenInstallable } from './pwa.ts';
import { trx } from './trx.ts';
import { wazaNote } from '../../core/duckwaza.ts';
import { kotsuPips, wazaChips, wazaEffect, wazaRankTag } from './waza-view.ts';
import { retireRuleText } from './retire-view.ts';
import { tomorrowStreak, tomorrowWaitHtml, yesterdayHtml, yesterdaySlot, yesterdayWaitHtml, type WaitingView } from './tomorrow-view.ts';
import { foodChip, foodChoices, foodFx, fxHtml, type Fx } from './food-chips.ts';
import { playSpeed } from './race-speed.ts';
import { paceHintHtml } from './pace-hint.ts';
import { fitFood, foodFitLine, foodGrowLine } from './food-fit.ts';
import { TACTIC_PLAIN } from './tactic-words.ts';
import { motivationChangeText, ptsHtml } from './stage-view.ts';
import { growthNews } from './practice-view.ts';
import { mateOf } from './mate.ts';
import { eventPart, hiddenHtml, isTold, luckyFeel, tiredBy } from './luck-view.ts';
import { tiredCause, tiredEnd, tiredNow, tiredRan } from '../../core/ducktired.ts';
import { restNeed, tiredSay, tiredTagHtml } from './tired-view.ts';
import { cardBars } from './win-bars.ts';
import { leanLine, stageRivals } from './side-view.ts';
import { leanSeen } from '../../core/ducklean.ts';
import { bindField, columnOf, fieldBoardHtml, lockField } from './field-view.ts';
import { markIcon } from './mark-icon.ts';
import { planTurnCond } from '../../core/duckturn.ts';
import { pendingRuns, setPendingRuns } from './pending-runs.ts';
import { postRun, type Saved } from './run-post.ts';
import { enterGame, initBackGuard, startPlaying } from './back.ts';
import { jstToday, staleDay, watchNewDay } from './new-day.ts';
import { loadFontsOnce } from './fonts.ts';
import { photoItem, talkItem } from './talk-line.ts';
import { bakeHtml, sectionGrowth, surpriseHtml } from './wonder-view.ts';
import { showAwakeCut, showCut } from './cut-in.ts';
import { isSurprise } from '../../core/duckwonder.ts';
import { eventSfx } from './talkqueue.ts';
import { cardHtml, showsTall, tallCard } from './card-show.ts';
import { runCaption, showShot } from './caption.ts';
import { laneChip } from './lane-chip.ts';
import {
  GOING_LABEL,
  GOING_NOTE,
  goingOf,
  foodAvailable,
  foodRaceEffect,
  ALL_COURSES,
  feed,
  careerScore,
  ghostCareer,
  ghostEnough,
  motivationAfterRace,
  newCareer,
  nextField,
  raceOptions,
  rarityPoints,
  topPercentOf,
  PACE_RULES,
  WEAK_RULES,
  simulateRace,
  trainingFeel,
  canPickTactic,
  careerV2,
  ALL_EGGS_FROM,
  practiceOf,
  hashSeed,
  trainedSection,
  traitChoices,
  traitHint,
  motivationPrep,
  MOTIVATION_SPEED,
  FOOD_LABEL,
  PLAIN_FOODS,
  QUIRK_LABEL,
  QUIRK_NAME,
  SECTION_LABEL,
  SECTIONS,
  STAGE_LABEL,
  WAZA_MAX,
  WAZA_NAME,
  WAZA_RANK,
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
  nextIsStakesTrial,
  STAKES_TRIAL_LAST,
  countsForRank,
  retireRisk,
  classIndex,
  FOOD_LIKE_RULES,
  CLASS_LABEL,
  finalName,
  raceTitle,
  courseById,
  courseLength,
  SEX_LABEL,
  sexOf,
  type Lineage,
  RULES_LATEST,
  KUSE_NAME,
  type Kuse,
  CLASS_ORDER,
  GRADE_EARN,
  maidenLimit,
  recordLine,
  recordParts,
  sectionOrder,
  DAY_RACES_MAX,
  countOf,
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
  type Food,
  type FoodMood,
  type Going,
  type Motivation,
  type Quirk,
  type RaceOption,
  type RaceResult,
  type Tactic,
  type Training,
  type Weather,
  dressedLook,
  bornLook,
} from '../../core/duckrace.ts';
import { cardImagePath } from '../../core/cardimage.ts';
import { RETIRED_GUIDE, RETIRED_TITLE, retiredHtml, type RetiredOrder } from './retired-view.ts';
import { headTone, reachWords } from '../../core/duckhead.ts';
import { checkDuckName, DUCK_NAME_MAX, heirNames } from '../../core/duckname.ts';
import { RARE_TOP, rankWords } from '../../core/duckrank.ts';
import { answerText, careerAnswer } from '../../core/duckanswer.ts';
import { remember, forget } from './store.ts';
import { HOME_PATH_RE, ME_KEY_RE, takeMeTimeout, waitServerBack } from './offline-retry.ts';
import { weekEvent } from '../../core/duckevent.ts';
import { addDay, addRaised, addSeen, emptyAlbum, mergeAlbum, parseAlbum, streak, type Album } from '../../core/duckalbum.ts';
import { LOOK_KINDS, lookNo } from '../../core/ducklooks.ts';
import wordsJson from '../../../content/words.json';
import { duckSvg, lookName, type Frame } from './look.ts';
import { playRace } from './race-view.ts';
import { courseLabel, fitRace, mineIsHigh, moveOf, orderHtml, photoHtml, raceHtml, speedLabel, type OrderSeen } from './race-screen.ts';
import { castEvents } from '../../core/duckcast.ts';
import { shownHead } from '../../core/duckending.ts';
import { crownedNow, retireReasons } from '../../core/duckfarewell.ts';
import { proudest } from '../../core/ducktitles.ts';
import { storyOf } from '../../core/duckstory.ts';
import { barHtml, bindBar, guide, guideOn, setBarTitle } from './bar-view.ts';
import { sayText } from './say-view.ts';
import { bubbleHtml, endSky, MOOD_HEAT, setBubble, stageHtml, startStage, warnBubbleHtml, whoHtml } from './scene-view.ts';
import { HATCH_H, HATCH_W, startHatch } from './hatch.ts';
import { EGG_SCALE } from './egg-scale.ts';
import { bgm, play as sfx } from './sound.ts';
import { PAGE_PATH, PAGE_TITLE, eggIntro, eggTips, pageHtml, type PageKind } from './pages.ts';
import { oddsMarks, simOdds } from '../../core/duckodds.ts';
import { clockText, clockTotal, tableGap } from '../../core/duckclock.ts';
import { sourceOf, viaOf } from '../../core/duckcount.ts';
import { postUrl } from './post-url.ts';
import { count, sendCount } from './count.ts';
import { afterTouch, firstTouch } from './touched.ts';
import { ENGLISH_NAMES, englishName } from '../../core/ducknames-en.ts';
import { suggestName } from '../../core/ducknamesuggest.ts';
import { demeanor } from '../../core/duckpaddock.ts';
import { autoFood as pickAutoFood, autoOption, foodKnowledge } from '../../core/duckauto.ts';
import { trainAdvice, trainTip, type TipContext } from '../../core/duckpreptip.ts';
import { tailRun } from '../../core/streak.ts';
import { refreshTips, trainAdviceHtml } from './preptip.ts';
import { triesNews } from './tries-view.ts';
import { finalAskHtml, g1RunTag, isFinalName, nextFinal, nextFinalNobr, ticketText, winShout } from './final-view.ts';
import { behindText, finalLine, outLines, moodChangeHtml, moodMark, motivationTag, riskLine, statusStripHtml, trustHearts } from './status.ts';
import { bindMore, moreHtml, placeRowsHtml, placeSummaryHtml, reviewHtml, timeHtml } from './reason-view.ts';
import { placeReason } from '../../core/duckreason.ts';
import { growthLine, growthNewsHtml, growthSay, maidenRule } from './growth-view.ts';
import { growthNote, MARK_CLASS, memoHtml, setMemoOpen, trustNextText, trustUpText } from './memo-view.ts';
import { loadRomaji, romajiRace, shownName } from './name-en.ts';
import { favoriteSlot, markTags, ownerText, raceNews, recTag, showFavorites } from './favorite-view.ts';
import { autoBoxHtml, bindPlans, planCardsHtml, planFeel, staminaNews, planGuide, showChoice, splitRisks, tacticCell } from './plan-view.ts';
import { eggSprite, nestBornHtml, nestLineHtml, nestStripHtml, nestGainHtml, showNest, starNewsHtml, type Nest } from './nest-view.ts';
import { aimed, cardGain, fieldStage, memoOf, planCards, tacticChoices, type PlanCard } from '../../core/duckplan.ts';
import { firstG1Course, polishCond } from '../../core/duckgoal.ts';
import { afterRace } from './reason-more.ts';
import { g1Closer } from './closer-view.ts';
import { noteUpset, recalled, upsetPlaque, upsetSaid } from './upset-view.ts';
import { easeOf, isFirstDuck } from './ease-view.ts';
import { startTopDemo, TOP_DEMO_SCALE, topDemoHtml } from './top-demo.ts';
import { duckTitle, eggTitle, topHeadHtml, topStepsHtml } from './top-view.ts';
import { courseBar, dayGoalHtml, goalNoteHtml, goalOf, polishNews } from './goal-view.ts';
import { FAVORITE_RULES, NEST_RULES, nextDay, PLAN_RULES, rulesFor, TIRED_RULES } from '../../core/duckrules.ts';
import { isDebutRace } from '../../core/duckyoung.ts';
import { INVITE_PT, DECOS, FRAME_COLORS, HAT_DECOS, STAGE_STYLES, hatOfDeco } from '../../core/duckshop.ts';
import {
  careerHead,
  careerTag,
  playTurn,
  quizHits,
  trainKotsu,
  turnSeed,
  TRAININGS,
  type QuizAnswer,
  type TurnChoice,
  type TurnOutcome,
} from '../../core/duckturn.ts';
import { DEFAULT_PREP, HANDICAP_BACK, HCAP_LABEL, handicapStep, type VersusPrep } from '../../core/duckversus.ts';
import type { KamoCardData } from '../../pixel/kamo-card.ts';
import { optionFit, raceKeyLine, raceReview, recommendedTraining, tacticAdvice, trustOf, TRUST_FOR, TRUST_MAX, type Clues } from '../../core/duckmemo.ts';
import { careerTitle } from '../../core/ducktitle.ts';
import { playQuiz, quizHtml } from './quiz-view.ts';
import { keepQuiz, keptQuiz, quizOf } from './quiz-progress.ts';
import { weatherTag } from './weather-tag.ts';
import { endingHtml, playEnding } from './ending-view.ts';
import {
  ACH_TOAST_GAP_MS,
  ACH_TOAST_OUT_MS,
  ACH_TOAST_REMOVE_MS,
  BUSY_DELAY_MS,
  CARD_GIF_DELAY_MS,
  FETCH_RETRY_WAIT_MS,
  FETCH_TIMEOUT_MS,
  ISO_DATE_LEN,
  MATCH_DONE_PAUSE_MS,
  MATCH_DOTS_STEP_MS,
  MATCH_MIN_MS,
  MATCH_ROW_STEP_MS,
  MATCH_TIMEOUT_MS,
  PAINT_WAIT_MS,
  RACE_END_PAUSE_MS,
  prepWait,
  AUTO_GO_DELAY_MS,
  PT_POP_MS,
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
/** 読み当てのカモの絵の拡大。 */
const DUCK_SCALE_ANSWER = 7;
/** カモのドット絵の倍率: 今日のカモの欄・レース結果の見出しのカモ。 */
const DUCK_SCALE_CARD = 4;
/** カモのドット絵の倍率: 小さな枠の中のカモ。 */
const DUCK_SCALE_SMALL = 3;
/** 画面の下にとまる「次へ」の高さ（CSS ピクセル。結果の絵の高さを決めるとき、わけの1行が隠れないように引く）。 */
const GO_DOCK_H = 92;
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

/** 着順のマスの色分けの数（1〜3着と、4着以下はまとめて同じ色）。 */
const STRIP_PLACE_CLASSES = 4;
/** 先行が多いとみる羽数（これ以上で、前が競り合ってばてやすい）。 */
const SENKO_CROWD = 3;

/** マッチング中の「...」の点の数の上限（1〜この数をくり返す）。 */
const MATCH_DOTS_MAX = 3;
/** ゴーストと比べるとき、1回の描画のあいだに比べる羽数（1羽が8〜10戦走るので、少しずつ。D284）。 */
const GHOST_STEP = 4;
/** ログインの案内を強めに出す、育てたカモの数（これ以上）。 */
const GUARD_NUDGE_RAISED = 10;
/** 気質の値の幅（-2〜2。答え合わせの目盛りの両はし。コアと同じ）。 */
const STAT_MAX = 2;

/** ひとことに添える、いまの画面の見出しの文字数の上限。 */
const FEEDBACK_SCREEN_MAX = 40;
/** カモ図鑑で、育てたカモを出す数の上限（新しい順）。 */
const ALBUM_RAISED_SHOW = 60;
/** 引きつぎのコードを、見やすく2つに分けて出すときの前半の文字数。 */
const TRANSFER_CODE_HALF = 4;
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

/** 調教の手ごたえの印ごとの、光る星の数。 */
const FEEL_STARS = { '◎': 3, '○': 2, '△': 1 } as const;
/** エサの反応ごとの、印の色分けの番号（CSS の m1〜m3）。 */
const MOOD_CLASS: Record<FoodMood, number> = { love: 1, normal: 2, sulk: 3 };

const app = document.getElementById('app')!;
/** 次の画面を待つあいだの、押し止め（D463）。 */
const hold = screenHold(app, tr('準備中…'));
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
  return d && /^\d{4}-\d{2}-\d{2}$/.test(d) && !Number.isNaN(Date.parse(`${d}T00:00:00Z`)) ? d : jstToday();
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
  const xUrl = postUrl(text, url);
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
interface SeasonView extends WaitingView {
  week: string;
  today: string;
  /** その日の何羽目の卵か（0 が1羽目。引退したあとに次の卵を割ると1つ進む。D213）。 */
  eggNo: number;
  day: number;
  name: string | null;
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  /** 割った巣の卵（ふつうの卵なら null。D396）。 */
  lineage: Lineage | null;
  races: number;
  slots: { slot: number; how: string }[];
  owed: number;
  todayFree: boolean;
  preFree: number;
  missed: number;
  advance: boolean;
  joined: number;
  finished: boolean;
  runId: number | null;
  last: {
    week: string;
    eggNo: number;
    name: string;
    turns: TurnChoice[];
    matches: Record<string, Rival[]>;
    lineage: Lineage | null;
    /** 引退の記録の番号（読み当てだけがまだのとき。D387）。 */
    runId: number | null;
  } | null;
}
let season: SeasonView | null = null;
/** 割る前に選んだ巣の卵（サーバーが決めた形。D396）。 */
let pendingLineage: Lineage | null = null;
/** 選んだ巣の卵の保存（割れたときは、これが終わってから読み直す）。 */
let nestSaving: Promise<unknown> = Promise.resolve();
/** 卵が割れはじめた（ここからは卵を選びなおせない。割れたときに読む卵と、サーバーの卵をそろえるため。D136）。 */
let nestLocked = false;

/** シーズンのようすを読む（つながらなければ null）。 */
async function fetchSeason(): Promise<SeasonView | null> {
  if (!online) return null;
  try {
    const res = await fetch('/api/kamo/season', { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS), credentials: 'same-origin' });
    return res.ok ? ((await res.json()) as SeasonView) : null;
  } catch {
    return null;
  }
}

/** サーバーに POST して、シーズンのようすを受け取る（うまくいかなければ、画面に出せる文を返す）。 */
async function seasonPost(path: string, body: unknown): Promise<string | null> {
  try {
    const signal = AbortSignal.timeout(FETCH_TIMEOUT_MS);
    const res = await fetch(path, {
      method: 'POST',
      signal,
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
    const r = (await res.json()) as SeasonView & { error?: unknown };
    if (!res.ok) return typeof r.error === 'string' ? trx(r.error) : tr('うまくいきませんでした');
    season = r;
    if ((r as { invite?: unknown }).invite) invitePt = 0;
    return null;
  } catch {
    return tr('通信できませんでした');
  }
}

/** 出走の知らせが、返事が届かなかっただけで、サーバーには残っているか（残っていれば、もう一度送らずにレースを見せる。D463）。c は走る前のカモ。season も読み直す。 */
async function turnArrived(c: Career): Promise<boolean> {
  const v = await fetchSeason();
  season = v ?? season;
  return v?.week === c.date && v.eggNo === c.eggNo && v.turns.length === c.races.length + 1;
}

/** サーバーが、もうそのカモの次の日の卵になっているか（D464。?date= で日付を決めたときは見ない）。 */
const nextDayCame = (c: Career): boolean => !dateParam && season !== null && season.week !== c.date;

/** そのカモの日が終わって、もう走れないか（D464。0時から10分は、前の日のカモでも走れる）。 */
const dayOver = (c: Career): boolean => nextDayCame(c) && staleDay(c.date, 'duck');

/** 日が変わったので、今日の卵に替える（D464。前の日のカモは、goHome が引退の記録にする）。卵の画面で、替わったわけを1回だけ出す。 */
function toNewDay(): Promise<void> {
  dayTurnedNote = `<div class="small center" role="status" data-day-turned>${tr('日が変わったので、今日の新しい卵です')}</div>`;
  return goHome();
}
/** 日が変わって画面を替えたときの1行（卵の画面に1回だけ出す。なければ空）。 */
let dayTurnedNote = '';

/** サーバーに残った手順から、シーズンのカモを作りなおす（別の端末でも続きから）。 */
function seasonCareer(v: {
  week: string;
  eggNo: number;
  name: string | null;
  turns: TurnChoice[];
  matches: Record<string, Rival[]>;
  lineage?: Lineage | null;
}): Career {
  let c: Career = { ...newCareer(v.week, KEY, v.eggNo, v.lineage ?? undefined), name: v.name ?? '' };
  for (const t of v.turns) c = playTurn(c, KEY, t, false, t.match ? (v.matches[String(t.match)] ?? []) : []).career;
  return c;
}

/** 今日のカモを作りなおす。自分で引退させて、読み当ての答えを見たあとなら、もう走れない（D461）。 */
function todayCareer(v: SeasonView): Career {
  const c = seasonCareer(v);
  retiredByPlayer = keptQuiz(c)?.retire ?? false;
  return retiredByPlayer ? closeSeason(c) : c;
}

/** いまの画面を離れて、次の画面を待つ（D463）。押せなくし、動いている絵や、ひとりでに進む時計も止める（待つあいだに、前の画面の続きが割りこまないように）。このあと、かならず次の画面を出す。 */
function leaveScreen(): void {
  hold.begin();
  stop?.();
  stop = null;
}

/** はじめの画面へ: 昨日のカモが残っていれば先に終え、今日のカモがあれば今日のカモの画面、なければ今日の卵。つながっていなければ、その知らせ（D207）。 */
async function goHome(ahead?: Promise<SeasonView | null>): Promise<void> {
  leaveScreen();
  career = null;
  if (!online) {
    offlineScreen();
    return;
  }
  season = await (ahead ?? fetchSeason());
  // 読めなければ、今日のカモがいるかが分からない。卵を出さずに知らせる（D463）
  if (!season) {
    offlineScreen();
    return;
  }
  enterGame();
  // 開いたまま0時をまたいでも、サーバーの今日の卵にする（D464）
  if (!dateParam) date = season.week;
  loadedDay = jstToday();
  const morning = await closeYesterday();
  if (morning === 'left') return;
  if (morning === 'failed') {
    lastSeasonScreen();
    return;
  }
  if (season.name && season.turns.length) {
    career = todayCareer(season);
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
  waitServerBack(app); // 再読み込みのボタンと、つながったら自動で戻る（D380）
}

/** 次の1戦を始める（D147: 走れる状態なら続けて走る）。走れなければ今日のカモの画面。 */
async function startSeasonRace(): Promise<void> {
  hold.begin();
  season ??= await fetchSeason();
  // 今日の卵（D147）: 1日の枠はなく、走れる状態なら続けて走る
  if (season?.todayFree) {
    const err = await seasonPost('/api/kamo/season/slot', { kind: 'free' });
    if (!err) {
      if (career && dayOver(career)) return toNewDay();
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
  hold.end(); // 画面はそのままで、シートで聞く
  // 走れるのがあと1戦のカモ（D265・D395）は、KAMO CUP に出るか、出ずに引退するか
  const only = kamoCupOnly(c);
  const sheet = openSheet(tr('{cup} の出走権', { cup: nextFinal(c) }), finalAskHtml(c, only));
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
 * 走れないとき（引退した など）は、今日のカモの画面へ。
 */
async function nextRace(): Promise<void> {
  hold.begin();
  season = (await fetchSeason()) ?? season;
  if (season?.todayFree) return startSeasonRace();
  return seasonHome(false);
}

/** 昨日のカモを、走った分で引退させて、読み当てができるようにする。 */
function openYesterday(): Career {
  const l = season!.last!;
  career = closeSeason(seasonCareer(l));
  turnLog = [...l.turns];
  rivalLog = { ...l.matches };
  quizLog = null;
  return career;
}
/** 昨日のカモで、まだ引退の記録がないもの（前の版のサーバーは runId を返さないので、ないのも「まだ」とみなす）。 */
const openLast = (): SeasonView['last'] => (season?.last && season.last.turns.length > 0 && !season.last.runId ? season.last : null);
/**
 * 昨日のカモを、読み当てなしで引退の記録にする（D387。次の朝を子の卵から始めるため。読み当ては、卵の画面からあとでできる）。
 * 送れなければ failed。待つあいだにほかの画面を開いていたら left（引きもどさない）。
 */
async function closeYesterday(): Promise<'ok' | 'failed' | 'left'> {
  if (!openLast()) return 'ok';
  mount(`<div class="boot" data-child-wait>${tr('今日の卵をはこんでいます…')}</div>`);
  const wait = app.querySelector('[data-child-wait]')!;
  // 送れなかった読み当ての答えが端末に残っていれば、先に送る（もう一度聞かない）
  if (pendingRuns().length > 0) {
    await resendPending();
    season = (await fetchSeason()) ?? season;
  }
  const l = openLast();
  if (l) {
    const rec = await postRun({ date: l.week, eggNo: l.eggNo, name: l.name, turns: l.turns, quiz: null, lang });
    // 読み直す（返事が時間切れでも、記録は入っていることがある。昨日のカモも、記録ができてから決まる。D466）
    if (rec) l.runId = rec.id;
    season = (await fetchSeason()) ?? season;
  }
  if (!app.contains(wait)) return 'left';
  if (openLast()) return 'failed';
  stableList = null;
  count('child_egg');
  void syncAlbum();
  return 'ok';
}
/** 昨日のカモの引退を、記録にできなかったとき（つながりが切れた など）: 走った分で引退して、読み当てから引退カードにする（D147）。 */
function lastSeasonScreen(): void {
  const c = openYesterday();
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('昨日のカモが引退します')}</div>
    <div class="intro">${myDuck(c.look, DUCK_SCALE_INTRO)}</div>
    <section class="frame small center"><b>${esc(c.name)}</b> ${c.races.length}${tr('戦')}　${stripHtml(c)}<br>${tr('日が変わったので、走った分で引退です。読み当てをして、引退カードにしましょう。そのあと今日の卵へ。')}</section>
    <div class="go-dock"><button class="go dot" data-go>${tr('引退式へ')}</button></div>
    <div class="center"><button class="link small" data-egg-now>${tr('今日の卵へ')}</button></div>`);
  app.querySelector('[data-egg-now]')!.addEventListener('click', () => eggScreen(), { once: true });
  app.querySelector('[data-go]')!.addEventListener('click', () => retireFlow(c), { once: true });
}

/** 日付のあとにつける、その日の何羽目か（1羽目は何もつけない。引退カードの日付の欄。D213）。 */
function eggSuffix(eggNo: number): string {
  if (!eggNo) return '';
  return lang === 'en' ? ` · Duck #${eggNo + 1}` : `・${eggNo + 1}羽目`;
}

/** 次の卵を割る（D213: 今日のカモが引退したら、何羽でも）。サーバーで今日の行を次の卵にしてから、卵の画面へ。 */
async function hatchNextEgg(): Promise<void> {
  hold.begin();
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
  if (fresh) {
    leaveScreen();
    season = (await fetchSeason()) ?? season;
  }
  const v = season;
  const c = career;
  if (!v || !c) return goHome();
  if (nextDayCame(c)) return toNewDay();
  const done = c.stage === 'retired' || v.finished;
  const nextNo = c.races.length + 1;
  // KAMO CUP の出走権（D227。版3。G1 を勝った。出るかは次のレースの前に選ぶ。D257。走ったら引退）
  const ticket = hasKamoCupTicket(c);
  // 1日に何羽でも（D213）: 版2の日は、引退の記録を残したら次の卵を割れる（大きなボタン。引退カードへは下の小さなリンク）
  const canNextEgg = done && v.runId !== null && careerV2(c);
  const main = done
    ? v.runId
      ? canNextEgg
        ? `<button class="go dot" data-next-egg>${tr('次の卵を割る')}</button>`
        : `<a class="go dot" href="/k/${v.runId}">${tr('引退カードを見る')}</a>`
      : `<button class="go dot" data-quiz>${tr('引退式へ')}</button>`
    : v.todayFree
      ? `<button class="go dot" data-run>${ticket ? tr('次のレースへ（{cup} に出られます）', { cup: nextFinalNobr(c) }) : c.stage === 'kessho' && !careerV2(c) ? tr('G1 を走る（CPU）') : tr('{n}戦目を走る', { n: nextNo })}</button>`
      : '';
  const champion = c.endReason === 'kanso';
  const st = streak(loadAlbum().days, date);
  // 引退の決まり（今のクラスのもの。D147）
  const outN = outStreakNeed(c);
  // 版5（D299）: 衰えきる戦数では引退しない。重賞を勝ったカモは6着以下で引退（12/17 の卵からは6着以下2回・4着以下3回の続きで。D379）
  const byResults = retireByResults(c);
  const retireRule = byResults ? retireRuleText(c) : null;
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
      ? tr('走れるのは、あと1戦です。{cup} だけが残っています', { cup: nextFinal(c) })
      : ticket
        ? ticketText(c)
        : c.stage === 'maiden'
          ? maidenRule(c)
          : c.stage === 'kessho'
            ? careerV2(c)
              ? byResults
                ? `${tr('G1・G2・G3 から選んで走れます。')}${retireRule ?? tr('4着以下が{n}回続くと引退（いま{m}回）。いつでも自分で引退させられます。', { n: outN, m: streakNow })}`
                : tr('G1・G2・G3 から選んで走れます。衰えきるか、自分で引退させるまで走れます。')
              : tr('1着なら優勝、これが最後の1戦。')
            : nextIsStakesTrial(c)
              ? tr('{n}戦目までに重賞で1つ勝てないと、次から L に下がります（それまでは、負けが続いても引退しません）', { n: STAKES_TRIAL_LAST })
              : careerV2(c)
                ? byResults
                  ? (retireRule ?? tr('4着以下が{n}回続くと引退（いま{m}回）。いつでも自分で引退させられます。', { n: outN, m: streakNow }))
                  : tr('4着以下が{n}回続くと引退（いま{m}回）。衰えきったら引退。いつでも自分で引退させられます。', { n: outN, m: streakNow })
                : tr('4着以下が{n}回続くと引退（いま{m}回）。1日10戦まで。', { n: outN, m: streakNow });
  const retiredTag = champion ? tr('優勝') : trx(careerHead(c));
  const stageTag = done ? retiredTag : tr(CLASS_LABEL[c.stage]);
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${duckTitle(jpDay(v.week), v.eggNo, lang === 'en')}</div>
    ${guide('今日のカモの画面。大きなボタンで次のレースへ')}
    ${msg ? `<div class="frame small center err">${esc(msg)}</div>` : ''}
    ${done ? '' : todayBar(v.week)}
    <section class="frame season-box">
      <div class="season-duck">${myDuck(c.look, DUCK_SCALE_CARD, champion ? 'joy' : 'run1')}<div><b class="dot">${esc(c.name)}</b> <span class="small muted">${tr(SEX_LABEL[sexOf(c.look)])}</span><span data-dress-slot>${dressBtn()}</span>
        <div><span class="tag${champion ? ' yellow' : ''}">${stageTag}</span> <span class="small">${esc(recordLine(c, lang === 'en'))}・${tr('このカモの賞金')} ${c.prize.toLocaleString('en-US')} pt</span></div>
        ${c.lineage?.nest ? `<div class="small lineage">${nestBornHtml(c.lineage.nest)}</div>` : ''}
        ${done ? '' : `<div class="small">${tr('やる気')} ${motivationTag(c.motivation)}</div>`}${growthLine(c)}${done ? '' : ptsHtml(c, null)}${g1RunTag(c)}</div></div>
      ${!done && c.races.length > 0 && rulesOfCareer(c) >= NEST_RULES && easeOf(c, isFirstDuck(c, loadAlbum().days)).goal ? nestStripHtml(c.races) : ''}
      ${stripHtml(c)}
      <div class="small muted">${rule}</div>
      ${done ? '' : riskLine(c)}
    </section>
    ${done && v.runId ? tomorrowBox(c) : done ? '' : tomorrowLine(c)}
    <div class="go-dock">${main}</div>
    ${canNextEgg ? `<div class="center"><a class="link small" href="/k/${v.runId}">${tr('引退カードを見る')}</a></div>` : ''}
    ${done ? '<div data-install></div>' : ''}
    <div data-news></div>
    <div data-hall></div>
    <button class="album-bar" data-album><span class="dot">${px('tamago', 1)}${tr('連続')} <b>${dayCount(st.count)}</b>${st.count > 0 && !st.playedToday ? tr('（今日で続く）') : ''}</span><span class="dot ach-count" data-ach-count></span><span class="dot">${tr('カモ図鑑')} <b>${loadAlbum().seen.length}</b>${tr('羽')}</span></button>
    <div class="btns nav-small"><button class="btn dot" data-week>${tr('今日の順位')}</button><button class="btn dot" data-versus>${tr('友だちと勝負')}</button><button class="btn dot" data-shop>${tr('お店')}</button></div>
    ${!done && careerV2(c) && c.races.length > 0 ? `<div class="center"><button class="link small" data-retire>${tr('このカモを引退させる')}</button></div>` : ''}`);
  app.querySelector('[data-run]')?.addEventListener('click', () => void startSeasonRace(), { once: true });
  app.querySelector('[data-next-egg]')?.addEventListener('click', () => void hatchNextEgg(), { once: true });
  app.querySelector('[data-retire]')?.addEventListener('click', () => confirmRetire(c));
  fillInstall();
  app.querySelector('[data-quiz]')?.addEventListener('click', () => retireFlow(c), { once: true });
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
  void refreshWallet();
}

// ---------------------------------------------------------------- 引退のあとの案内と、シェアの文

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
    <div>${tr('ホーム画面から、アプリのように1回で開けます。')}</div>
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
      `${countOf(o.races, 'race')}, ${countOf(o.wins, 'win')}${o.rank ? ` · ${o.rank}` : ''}${reads}`,
      ...(o.myTitle ? [`${tr('実績')} "${trx(o.myTitle)}"`] : []),
      '#KAMOCUP',
    ];
  const reach = reachWords(o.head);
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

/** 出走表の近走（D253。最近の3戦の着順。新しい順。1着は黄色の字）。 */
function recentHtml(recent: readonly number[]): string {
  return `<span class="recent dot" data-recent>${tr('近走')} ${recent.map((p) => `<b class="rp${p === 1 ? ' win' : ''}">${placeStr(p)}</b>`).join(' ')}</span>`;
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

/** 財布を読みなおす。 */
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
/** 引退したカモが残した卵の欄（D387・D408）。今日の卵のカモだけ（前の日のカモの子は、もう今日の卵で生まれる）。 */
function tomorrowBox(c: Career): string {
  const next = tomorrowStreak(c, { date, days: loadAlbum().days, dayTurned: jstToday() !== loadedDay });
  return next === null || rulesOfCareer(c) < NEST_RULES ? '' : tomorrowWaitHtml(c, season?.todayBest, myDuck) + nestGainHtml(c, next, myDuck(c.look, 2));
}
/** 走っている途中のカモの「やめても、明日の卵が届く」の1行（D387。2戦目から。1戦目は、はじめての人の画面を増やさない）。 */
function tomorrowLine(c: Career): string {
  if (c.races.length < 2 || rulesOfCareer(c) < NEST_RULES) return '';
  return tomorrowStreak(c, { date, days: [], dayTurned: jstToday() !== loadedDay }) === null ? '' : nestLineHtml(c);
}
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
/** 下見所のわざの行: 覚えたわざと、つかみかけのコツ。 */
function wazaRow(c: Career): string {
  const ws = c.waza ?? [];
  const ks = (Object.entries(c.kotsu ?? {}) as [Waza, number][]).filter(([, n]) => n > 0);
  return (
    `<span class="dot">${tr('わざ')}</span><span class="small muted">${ws.length}/${WAZA_MAX}</span>${ws.length ? wazaChips(ws, rulesOfCareer(c)) : ks.length ? '' : `<span class="small muted">${tr('まだない（調教のコツやレースの出来事で覚えます）')}</span>`}` +
    ks
      .map(
        ([w, n]) =>
          `<span class="tag kotsu" title="${esc(tr(wazaNote(w, rulesOfCareer(c))))}">${tr('覚えかけ')} ${esc(tr(WAZA_NAME[w]))}<span class="kotsu-pips">${kotsuPips(n)}</span></span>`,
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
/** レースの絵の倍率と横幅（ドット）。どのスマホでも2倍以上で映し、横幅で画面に合わせる。 */
function raceView(): { scale: number; width: number } {
  const wide = window.matchMedia(WIDE_QUERY).matches;
  const w = Math.min(window.innerWidth, wide ? RACE_MAX_W_WIDE : RACE_MAX_W);
  const scale = wide ? RACE_SCALE_WIDE : 2;
  return { scale, width: raceViewWidth(w, scale) };
}
/** レースの絵の横幅（ドット）。w は映す幅（画素）。横幅は偶数（覚醒の2倍の絵を、ちょうど整数倍にするため。D129・D418）。 */
function raceViewWidth(w: number, scale: number): number {
  return Math.max(RACE_VIEW_MIN, Math.min(RACE_VIEW_MAX, Math.floor(w / scale))) & ~1;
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
  const el = openSheet(tr(PAGE_TITLE[kind]), `<div class="sheet-text">${pageHtml(kind, esc(operator), esc(contact), lang === 'en', date)}</div>`);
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
function mount(html: string, music: 'home' | 'race' = 'home', title?: string): void {
  stop?.();
  stop = null;
  bgm(music);
  app.innerHTML = `${barHtml({ pt: wallet?.pt ?? null, fresh: loadAlbum().days.length === 0, trial: !!dateParam, ...(title ? { title } : {}) })}<main>${enPunct(html)}</main>
    ${music === 'race' ? '' : `<footer class="kc-foot">${(Object.keys(PAGE_TITLE) as PageKind[]).map((k) => `<a class="link" href="${PAGE_PATH[k]}" data-page="${k}">${tr(PAGE_TITLE[k])}</a>`).join('')}<button class="link" data-feedback>${tr('ひとことを送る')}</button><a class="link" href="/press">${tr('プレスキット')}</a><a class="link" href="/about">${tr('運営者情報')}</a><button class="link" data-bigtext aria-pressed="${bigTextOn()}">${bigTextOn() ? tr('字をもとに戻す') : tr('字を大きく')}</button><div class="credit">${tr('音楽：魔王魂　効果音：こんとどぅふぇ・イワシロ音楽素材')}</div></footer>`}`;
  hold.end();
  // 左上の KAMO CUP を押すと、トップ（今日のカモ）へ（D237）。pt を押すと、お店へ。財布をまだ読んでいなければ読む（1画面に1回まで）
  bindBar(app, { home: () => void goHome(), shop: () => void shopSheet() });
  if (!wallet && online) void refreshWallet();
  loadFontsOnce<HTMLLinkElement>(document); // フォントは最初の画面を出したあとに読む（卵を先に出す。D382）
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
  window.scrollTo(0, 0);
}

// ---------------------------------------------------------------- 卵（今日の卵）

/** 最初の画面の映像（D438）の横幅（ドット。出走の画面と同じ決め方で、2倍に映す。横幅は偶数）。 */
function demoWidth(): number {
  return raceViewWidth(Math.min(window.innerWidth, RACE_MAX_W), TOP_DEMO_SCALE);
}

/** 今日の卵の画面（タップして割る・割る卵を選ぶ・遊び方）。巣の卵は、どの卵でも選べる（D408）。 */
function eggScreen(): void {
  // 挑戦状を受けるために割るときは、着地の画面のアドレスを残す（開き直しても、挑戦状にもどれる）
  if (pendingDuel) startPlaying();
  else enterGame();
  const dayTurned = dayTurnedNote;
  dayTurnedNote = '';
  // 卵の画面まで来た（D270。開いた → 卵を割った のあいだのどこで帰ったかを分ける）
  count('egg_view');
  // その日の何羽目の卵か（サーバーのシーズンから。引退したあとに次の卵を割ると1つ進む。D213）
  const eggNo = season?.week === date ? season.eggNo : 0;
  const nestOk = online && rulesFor(date) >= NEST_RULES;
  // 戻ってきた人（前の日までに遊んだ日がある。D325）: 大きなロゴは出さず（上の帯にある）、今日のお知らせを卵のすぐ下に、割ると連続が続くことを出す
  const al = loadAlbum();
  const st = streak(al.days, date);
  const back = al.days.some((d) => d < date);
  // まだ一度も遊んでいない人（D336。5組のレビュー）: 卵を割る前は、0 の並ぶ帯（連続・実績・図鑑）と、今日の順位・お店のボタンを出さない。予想は小さなリンクで残す
  const fresh = al.days.length === 0;
  const streakNote = back && st.count > 0 && !st.playedToday ? `<small>${tr('割ると連続{n}日', { n: st.count + 1 })}</small>` : '';
  // 初めての人（D335）: 大きなロゴのかわりに、1羽が卵からかえって G1 を勝つまでの映像を流す（D438。開いた人の6〜8割が、何のゲームか分からないまま卵を割らずに帰っていた）。背の低い画面（縦 600px）でも卵と「卵を割る」のボタンが入るよう、説明の1行は卵の下に置き、見出しの余白をつめる
  // はじめての人には出さない（1戦目までの画面を増やさない。D415）
  const goalToday = back || eggNo > 0 ? dayGoalHtml('today', date, eggNo) : '';
  // 同じ日の2羽目からは、もう遊び方を知っているので、映像も「登録はいりません」も出さない（D454）
  const again = back || eggNo > 0;
  const below = fresh ? topStepsHtml() : guide('名前をつけたら、すぐ1戦目。登録はいりません');
  mount(`
    ${again ? '' : topDemoHtml(demoWidth())}
    <div role="heading" aria-level="1" class="res-head dot${again ? '' : ' first-head'}${fresh ? ' fresh-head' : ''}">${fresh ? topHeadHtml() : eggTitle(jpDay(date), eggNo, lang === 'en')}</div>
    ${dayTurned}${(back || eggNo > 0) && nestOk ? '<div class="egg-child dot" data-egg-child></div>' : ''}
    ${back ? guide('今日の新しい卵。タップして割り、名前をつけたら1戦目') : ''}
    <div class="egg-box"><canvas data-egg style="width:${HATCH_W * EGG_SCALE}px;height:${HATCH_H * EGG_SCALE}px"></canvas></div>
    <button class="go dot crack${fresh ? ' now' : ''}" data-crack><span data-hint>${tr('卵を割る')}</span>${streakNote}</button>
    ${again ? '' : below}
    ${yesterdayWaitHtml(season, date, myDuck)}${back ? todayBar(date) : ''}
    ${countsForRank(date, eggNo) ? '' : `<div class="small center muted" data-extra-egg>${tr('おかわりの卵：今日の順位には入らず、賞金の pt は3分の1（今日の順位は1羽目で決まり）')}</div>`}
    ${goalToday}${nestOk ? '<div data-nest-slot></div>' : ''}
    ${season?.last?.runId ? yesterdayHtml(season.last.name, season.last.turns.length) : ''}
    <div data-news></div>
    <div data-hall></div>
    <div class="center small egg-line">${tr('お金を賭けない、ドット絵のカモレース')}${back ? `<br>${tr('毎日の卵を育てて、その日のうちに未勝利から G1 へ')}<div class="muted">${tr('G1 を勝つと、最後の大一番へ')}</div>` : `<br>${tr('毎日0時に、新しい卵が届きます')}`}</div>
    ${
      fresh
        ? ''
        : `<button class="album-bar" data-album><span class="dot">${px('tamago', 1)}${tr('連続')} <b>${dayCount(st.count)}</b>${st.count > 0 && !st.playedToday ? tr('（今日で続く）') : ''}</span><span class="dot ach-count" data-ach-count></span><span class="dot">${tr('カモ図鑑')} <b>${al.seen.length}</b>${tr('羽')}</span></button>
    <div class="btns nav-small">${online ? `<button class="btn dot" data-week>${tr('今日の順位')}</button><button class="btn dot" data-shop>${tr('お店')}</button>` : ''}</div>`
    }${dateParam ? `<div class="btns">${tr('<button class="btn dot" data-next-day>別の日の卵</button>')}</div>` : ''}
    <details class="frame tips"><summary class="dot">${tr('遊び方とコツ')}</summary>
      <div class="small">${tr(eggIntro(date))}</div>
      ${eggTips(date)}
    </details>`);
  // 何回で割れるかは、その日の卵で決まる（4〜6回）
  const next = newCareer(date, KEY, eggNo);
  const taps = HATCH_TAPS_MIN + (next.look % HATCH_TAPS_SPREAD);
  const say = [tr('コツン'), tr('ピシッ'), tr('ゆらゆら'), tr('パキッ'), tr('もうすこし')];
  hatchEgg = null;
  stop = startHatch(
    app.querySelector('[data-egg]')!,
    app.querySelector('[data-crack]')!,
    COLORS,
    next.look,
    taps,
    (left) => {
      // 卵を1回でもたたいた（D335。たたかずに帰ったか、割る途中でやめたかを分ける）
      if (left === taps - 1) count('egg_tap');
      app.querySelector('[data-hint]')!.textContent = left === 0 ? tr('かえった！') : say[(taps - left - 1) % say.length]!;
      sfx(left === 0 ? 'hatch' : 'tap');
    },
    () => {
      const done = (): void => {
        career = newCareer(date, KEY, eggNo, pendingLineage ?? undefined);
        turnLog = [];
        rivalLog = {};
        quizLog = null;
        count('hatch');
        introScreen();
      };
      // 巣の卵の保存が終わってから、サーバーが決めた卵で作る（画面とサーバーで同じカモにする。D128）
      if (!nestOk) {
        done();
        return;
      }
      nestLocked = true;
      void nestSaving
        .then(() => api<{ lineage: Lineage | null }>(`/api/kamo/parents?week=${date}&egg=${eggNo}`))
        .then((d) => {
          pendingLineage = d.lineage;
        })
        .catch(() => undefined)
        .finally(done);
    },
    () => eggSprite(hatchEgg),
    () => isSurprise(hatchEgg, date, eggNo),
  );
  // 初めての人の映像（D438）。画面をかえると、卵といっしょに止まる
  const stops = [stop, startTopDemo(app)];
  stop = () => {
    for (const halt of stops) halt();
  };
  app.querySelector('[data-read-later]')?.addEventListener('click', () => retireFlow(openYesterday()));
  app.querySelector('[data-album]')?.addEventListener('click', () => albumScreen());
  void fillTitleBar();
  if (nestOk) {
    // 巣の欄を読むところから、割れたときに待つ（読み終わる前に割れても、画面とサーバーで同じ卵になる。D136）
    nestLocked = false;
    pendingLineage = null;
    nestSaving = fillNest(eggNo);
  }
  void showHall();
  void fillRoomPredict();
  void showNews();
  app.querySelector('[data-week]')?.addEventListener('click', () => void weekScreen());
  app.querySelector('[data-shop]')?.addEventListener('click', () => void shopScreen());
  if (online) void refreshWallet();
  app.querySelector('[data-next-day]')?.addEventListener('click', () => {
    date = nextDay(date);
    eggScreen();
  });
}

// ---------------------------------------------------------------- 巣の卵（D396）

/** 卵の画面で割る、巣の卵（ふつうの卵なら null。絵は区間ごと。D396）。 */
let hatchEgg: Nest['eggs'][number] | null = null;
/** 卵の画面の「割る卵を選ぶ」欄（巣の卵。版18。D396）。 */
async function fillNest(eggNo: number): Promise<void> {
  const box = app.querySelector<HTMLElement>('[data-nest-slot]');
  const week = date;
  const nest = await api<Nest>(`/api/kamo/nest?week=${week}`).catch(() => null);
  if (!box || !nest || !app.contains(box)) return;
  showNest(
    box,
    app.querySelector('[data-egg-child]'),
    { ...nest, g1: firstG1Course(week, eggNo) },
    {
      locked: () => nestLocked,
      show: (egg) => {
        hatchEgg = egg;
      },
      save: async (egg) => {
        // 続けて押しても、送った順にサーバーに届くように、前の保存のあとに送る。卵が割れるときは、失敗しても待つだけ
        const sent = nestSaving.then(() => api<{ lineage: Lineage | null }>('/api/kamo/season/nest', { egg: egg?.id ?? null, week, eggNo }));
        nestSaving = Promise.allSettled([sent]);
        // 割ったあとの読みなおしに失敗しても、残せた卵で作る（画面とサーバーで同じカモにする）
        pendingLineage = (await sent).lineage;
      },
    },
  );
}

/** 巣の卵のカモの、はじめの名前の案（卵を残したカモの名前を受けつぐ。D396）。 */
const nestNames = (c: Career): string[] => (c.lineage?.nest ? heirNames(c.lineage.nest.name) : []);

/** 「ほかの案」の名前（英語の画面では、英字の名前。D454）。 */
const nameIdea = (shown: ReadonlySet<string>): string =>
  lang === 'en' ? englishName(Math.floor(Math.random() * ENGLISH_NAMES.length), shown) : suggestName(Math.random, shown).name;

/** ms だけたったら、時間切れで失敗する。 */
const timeUp = (ms: number): Promise<never> =>
  new Promise((_, fail) => {
    setTimeout(() => {
      fail(new Error('時間切れ'));
    }, ms);
  });

/** 名前を確かめる。字の形のファイルが読めなければ、その知らせを返す（押し止めたままにしない。D463）。 */
async function checkName(name: string): Promise<ReturnType<typeof checkDuckName>> {
  try {
    const { missingChars } = await Promise.race([import('../../pixel/text.ts'), timeUp(FETCH_TIMEOUT_MS)]);
    return checkDuckName(name, (wordsJson as { ng: string[] }).ng, missingChars);
  } catch {
    return { ok: false, reason: '通信できませんでした' };
  }
}

/** 卵がかえった画面。カモに名前をつける（巣の卵なら、はじめは卵を残したカモの名前を受け継ぐ）。 */
function introScreen(): void {
  const c0 = career!;
  // 巣の卵なら、はじめの名前は卵を残したカモの名前を受け継いだもの（D147。変えられる）
  const inherited = nestNames(c0);
  if (inherited.length) career = { ...c0, name: inherited[0]! };
  else if (lang === 'en') career = { ...c0, name: englishName(c0.look) };
  const c = career!;
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr('かえった！')}</div>${surpriseHtml(c)}
    ${guide(rulesOfCareer(c) >= PLAN_RULES ? '名前をつけて「1戦目へ」。次の「出走！」で、そのまま走れます' : '名前をつけて「1戦目へ」。次の「おまかせで出走」で、そのまま走れます')}
    <div class="intro">${duck(c.look, 0, DUCK_SCALE_HERO)}</div>
    <form data-name-form>
    <section class="frame"><h2>${tr('名前をつける')}</h2>
      <div class="name-row"><input class="f dot" data-name name="duck-name" maxlength="${DUCK_NAME_MAX}" value="${esc(c.name)}" aria-label="${tr('カモの名前')}" aria-describedby="name-rule name-err" autocomplete="off" enterkeyhint="go"><button type="button" class="btn mini" data-suggest>${tr('ほかの案')}</button></div>
      <div class="small muted" id="name-rule">${DUCK_NAME_MAX}${tr('文字まで（かな・漢字・英字）。そのままでもOK')}</div>
      <div class="err" id="name-err" data-err aria-live="polite"></div></section>
    <div class="center">
      <div class="small">${tr('見た目 #')}${lookNo(c.look)}　${esc(lookLabel(c.look) || tr('ふつう'))}</div>
      <div class="small muted">${tr('見た目は{n}通り（強さとは関係なし）', { n: LOOK_KINDS.toLocaleString('en-US') })}</div></div>
    ${(c.kuse ?? []).length ? `<section class="frame small kuse-box"><h2>${tr('生まれつきのくせ')}</h2>${(c.kuse ?? []).map((k) => `<div>${kuseChips([k], rulesOfCareer(c))}　${esc(tr(kuseNote(k, rulesOfCareer(c))))}</div>`).join('')}<div class="kuse-good">${tr('そのぶん、得意な区間が速い')}</div></section>` : ''}
    <button type="submit" class="go dot" data-go>${tr('1戦目へ')}</button>
    </form>`);
  void import('../../pixel/text.ts').catch(() => null); // 名前を確かめる字の形のファイル（大きい）を、名前を考えているあいだに読んでおく（D463）
  const input = app.querySelector<HTMLInputElement>('[data-name]')!;
  // ほかの案: 巣の卵を残したカモの名前を受け継いだ案を先に、そのあとは作り方（1語・頭＋しっぽ・短い言葉＋しっぽ・重ねことば）からランダムに組み立てる（D384。表を順にたどると規則正しく見えた）
  const shownNames = new Set([c.name]);
  let shown = inherited[0] === c.name ? 1 : 0; // はじめの名前が受け継いだ案なら、押したら次の案から
  app.querySelector('[data-suggest]')!.addEventListener('click', () => {
    const name = shown < inherited.length ? inherited[shown]! : nameIdea(shownNames);
    shown++;
    shownNames.add(name);
    input.value = name;
  });
  // 名前を決める（「1戦目へ」と、名前の欄の Enter の両方。<form> の送信で受けるので、IME の変換を決める Enter では送られない）
  app.querySelector<HTMLFormElement>('[data-name-form]')!.addEventListener('submit', async (ev) => {
    ev.preventDefault();
    hold.begin();
    const res = await checkName(input.value);
    if (!res.ok) {
      hold.end();
      app.querySelector('[data-err]')!.textContent = trx(res.reason);
      input.setAttribute('aria-invalid', 'true');
      input.focus();
      return;
    }
    input.removeAttribute('aria-invalid');
    career = { ...c, name: res.name };
    if (pendingDuel) {
      const code = pendingDuel;
      pendingDuel = null;
      return void duelScreen(code);
    }
    void startSeasonRace();
  });
}

// ---------------------------------------------------------------- 出走前（レースを選ぶ → 調教 → エサ → 出走表）

/** そのレースの名前（L・重賞・G1。未勝利戦は null。D116）。 */
const titleOf = (stage: Stage, title: number | undefined): string | null => raceTitle(stage, title, lang === 'en');
/** レース名と格（「さざなみ記念（G2）」）。名前がなければ格だけ。 */
const titleWithGrade = (stage: Stage, title: number | undefined): string => {
  const t = titleOf(stage, title);
  return t ? (stage === 'kessho' ? `${t}（G1）` : `${t}（${STAGE_LABEL[stage]}）`) : tr(STAGE_LABEL[stage]);
};

/** 出走するレースの見出し。KAMO CUP（D227）・KAMO DERBY（D402）は、格をつけない。 */
const optionTitle = (c: Career, o: RaceOption): string => {
  if (o.cup !== undefined) return finalName(o.cup);
  const stage = o.grade ?? c.stage;
  return titleOf(stage, o.title) ? titleWithGrade(stage, o.title) : stageTitle(c);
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

/** 戦績の並びの、格の短い名前（D219）。 */
const STRIP_GRADE: Record<Stage, string> = { maiden: '未', yosen: 'L', junkessho: 'G3', g2: 'G2', kessho: 'G1', retired: '' };

/** 下見所の見出し（何戦目と、いまのクラス。1戦目は「デビュー戦」。D405）。戦数の上限はクラスで変わるので出さない（D147）。 */
function stageTitle(c: Career): string {
  const stage = c.stage === 'retired' ? 'kessho' : c.stage;
  return `${tr('{n}戦目', { n: c.races.length + 1 })}　${tr(isDebutRace(c.date, stage, c.races.length) ? 'デビュー戦' : CLASS_LABEL[stage])}`;
}

/**
 * 自動マッチング: このレースの相手を、サーバーに決めてもらう（同じ段を走ったほかの人のカモ）。
 * サーバーにつながらない・3秒で返事がないときは、相手なし（CPU だけ）。
 */
async function fetchMatch(c: Career, stage: Stage = c.stage): Promise<{ id: number; rivals: Rival[] } | null> {
  if (!online) return null;
  try {
    const signal = AbortSignal.timeout(MATCH_TIMEOUT_MS);
    const res = await fetch('/api/kamo/match', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      signal,
      body: JSON.stringify({ date: c.date, eggNo: c.eggNo, raceNo: c.races.length, stage }),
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
  // 版19（D397）: レース・調教・エサを選ぶかわりに、3枚の札から1枚。そのあと、どこを走るかを選んで「走る」（D443）
  const planned = rulesOfCareer(c) >= PLAN_RULES;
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
  // 札の日（D397）は、札を選んでから、そのレースのクラスで探す（格上の札に、いまのクラスの相手を入れない）
  let matchP = planned ? null : fetchMatch(c);
  // 今日の強敵（D399）は、G1 だけ（重賞のクラスの格上の G1 にも。KAMO CUP には出ない）
  const favored = !cupRace && rulesOfCareer(c) >= FAVORITE_RULES && opts.some((o) => o.grade === 'kessho');
  if (favored) void showFavorites(app, c.date, () => api<{ date: string; names: string[] }>('/api/kamo/favorites'));
  // 使ったエサの順と、分かっている好物ときらいなエサ（版5は、とくべつなエサの好物ときらいなエサも。D277。おまかせのエサと同じ式。src/core/duckauto.ts）
  const { history: foodHistory, loved: lovedFoods, disliked: dislikedFoods } = foodKnowledge(c.races);
  let option: RaceOption | null = opts.length === 1 ? opts[0]! : null;
  let training: Training | null = null;
  let food: Food | null = null;
  let mood: FoodMood | null = null;
  let mot: Motivation = c.motivation;
  // 版19（D397）からは、同じ調教が続いてもあきない
  const lastTraining = c.races.length && !planned ? c.races[c.races.length - 1]!.training : null;
  const plans = planned ? planCards(c, KEY, cupRace) : [];
  let plan: PlanCard | null = null;
  // 調教の突発の出来事（コツの日・併せ鴨。D388）と、併せ鴨の先輩
  const event = cupRace ? null : practiceOf(c);
  const mate = mateOf(event, c.date);
  /** 出走表の下見に使うカモ（エサでその1戦だけ変わる気質。サーバーの prepareTurn と同じ。D158）。 */
  const prepCareer = (): Career => (food ? { ...cr, ability: foodRaceEffect(cr.ability, food, rulesOfCareer(c)).ability } : cr);
  /** エサ・札・今日の出来事で、その1戦だけ変わる調子（D158・D397・D434）。 */
  const extraCond = (): number =>
    (food ? foodRaceEffect(cr.ability, food, rulesOfCareer(c)).cond : 0) +
    (option && training ? planTurnCond(c, option, { training, ...(plan ? { plan: plan.plan } : {}) }) : 0);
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
  const read = { trust, races: c.races.length, stage: c.stage };
  const memo = memoOf(c);
  /** 何をいつから出すか（はじめての1羽は、少しずつ。D417）。 */
  const ease = easeOf(c, planned && isFirstDuck(c, loadAlbum().days));
  const goal = cupRace ? null : goalOf(c, ease.goal && !retireRisk(c)); // 引退がかかった日と最後の1戦は、仕上げの話をしない（D454）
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
  // 最初のレースは、読むものがまだないので、読みメモとレースの合いそう度を出さない
  const first = c.races.length === 0;
  const autoMarks = opts.map((x) => (first ? null : optionFit(memo, x).mark));
  // はじめは「おまかせで出走」とカモだけ（D314。辛口レビューの「字の壁」で、結局おまかせを押し続ける）。レース・調教・エサの欄と説明は「自分で選ぶ」で開く（開いた人は、次からも開いたまま）。
  // デビュー戦も同じ（D364。卵 → 名前 → おまかせで出走の3タップ。D183 の「選ぶ欄をしまった1戦目」はやめた）
  const simple = planned || !manualPref();
  const waitText = opts.length > 1 ? tr('レース・調教・エサを選ぶと出走') : tr('調教とエサを選ぶと出走');
  const foodStreak = (f: Food) => tailRun(foodHistory, f);
  // 1戦目（札は1枚だけ）は、「出走！」のボタンだけ
  const showCards = plans.length > 0 && !first;
  const bars = cardBars(c, plans, ease.memo ? memo : null);
  /** いまの疲れ（D447）と、選んだ札で走る日に絵に出す疲れ。 */
  const fatigue = tiredNow(c);
  const fatigueToday = (): number => (plan && training ? tiredBy(c, plan, training) : fatigue);
  /** 調教とエサのようすを見せているあいだの、出走のボタンの文字（3枚の札の日は、札で両方決まっている。D449）。 */
  const watching = planned ? tr('準備しています…') : tr('調教とエサのようすを見ています…');
  /** カモのひとこと（疲れている日は、疲れのこと。いちばん強い1戦の前は、そのこと）。 */
  const saying = (mood: Motivation): string => (fatigue > 0 ? tiredSay(fatigue, mood) : growthSay(c) || sayText(c, memo));
  /** やる気・信頼・エサの1行。3枚の札の日は、どれも自分で選べず、ほとんど変わらないので、「これまで」の中に入れる（4戦目からの8割が「満々」・信頼は走った数で決まる。D456）。 */
  const statusOf = (last: Training | null, foods: readonly Food[]): string => statusStripHtml({ motivation: c.motivation, trust, last, foods });
  const aboveFold = planned ? '' : statusOf(lastTraining, foodHistory);
  const inFold = planned ? statusOf(null, foodHistory) : '';
  /** 札に出すもの（D397）。 */
  const cardParts = (card: PlanCard, at: number) => {
    const o = card.race;
    const stage = o.grade ?? c.stage;
    return {
      card,
      gain: cardGain(c, card),
      bars: bars[at],
      fatigue: restNeed(c, o),
      told: isTold(c, card),
      head: `<span class="tag grade ${stage}">${cupRace ? 'SG' : tr(STAGE_LABEL[stage])}</span>`,
      course: `${courseBar(o.course)}<b class="nobr dot">${String(courseLength(o.course))}m</b>${weatherTag(o.weather)}${ease.memo ? goingTag(o.going) : ''}`,
      favorite: yesterdaySlot(season, c, o) || (favored && stage === 'kessho' ? favoriteSlot(c.date) : ''),
      risk: cupRace ? finalLine() : riskLine(c, stage),
    };
  };
  // 選びかたの案内は、はじめての1羽の2戦目まで（D440）
  const planLead = c.races.length <= 1 && isFirstDuck(c, loadAlbum().days) ? `<div data-plan-guide>${guide(planGuide(plans.length, first))}</div>` : '';
  const said = tr('{name}のようす', { name: c.name });
  const drawn = showCards ? plans.map(cardParts) : [];
  const { warn, own } = splitRisks(drawn.map((x) => x.risk));
  const parts = drawn.map((x, at) => ({ ...x, risk: own[at]! }));
  const overStage = (warn ? warnBubbleHtml(warn) : bubbleHtml(saying(c.motivation))) + tiredTagHtml(fatigue);
  // 上から: カモの絵 → 名前とクラスの道 → 選ぶもの（札・作戦）→ 選んだあとのようす → 記録とメモ（D440）
  mount(
    `${planned ? '<div data-planned hidden></div>' : ''}${stageHtml(said, overStage)}
    ${whoHtml(c, c.stage)}
    <div data-sides-slot></div>
    ${planned ? planLead : simple ? guide('「おまかせで出走」で、そのまま走れます。レース・調教・エサを選ぶなら「自分で選ぶ」') : guide('上から順に、レース・調教・エサを選んで「出走！」。迷ったら「おまかせで出走」')}
    <div data-risk-slot>${cupRace || showCards ? '' : riskLine(c, option?.grade ?? c.stage)}</div>
    <div data-room-votes></div>
    ${showCards ? planCardsHtml(parts, event, goal) : autoBoxHtml(planned, simple)}
    ${simple && !planned ? `<div class="center manual-row"><button type="button" class="btn dot" data-manual>${tr('自分で選ぶ（レース・調教・エサ）')}</button></div>` : ''}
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
    <section class="frame step-box" data-step="2"><h2><span class="stepno dot">${PADDOCK_STEP.train}</span>${planned ? tr('練習') : tr('調教（1つ選ぶ）')}</h2>
      <div class="small train-hint adv" data-train-hint>${tr('レースを選ぶと、おすすめが出ます')}</div>
      <div class="small muted fx-legend adv">${tr('速＝今日のレースの速さ　伸＝能力の伸び　気＝やる気　信＝信頼（読みメモが増える）')}</div>
      <div class="train adv">${(['run', 'swim', 'fly', 'rest', 'fureai'] as Training[]).map((t) => `<button class="chip big" data-t="${t}" aria-pressed="false" ${option ? '' : 'disabled'}${t === 'fureai' ? ` title="${esc(trustNextText(trust))}"` : ''}>${tr(TRAINING_LABEL[t])}${t === 'fureai' ? `<span class="chip-trust" data-trust="${trust}" aria-label="${tr('信頼')} ${trust}/${TRUST_MAX}">${trustHearts(trust)}</span>` : ''}<span class="fx" data-fx></span></button>`).join('')}</div>
      <div class="small muted adv trust-next">${px('heart', 1)} ${esc(trustNextText(trust))}</div>
      <div class="ok-row adv"><button type="button" class="btn yellow dot" data-t-ok hidden></button></div>
      <div class="small prep-tip adv" data-train-tip></div>
      <div class="small tag-legend adv">${opts.some((o) => recommendedTraining(o.course)) ? `<span class="lg rec dot">${tr('効く')}</span>${tr('今日のレースで速くなる')}` : ''}<span class="lg ex dot">${tr('読める')}</span>${tr('得意・苦手がはっきり分かる（次のレース選びに）')}<span class="lg rec dot">${tr('おすすめ')}</span>${tr('やる気・前の調教・信頼から、いま選ぶとよいもの')}</div>
      <div class="feel" data-feel-train></div></section>
    <section class="frame step-box" data-step="3"><h2><span class="stepno dot">${PADDOCK_STEP.food}</span>${planned ? tr('ごはん') : tr('エサをあげる')}</h2>
      <div class="train adv">${foodChoices(c)
        .map((f) => foodChip(c, f, !!option, fxHtml(foodChipFx(f)), option?.weather))
        .join('')}</div>
      <div class="center adv"><button type="button" class="link small" data-food-more>${tr('ほかのエサも見る')}</button></div>
      <div class="small food-fit adv" data-food-fit></div>
      <div class="ok-row adv"><button type="button" class="btn yellow dot" data-f-ok hidden></button></div>
      <div class="small adv">${rulesOfCareer(c) >= FOOD_LIKE_RULES ? tr('パンは飛びこみ・小魚は泳ぎこみ・青菜は走りこみといっしょだと、調教の伸びが大きい。好物ならやる気が上がり、きらいなエサや、同じエサが続くとすねる') : tr('パンは空・小魚は水・青菜は陸が得意なカモの好物になりやすい。同じエサが続くとすねる')}</div>
      <div class="small prep-tip adv" data-food-tip></div>
      <div class="feel" data-feel-food></div></section>
    <div data-field></div>
     <div class="go-dock"><button class="go dot" data-start disabled>${waitText}</button></div><div class="small center err" role="alert" data-go-err></div>
    <div data-notes>${first ? '' : growthLine(c)}${showCards && goal ? goalNoteHtml(goal) : ''}
    ${
      first
        ? aboveFold
        : `${aboveFold}<details class="frame history-fold"><summary><h2>${myDuck(c.look, 2)}${esc(c.name)}${tr('のこれまで')}<span class="fold-mark dot" aria-hidden="true"></span></h2>${c.races.length ? `<div class="small rec-line">${esc(recordLine(c, lang === 'en'))}</div>` : ''}${stripHtml(c)}</summary>${inFold}
      <div class="waza-row" data-waza-row>${wazaRow(c)}</div>
      <div class="small muted">${lang === 'en' ? `Race ${c.races.length + 1} · Prize` : `${c.races.length + 1}レース目　賞金`} ${c.prize} pt${foodHistory.length ? `${lang === 'en' ? ' · ' : '　'}${tr('エサ：')}${foodHistory.map((f) => tr(FOOD_LABEL[f])).join(lang === 'en' ? ', ' : '・')}` : ''}${lastTraining ? `${lang === 'en' ? ' · ' : '　'}${tr('前の調教：')}${tr(TRAINING_LABEL[lastTraining])}` : ''}</div></details>`
    }
    ${first || !ease.memo ? '' : memoHtml(memo, trust, growthNote(c), planned)}
    ${planned && !first && ease.goal ? nestStripHtml(c.races) : ''}</div>
     <div class="center"><button class="link" data-home>${tr('今日のカモへ')}</button>${careerV2(c) && c.races.length > 0 ? `<br><button class="link small" data-retire>${tr('このカモを引退させる')}</button>` : ''}</div>`,
    'home',
    cupRace ? tr('{cup}（引退レース）', { cup: nextFinal(c) }) : stageTitle(c),
  );
  const stage = startStage(app, () => myLook(c.look), { kind: 'home', heat: c.motivation + MOOD_HEAT, tired: fatigue });
  stage.fit(app.querySelector('[data-plans]'));
  stop = () => stage.stop();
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
  let fieldInfo: { field: Entrant[]; option: RaceOption; odds: number[] | null } | null = null;
  let trained = false;
  let fed = false;

  /** 使いどきの見立てに使う、出走前のようす（D360）。 */
  const tipContext = (): TipContext => ({
    rules: rulesOfCareer(c),
    motivation: mot,
    history: foodHistory,
    loved: lovedFoods,
    disliked: dislikedFoods,
    training,
    kuse: c.kuse ?? [],
    option,
    canTactic: canPickTactic(c),
  });
  /** エサの札の効き目（調教を選んだあとは、区間がそろうエサに「伸↑」。D333）。 */
  function foodChipFx(f: Food): Fx {
    if (dislikedFoods.has(f)) return [['気', -1]];
    const fx = foodFx(f, lovedFoods.has(f), foodStreak(f), rulesOfCareer(c));
    return f === fitFood(c.date, training) ? [...fx, ['伸', 1]] : fx;
  }
  /** 調教に合うエサの1行と、札の効き目を出し直す（D333。持ち主の「餌の効能が見えないよね」）。 */
  const showFoodFit = () => {
    const line = app.querySelector('[data-food-fit]');
    if (line) line.innerHTML = foodFitLine(c.date, training);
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
    // 札の印と、まだ選んでいないときの使いどきの1行（D360。天気で押せない札は見立てない）
    refreshTips(app, tipContext(), lastTraining);
  };
  /** やる気を出し直す（調教とエサが決まったら）。 */
  const showMot = () => {
    const r = motivationPrep(c.motivation, trained ? training : null, lastTraining, fed ? mood : null, fed ? food : null, c.ability, rulesOfCareer(c));
    mot = r.m;
    setBubble(app, saying(mot));
    // 3枚の札の日は、やる気の欄がない（D456）
    const tag = app.querySelector('[data-mot]');
    if (!tag) return;
    tag.innerHTML = motivationTag(mot) + moodMark(c.motivation, mot);
    if (r.notes.length) app.querySelector('[data-mot-note]')!.textContent = r.notes.map(trx).join(lang === 'en' ? '. ' : '。');
  };
  const refresh = () => {
    showFoodFit();
    if (option) {
      // 調教は「今日のレースに効く」か「まだ分からない区間を読む」かを選ぶ（答えを1つにしない）
      const rec = recommendedTraining(option.course);
      // まだ調教していない区間（調教の手ごたえで、得意・苦手がいちばんはっきり分かる）
      const trainedBefore = new Set(c.races.map((x) => x.training));
      const unread = first ? [] : SECTIONS.filter((x) => !trainedBefore.has(x) && x !== rec);
      const advice = trainAdvice(option, lastTraining, c.motivation, read); // 続けてよいとすすめた札は、あきるの色にしない（D362）
      app.querySelectorAll<HTMLButtonElement>('[data-t]').forEach((b) => {
        const t = b.dataset.t as Training;
        const tired = trainTip(t, lastTraining, option).warn && !(advice.why === 'repeatKeep' && t === advice.pick);
        const pickTag = t === advice.pick ? tr('おすすめ') : '';
        const tag = tired ? tr('あきる') : rec && t === rec ? tr('効く') : pickTag || ((unread as string[]).includes(t) ? tr('読める') : '');
        b.classList.toggle('risk', tired);
        b.classList.toggle('rec', tag === tr('効く') || tag === tr('おすすめ'));
        b.classList.toggle('explore', tag === tr('読める'));
        if (tag) b.dataset.tag = tag;
        else delete b.dataset.tag;
        const fx = b.querySelector('[data-fx]');
        if (fx) fx.innerHTML = fxHtml(trainFx(t));
      });
      const hint = app.querySelector('[data-train-hint]')!;
      // 選ぶ前の「おすすめ」と理由（D362）
      const lines = [trainAdviceHtml(option, lastTraining, c.motivation, read)];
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
      : missing.length && !autoMode
        ? tr('{x}を選ぶと出走', { x: missing.join(lang === 'en' ? ' & ' : '・') })
        : !trained || !fed
          ? watching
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
    // 印と予想オッズは、未勝利戦を勝ち上がってから（D248。レビューの「1戦目から倍率と印が並んで、賭けごとっぽい」。はじめの数戦は、カモと戦績だけ）
    const oddsShown = c.stage !== 'maiden';
    // 予想オッズは、どのレースの出走表にも（持ち主の「未勝利とかG2,G3とかだったら予想オッズおいてもらえるといい」。D219）
    // 予想オッズは、出走表のレースを何度か走らせた勝つ見こみから（D266。持ち主の「オッズに信憑性を感じない」。前は見物人の人気の作り話）
    const odds = oddsShown ? fieldOdds(field, option, rulesOfCareer(c), c.ability) : null;
    // 印は、予想オッズの低い順（D272。持ち主の「しるしとオッズが全然あってない」）
    const marks = odds ? oddsMarks(odds) : [];
    fieldInfo = { field, option, odds };
    // 作戦のすすめ: おまかせのときの作戦に使う。版8からは画面に出さない（答えを言うことになり、予想ペースと数え方もずれる。D330。辛口レビュー第5回）
    const advice = tournament ? tacticAdvice(field, memo, rulesOfCareer(c), option.course.segments.at(-1)?.kind) : null;
    if (advice && autoTactic) {
      autoTactic = false;
      tactic = advice.pick;
      refresh();
      return;
    }
    // 作戦（版19から）: 上の絵にみんなを並べ、そのすぐ下に、出走表と作戦を1つにした板（D443）。題はレースの名前に、選びおわった札はしまう（D440）
    const rivals = field.filter((rival) => !rival.isPlayer).map((x) => x.tactic);
    const choosing = planned && tournament;
    if (choosing) {
      app.querySelector('[data-sides-slot]')!.innerHTML = fieldBoardHtml({
        entries: field.map((x, i) => ({
          ...x,
          name: x.isPlayer ? x.name : shownName(x.name),
          mark: oddsShown ? markIcon(marks[i]) : '',
          odds: odds?.[i] ?? null,
        })),
        choices: tacticChoices(rivals, option.course, rulesOfCareer(c)),
        tactic,
        rules: rulesOfCareer(c),
        course: `${courseBar(option.course)}<b class="nobr dot">${String(courseLength(option.course))}m</b>${weatherTag(option.weather)}${goingTag(option.going)}`,
        lean: leanLine(c),
        risk: cupRace ? finalLine() : riskLine(c, option.grade ?? c.stage),
      });
      app.querySelector('[data-risk-slot]')!.replaceChildren();
      const lanes = { kind: 'lanes', lane: field.find((x) => x.isPlayer)?.lane ?? 1, rivals: stageRivals(field), tired: fatigueToday() } as const;
      // 列を押しても出走表は作り直さない（自分のカモが動くところを見せる）。「走る」で、選んだ作戦にして出走
      bindField(app, {
        pick: (picked, mine) => {
          tactic = picked;
          stage.show({ ...lanes, mine });
        },
        go: () => {
          goBtn.click();
        },
      });
      setBarTitle(app, optionTitle(c, option));
      for (const el of app.querySelectorAll('[data-goal], [data-plans], [data-plan-guide]')) el.classList.add('simple-hide');
      stage.show({ ...lanes, mine: columnOf(tactic) });
      stage.fit(app.querySelector('[data-sides]'));
    }
    app.querySelector('[data-field]')!.innerHTML = `
      ${choosing ? `<details class="frame" data-entries><summary class="dot">${tr('くわしい出走表')}</summary>` : '<section class="frame" data-entries>'}<h2><span class="stepno dot">${PADDOCK_STEP.field}</span>${tr('出走表')}　<span class="nobr">${esc(courseLabel(option.course))}</span> ${weatherTag(option.weather)}</h2>
        ${choosing ? paceHintHtml(field, rulesOfCareer(c), option.course) : ''}
        <table class="entries">${field
          .map(
            (e, i) => `<tr class="${e.isPlayer ? 'me' : ''}"><td>${laneChip(e.lane)}</td><td>${lookDuck(e, pdSeed, field.length, 2)}</td>
          <td>${esc(e.isPlayer ? e.name : shownName(e.name))}${e.isPlayer ? tr('<span class="tag yellow">あなた</span>') : ''}${markTags(e, oddsShown && marks[i] === '◎')}<div class="owner">${ownerText(e)}${recTag(e)}${e.record?.recent?.length ? recentHtml(e.record.recent) : ''}</div></td>
          ${tournament ? `<td class="tac dot ${isFront(e.tactic) ? 'senko' : ''}">${tacticCell(e, planned)}</td>` : ''}${oddsShown ? `<td class="mark dot">${markIcon(marks[i])}</td><td class="r dot">${(odds?.[i] ?? 0).toFixed(1)}${tr('倍')}</td>` : ''}</tr>`,
          )
          .join('')}</table>
        <details class="paddock"><summary class="small dot">${tr('見かた')}</summary><div class="small muted">${oddsShown ? markLegend() : ''}${tr('持ち主のいるカモは、ほかの人が同じ段で走らせたカモ（自動マッチング）。持ち主のないカモは CPU。')}${oddsShown ? tr('予想オッズは、コンピューターがこのレースを何度も走らせた勝つ見こみに、人気のぶれを足したもの（あなたのカモは、隠れた得意を知らないものとして）。印は、予想オッズの低い順。') : tr('印と予想オッズは、未勝利戦を勝ち上がると出ます。')}</div></details>${choosing ? '</details>' : '</section>'}
      ${
        tournament && !planned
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
`;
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
  /** おまかせ（選ぶ札をそのまま決める。D219）。 */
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
    refreshTips(app, tipContext(), lastTraining);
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
    refreshTips(app, tipContext(), lastTraining);
  };
  app.querySelector<HTMLButtonElement>('[data-t-ok]')!.addEventListener('click', (ev) => {
    if (!pickT) return;
    (ev.currentTarget as HTMLButtonElement).hidden = true;
    commitTraining(pickT);
  });
  app.querySelector<HTMLButtonElement>('[data-food-more]')!.addEventListener('click', ({ currentTarget }) => {
    (currentTarget as HTMLElement).dataset.open = '1';
    refreshTips(app, tipContext(), lastTraining);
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
    // 練習のようすは、上のカモの絵で見せる（D440）
    window.scrollTo({ top: 0, behavior: 'smooth' });
    stage.fit(app.querySelector('[data-plans]'));
    const section = trainedSection(t);
    stage.play(
      section ? { kind: 'train', section, ...(mate && plan?.plan === 'drill' ? { mate: mate.look } : {}) } : { kind: 'home', heat: mot + MOOD_HEAT },
      () => {
        const f = trainingFeel(c.ability, t, hashFor(c, 'train'));
        const sec = section;
        feel = sec ? { section: sec, mark: f.mark } : null;
        // 手ごたえの星は、文字の星の記号（スマホで絵文字になることがある）ではなく、ドット絵の星を3つ（光らない星は灰色。D177）
        const lit = FEEL_STARS[f.mark];
        const happy = `${bakeHtml(c, plan?.plan, sec)}${hiddenHtml(c, plan, sec)}`;
        const stars = [0, 1, 2].map((k) => px('star', 2, { gray: k >= lit })).join('');
        // ときどき、練習のようすに性格がのぞく（読みメモの性格の手がかり）
        const th = traitHint(c.ability, hashFor(c, 'trait'));
        traitSeen = th?.trait ?? null;
        feelEl.innerHTML = enPunct(
          `${happy}<span class="feel-mark stars dot m${MARK_CLASS[f.mark]}">${t === 'rest' ? 'zzz' : t === 'fureai' ? px('heart', 2) : stars}</span><span>${esc(trx(f.text))}${sec ? `<br><span class="spark dot">＋ ${luckyFeel(c, plan, sec, planFeel(plan?.plan, sec, event, mate))}</span>${staminaNews(c, plan?.plan)}${polishNews(goal, c, plan?.plan, sec)}${weakHint(c, f.mark)}` : t === 'fureai' ? `<br>${trustUpText(trust)}` : ''}${th ? `<br><span class="peek">${tr('性格のかけら：')}${esc(trx(th.text))}</span>` : ''}</span>`,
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
                ? `<div class="kotsu learned"><span class="dot">${tr('わざを覚えた！')}</span> <b>${name}</b>${wazaRankTag(ks.kotsu.waza)}<div class="small">${esc(wazaEffect(ks.kotsu.waza))}${tr('（このレースから効く）')}</div></div>`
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
          const { news } = prepWait(planned, happy !== '' || Boolean(ks.learnedNow));
          stage.wait(() => app.querySelector<HTMLButtonElement>(`[data-f="${next}"]`)?.click(), news);
        }
      },
      prepWait(planned).train,
    );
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
    const r = feed(c.ability, f, foodHistory, hashFor(c, 'food'), rulesOfCareer(c));
    mood = r.mood;
    loveSection = r.hint;
    const feelEl = app.querySelector<HTMLElement>('[data-feel-food]')!;
    stage.play(
      { kind: 'eat', mood: r.mood, food: f },
      () => {
        const mark = r.mood === 'love' ? px('heart', HEART_SCALE) : r.mood === 'sulk' ? '×' : '○';
        const effect = r.mood === 'love' ? tr('＋ やる気が上がった') : r.mood === 'sulk' ? tr('－ やる気が下がった') : tr('おなかいっぱい');
        feelEl.innerHTML = enPunct(
          `<span class="feel-mark dot m${MOOD_CLASS[r.mood]}">${mark}</span><span>${esc(trx(r.text))}<br><span class="spark dot ${r.mood === 'sulk' ? 'down' : ''}">${effect}</span>${foodGrowLine(c.date, f, training)}</span>`,
        );
        fed = true;
        sfx(r.mood === 'sulk' ? 'sulk' : 'eat');
        showMot();
        stage.show({ kind: 'home', heat: mot + MOOD_HEAT, tired: fatigueToday() });
        refresh();
      },
      prepWait(planned).meal,
    );
    refresh();
  }
  // おすすめで決める（D137）: ヒントの札のとおりに、レース（合いそうがいちばん高い）→ 調教（効く）→ エサ（好物。分からなければ、いちばん長い区間に合うエサ。すねるものはさける）→ 作戦（目安）を選ぶ
  /** おすすめで決める（「おまかせで出走」から呼ぶ）。 */
  const autoPick = () => {
    if (training || food) return;
    autoMode = true;
    const btn = app.querySelector<HTMLButtonElement>('[data-auto]');
    if (btn) btn.disabled = true;
    // レースとエサは src/core/duckauto.ts（動画の道具と同じ選び方。D365）。版19からは、札の中身（D397）
    if (!option) app.querySelector<HTMLButtonElement>(`[data-o="${plan ? opts.indexOf(all[plan.option]!) : autoOption(autoMarks)}"]`)?.click();
    const o = option ?? opts[0]!;
    // 調教は、画面の「おすすめ」と同じ（D362。信頼0のうちは、ふれあうで読みメモを開く。D363）
    const t: Training = plan?.training ?? trainAdvice(o, lastTraining, c.motivation, read).pick;
    autoTactic = !planned;
    autoFood = plan?.food ?? pickAutoFood(c.races, o, rulesOfCareer(c));
    app.querySelector<HTMLButtonElement>(`[data-t="${t}"]`)?.click();
  };
  /** そのまま出走まで進む（版19で作戦を選べるカモは、作戦のボタンを押すまで待つ）。 */
  const goAuto = () => {
    sfx('tap');
    autoGo = !planned || !tournament;
    // かんたんな出走前（D314）: 調教とエサのようす（手ごたえ）は見せる。選ぶ札と説明はしまったまま
    app.querySelector('.manual-row')?.remove();
    app.querySelectorAll('.step-box.simple-hide, .go-dock.simple-hide').forEach((el) => el.classList.remove('simple-hide'));
    if (planned) matchP = fetchMatch(c, plan ? fieldStage(c, plan.race) : c.stage);
    if (planned && tournament) goBtn.closest('.go-dock')?.classList.add('simple-hide');
    app.querySelectorAll('.step-box .adv').forEach((el) => el.classList.add('simple-hide'));
    autoPick();
  };
  app.querySelector('[data-auto]')?.addEventListener('click', () => {
    plan = plans[0] ?? null;
    goAuto();
  });
  bindPlans(app, (name, aim) => {
    const card = plans.find((x) => x.plan === name)!;
    plan = aim ? aimed(c, card, aim) : card;
    goAuto();
  });
  goBtn.addEventListener('click', async () => {
    // ほかの画面へ移るところなら、ひとりでに走りださない（D463。走りだすまでに「今日のカモへ」を押すと、1戦を使っていた）
    if (!app.contains(goBtn) || hold.waiting()) return;
    if (!fieldInfo || !training || !food || goBtn.dataset.done) return;
    goBtn.dataset.done = '1';
    lockField(app, true);
    hold.begin();
    const o = fieldInfo.option;
    const choice: TurnChoice = {
      option: all.indexOf(o),
      training,
      food,
      ...(tournament ? { tactic } : {}),
      ...(match ? { match: match.id } : {}),
      ...(plan ? { plan: plan.plan } : {}),
    };
    if (match) rivalLog[String(match.id)] = match.rivals;
    if (c.races.length === 1) count('race2');
    // 今日の卵: サーバーが同じ手順で再現して残す（通信できないときは走らない）
    const err = await seasonPost('/api/kamo/season/turn', { week: c.date, name: c.name, turn: choice });
    if (err && !(await turnArrived(c))) {
      // 出走前のまま日が変わっていたら、今日の卵へ（D464。前は「今日の卵ではありません」で止まっていた）
      if (dayOver(c)) return void toNewDay();
      hold.end();
      // 作戦の板があるときは、列のすぐ下の欄（先に見つかる）
      app.querySelector('[data-go-err]')!.textContent = err;
      delete goBtn.dataset.done;
      lockField(app, false);
      return;
    }
    saveAlbum(addDay(loadAlbum(), season?.today ?? date));
    const out = playTurn(c, KEY, choice, true, match?.rivals ?? []);
    turnLog.push(choice);
    raceScreen(out.prep.field, out.result, {
      outcome: out,
      ...(o.going ? { going: o.going } : {}),
      title: optionTitle(c, o),
      course: o.course,
      weather: o.weather,
      training,
      food,
      odds: fieldInfo.odds,
      feel,
      loveSection,
      motivation: mot,
      tactic: choice.tactic,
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
    // 3枚の札の日は、相手を1羽ずつ見せる演出をはさまない（D449。すぐあとの作戦の絵に、みんなが並ぶ）
    if (planned) {
      box.innerHTML = `<p class="small center muted" role="status">${tr('マッチング中')}</p>`;
      match = await matchP;
      showField();
      return;
    }
    // 枠の並び（自分の枠は相手によらず決まる）
    const base = nextField(prepCareer(), KEY, tr0, o, mot * MOTIVATION_SPEED + extraCond(), tactic).field;
    box.innerHTML =
      enPunct(`<section class="frame matching"><h2><span class="stepno dot">${PADDOCK_STEP.field}</span>${tr('出走表')}　<span class="dot match-title" data-mtitle>${tr('マッチング中')}</span></h2>
      <table class="entries">${base
        .map(
          (e) => `<tr class="${e.isPlayer ? 'me' : 'waiting'}" data-lane="${e.lane}"><td>${laneChip(e.lane)}</td>
        <td>${e.isPlayer ? duck(myLook(e.look), e.lane, 2) : `<span class="shadow">${duck(0, e.lane, 2)}</span>`}</td>
        <td>${e.isPlayer ? `${esc(e.name)}<span class="tag yellow">${tr('あなた')}</span>` : `<span class="muted">${tr('探しています…')}</span>`}</td></tr>`,
        )
        .join('')}</table>
      <div class="small muted" data-msum>${tr('同じ段を走った、ほかの人のカモを探しています')}</div></section>`);
    box.scrollIntoView({ block: 'nearest' });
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
        `<td>${laneChip(e.lane)}</td><td>${duck(e.look, e.lane, 2)}</td><td>${esc(shownName(e.name))}${markTags(e)}<div class="owner">${ownerText(e)}${recTag(e)}</div></td>`,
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
    showField();
  }
  /** 相手がそろった: 出走表と、次に選ぶところを見せる。 */
  function showField(): void {
    matched = true;
    if (!app.contains(goBtn)) return;
    refresh();
    showChoice(goBtn);
  }
}

/** 出走表の印の意味（1行）。 */
function markLegend(): string {
  const item = (m: string, w: string) => `<span class="ml">${markIcon(m)}${tr(w)}</span>`;
  return `<span class="mark-legend">${tr('予想の印：')}${item('◎', 'いちばん強そう')}${item('○', '2番手')}${item('▲', '3番手')}${item('△', '穴')}</span><br>`;
}

/** 「開いた」を送った日（日本時間）。開いたまま日をまたいで戻ってきたら、その日の「開いた」も送る（D275）。 */
let openedOn = '';
/** はじめの画面を読んだ日（開いたまま0時をまたいだかを見る。D387）。 */
let loadedDay = jstToday();

/** いまの画面の日付が前の日のままで、今日の卵に替えてよいか（D464。シートを開いているとき・次の画面を待っているとき・出走前やレースの途中は替えない）。 */
function homeIsStale(): boolean {
  if (dateParam || !online || hold.waiting() || document.querySelector('dialog[open]')) return false;
  if (app.querySelector('.season-box')) return staleDay(date, 'duck');
  return app.querySelector('.egg-box') !== null && staleDay(date, 'egg');
}

/** 開いたまま日をまたいで画面に戻ってきたら（または、さわったら）、その日の「開いた」を送る（次の日も来た を取りこぼさないように。D275）。開きっぱなしでだれもさわらない画面は、数えない（D464）。 */
function openedAgain(): void {
  if (document.visibilityState !== 'visible' || !openedOn) return;
  const today = jstToday();
  if (today === openedOn) return;
  openedOn = today;
  void afterTouch(firstTouch(globalThis), [sendCount('open')], () => count('touch'));
}

/** 開いたまま日が変わったかを見張る: 「開いた」を数えなおし（D275）、卵か今日のカモの画面は、今日の卵に替える（D464）。 */
function watchDayChange(): void {
  for (const kind of ['visibilitychange', 'pointerdown', 'keydown']) document.addEventListener(kind, openedAgain);
  window.addEventListener('pageshow', openedAgain);
  watchNewDay(homeIsStale, () => void toNewDay());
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
  /** 出走表に出した予想オッズ（番狂わせの知らせに使う）。 */
  odds: number[] | null;
  feel?: Clues['feel'];
  loveSection?: Clues['loveSection'];
  motivation?: Motivation;
  /** 選んだ作戦（トーナメント）と、調教で見えた性格。 */
  tactic?: Tactic;
  traitSeen?: Quirk | null;
  /** 自分のレースなら、コアの playTurn の結果（記録を足したカモを含む）。 */
  outcome?: TurnOutcome;
  /** 結果の画面のかわりに呼ぶ（人と人の対戦。D107）。 */
  onDone?: () => void;
}

/** 先頭がここまで進んだら、走り出したとみて「〇番手」を出す（m。D460）。 */
const OFF_M = 4;
/** レースの画面。決まった結果をアニメで見せ、実況を添える。 */
function raceScreen(runners: Entrant[], run: RaceResult, rc: RaceCtx): void {
  // 英語の画面では、相手の名前をローマ字に（D460）
  const { field, result } = lang === 'en' ? romajiRace(runners, run) : { field: runners, result: run };
  const { scale, width } = raceView();
  const races = rc.outcome?.career.races.length ?? 0;
  mount(raceHtml({ course: rc.course, weather: weatherTag(rc.weather), width, scale, races, fast }), 'race', rc.title);
  const { canvas, height } = fitRace(app, field.length, scale);
  const shotTag = app.querySelector<HTMLElement>('[data-shot]')!;
  const orderEl = app.querySelector<HTMLElement>('[data-order]')!;
  const marker = app.querySelector<HTMLElement>('[data-marker]')!;
  /** 順位の帯に出しているもの（実況も、いまの先頭をここで見る。D459）。 */
  const seen: OrderSeen = { order: [], done: false, off: false, photo: null, moved: null };
  const showOrder = () => {
    orderEl.innerHTML = orderHtml(seen.order, field, { races, ...seen });
    seen.moved = null; // 札などで書き直したとき、もう一度跳ねない
  };
  const caption = runCaption(
    app.querySelector('[data-caption]')!,
    (quiet) => {
      if (!quiet) sfx('talk');
    },
    () => seen.order[0],
  );
  const goalTick = Math.ceil(Math.min(...result.finish));
  const mine = field.findIndex((duck) => duck.isPlayer);
  let left = false;
  const done = () => {
    if (left) return;
    left = true;
    caption.stop();
    if (rc.onDone) rc.onDone();
    else resultScreen(field, result, rc);
  };
  const play = playRace({
    canvas,
    height,
    // 絵だけ、自分のカモを着せ替える（D214。結果の計算は field のまま）
    field: field.map((e) => (e.isPlayer ? { ...e, look: myLook(e.look) } : e)),
    // 実況は、争いと関係のない行を除き、直線の順位を見て足す（D459）
    result: { ...result, events: castEvents(result, field, courseLength(rc.course), goalTick, rc.outcome && storyOf(rc.outcome.career.races, rc.title)) },
    course: rc.course,
    weather: rc.weather,
    ...(rc.going ? { going: rc.going } : {}),
    tired: rc.outcome && career ? tiredRan(career, rc.outcome.career.races.at(-1)) : 0,
    colors: COLORS,
    width,
    scale,
    speed: () => playSpeed(rc.course) * (fast ? 2 : 1),
    hurry: () => (fast ? 2 : 1),
    onShot: (shot) => {
      showShot(shotTag, shot, field);
    },
    onOrder: (order, _leader, done) => {
      Object.assign(seen, {
        order,
        done,
        moved: moveOf(seen.order, order, mine),
      });
      showOrder();
    },
    onLeader: (leaderPos) => {
      if (!seen.off && leaderPos > OFF_M) {
        seen.off = true;
        showOrder();
      }
      marker.style.left = `${Math.min(100, (leaderPos / courseLength(rc.course)) * 100)}%`;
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
      // 自分のカモが転んだら、その場で「ずっこけ」の音（D198。D376 で転んだ絵と同じときに）。ハプニングの実況は赤い「！」の札（D198・D419）。大事な行は捨てない（D330）
      const se = eventSfx(e, mine);
      if (se) sfx(se);
      caption.push(talkItem(e, { mine, quiet: se !== null, goal: e.tick === goalTick && e.who === 'kuma' && e.i === undefined }));
    },
    onPhoto: (pair) => {
      seen.photo = pair;
      showOrder();
      const box = app.querySelector<HTMLElement>('[data-photo]');
      if (!box) return;
      box.classList.toggle('hide', !pair);
      if (!pair) return;
      const lanes = pair.map((i) => field[i]!.lane);
      box.innerHTML = photoHtml(lanes);
      caption.push(photoItem(lanes));
    },
    // 見せ場のカットイン（D229。大逆転・KAMO CUP 優勝。配信で切り抜きたくなる瞬間）
    onGoal: () => {
      const hl = raceHighlight(
        result,
        field.findIndex((x) => x.isPlayer),
        isFinalName(rc.title),
      );
      const cut = app.querySelector<HTMLElement>('[data-cut]');
      if (!hl || !cut) return;
      cut.classList.toggle('low', mineIsHigh(canvas.dataset.mine, height));
      showCut(cut, hl, hl === 'kamocup' ? tr('{cup} 優勝！', { cup: rc.title }) : tr('大逆転！'));
    },
    onAwake: () => {
      showAwakeCut(app.querySelector('[data-cut]')!);
    },
    onEnd: () => {
      const meIdx = field.findIndex((x) => x.isPlayer);
      const won = meIdx >= 0 && result.order[0] === meIdx;
      sfx(won ? 'win' : 'finish');
      setTimeout(done, RACE_END_PAUSE_MS[won ? 'won' : 'lost']);
    },
  });
  stop = () => {
    left = true; // ゴールのあとの間に離れたら、結果を出さない（D463）
    caption.stop();
    play.stop();
  };
  sfx('start');
  app.querySelector('[data-speed]')!.addEventListener('click', (ev) => {
    fast = !fast;
    (ev.target as HTMLElement).textContent = speedLabel(fast);
  });
  app.querySelector('[data-skip]')!.addEventListener('click', done);
}

// ---------------------------------------------------------------- 結果

/** 結果の絵に重ねる、着順の下の1行（after は走ったあとのカモ）: 優勝・出走権・昇級・勝ちのひとことか、1着までの差。 */
function heroLine(place: number, gap: number, after: Career | undefined, now: { champ: boolean; ticket: boolean; up: boolean }): string {
  if (place !== 1 && !now.up) return behindText(gap);
  if (!after) return winShout([]);
  if (now.champ) return `${trx(careerHead(after))}${lang === 'en' ? '!' : '！'}`;
  if (now.ticket) return tr('{cup} の出走権を獲得！', { cup: nextFinal(after) });
  if (!now.up) return winShout(after.races);
  const reached = tr(CLASS_LABEL[CLASS_ORDER[after.peak ?? 0]!]);
  return `${reached}${after.stage === 'retired' ? tr('に届いた！（今日はここまで）') : tr('へ昇級！')}`;
}

/** 結果の画面: 着順と空の絵（D440）・名前とクラスの道・お知らせ・着順のわけ・区間タイム・くわしく。 */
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
        return `<td class="r dot ${v === best[j] ? 'best' : ''}">${clockText(v)}</td>`;
      })
      .join('')}<td class="r dot total">${clockText(clockTotal(result.table[i]!))}</td></tr>`;
  });
  const c = career;
  if (!c || me < 0) return void goHome();
  const first = c.races.length === 0;
  const up = !!rc.outcome && (rc.outcome.career.peak ?? 0) > (c.peak ?? 0);
  // 昇級ポイント（D109）: 1着でなくても、このレースで何点たまり、あと何点で上がるか（どのレースにも意味がある）
  const lastRec = rc.outcome?.career.races[rc.outcome.career.races.length - 1];
  const ptsLine =
    rc.outcome && c.stage !== 'kessho' && !up
      ? ptsHtml(rc.outcome.career, c.stage === 'junkessho' ? (GRADE_EARN[lastRec?.stage === 'g2' ? 'g2' : 'junkessho'][place - 1] ?? 0) : null)
      : '';
  const gap = place > 1 ? tableGap(result.table[me]!, result.table[result.order[0]!]!) : 0; // 表の合計の差と、いつも合う
  const before = rc.motivation ?? c.motivation;
  const after = motivationAfterRace(before, place, up, field.length, lastRec ? { ability: c.ability, rec: lastRec } : undefined);
  const happy = place === 1 || up;
  // G1 で1着（シーズンの優勝）。いちばんの見せ場なので、見出しをそのまま出す（D139）
  const champ = !!rc.outcome && crownedNow(rc.outcome.career);
  // このレース（G1 の勝ち）で KAMO CUP の出走権を獲得した（D227）
  const ticketNow = !!rc.outcome && hasKamoCupTicket(rc.outcome.career) && !hasKamoCupTicket(c);
  // このレースで引退が決まった（D218。開き直して初めて分かる、とならないように、結果の画面で理由といっしょに知らせる）
  const retiredNow = rc.outcome?.career.stage === 'retired';
  const reasons = retiredNow && !champ ? retireReasons(rc.outcome!.career).map((line) => trx(line)) : [];
  const reasonsHtml = reasons.length > 0 ? `<div class="retire-note" data-retire-note>${reasons.join('<br>')}</div>` : '';
  if (up) sfx('levelup');
  // 一緒に走ったカモを図鑑に入れる（新しく出会った数を見せる）
  const { album, fresh } = addSeen(
    loadAlbum(),
    // 図鑑は生まれつきの見た目で数える（ほかの人のカモは、かぶりものをかぶった番号で走る。D217）
    field.map((e) => bornLook(e.look)),
  );
  saveAlbum(album);
  const albumLine = fresh.length
    ? `<div class="small album-new">${tr('カモ図鑑 +')}${fresh.length}${tr('（ぜんぶで{n}羽）', { n: album.seen.length })}</div>`
    : '';
  // このレースで覚えたわざと、直ったくせ（D236）。引退の日は知らせない（もう走らない。伸びのお知らせも同じ。D459）
  const { learned = [], cured = [] } = (retiredNow ? undefined : rc.outcome?.career.races.at(-1)) ?? {};
  const curedLine = cured.length
    ? `<div class="waza-new" data-cured><span class="dot">${tr('くせが直った！')}</span>${cured.map((k) => `<div class="small"><b>${esc(tr(KUSE_NAME[k]))}</b>　${tr(CURED_TEXT[k])}</div>`).join('')}</div>`
    : '';
  // 会心の調教（D294）・大化け・覚醒（D418）・コツの日・併せ鴨（D388）: このレースの調教で、大きく伸びた
  const boostLine = growthNews(rc.outcome?.career.races.at(-1), retiredNow, rulesOfCareer(c), sectionGrowth(c, rc.outcome?.career ?? c));
  if (boostLine) sfx('levelup');
  const learnedLine = learned.length
    ? `<div class="waza-new"><span class="dot">${tr('わざを覚えた！')}</span>${learned.map((w) => `<div class="small"><b>${esc(tr(WAZA_NAME[w]))}</b>${wazaRankTag(w)}　${esc(wazaEffect(w))}</div>`).join('')}</div>`
    : '';
  if (learned.length) sfx('levelup');
  // 次の卵に星がついた（D397）
  const starLine = rc.outcome && rulesOfCareer(rc.outcome.career) >= NEST_RULES ? starNewsHtml(c.races, rc.outcome.career.races) : '';
  if (starLine) sfx('levelup');
  // 今日の強敵（D399）と昨日のカモ（D466）がいたレースなら、勝ち負けを大きく出す
  const rivalNews = raceNews(field, result, me, { stage: lastRec?.stage ?? c.stage, after: rc.outcome?.career.stage ?? c.stage });
  if (rivalNews.won) sfx('levelup');
  // 人気薄で G1 を勝った（D453）。引退の画面でも言えるように覚えておく
  const upsetNews = noteUpset(c, lastRec, rc.odds?.[me], rc.title);
  // このレースで見えた性格（実況で触れられたもの＋調教のようす）
  const seenTraits = rc.outcome
    ? rc.outcome.seenTraits
    : [...new Set<Quirk>([...result.events.filter((e) => e.i === me && e.trait).map((e) => e.trait!), ...(rc.traitSeen ? [rc.traitSeen] : [])])];
  // 勝ったほかの人のカモ（ゴースト）の数
  const beat = rc.outcome ? rc.outcome.beat : result.order.slice(place).filter((i) => field[i]!.owner).length;
  const senkoN = field.filter((e) => isFront(e.tactic)).length;
  const paceNow = result.pace;
  // 着順のわけ（D392）: 作戦とペース・スタミナのふりかえりも、この枠に出す（版7までのペースのないレースは、前の1行のまま）
  const planned = rulesOfCareer(c) >= PLAN_RULES;
  const nextRisk = rc.outcome && planned ? retireRisk(rc.outcome.career) : null;
  const reason = paceNow
    ? placeReason(field, result, me, rc.course, rc.weather, rc.training, {
        seed: hashSeed(`why:${c.date}:${String(c.eggNo)}:${c.name}`) + c.races.length,
        tired: tiredCause(c, lastRec),
        ...(rc.outcome && rulesOfCareer(c) >= TIRED_RULES ? { stillTired: tiredNow(rc.outcome.career) > 0 } : {}),
        motivation: before,
        foodCond: lastRec?.food ? foodRaceEffect(c.ability, lastRec.food, rulesOfCareer(c)).cond : 0,
        polish: rc.outcome ? polishCond(c, rc.outcome.prep.option) : 0,
        rules: rulesOfCareer(c),
        ...(lastRec?.plan ? { plan: lastRec.plan, higher: classIndex(lastRec.stage) > classIndex(c.stage) } : {}),
        leanKnown: leanSeen(c.races.map((r) => r.clues ?? {})) !== null,
        event: lastRec ? eventPart(lastRec) : undefined,
        ...(rc.outcome && planned ? afterRace(c, rc.outcome.career, nextRisk) : {}),
      })
    : null;
  // 決め手の1行（D315。辛口レビューの「選んだことが効いたのか、負けた理由が見えない」）。着順のすぐ下に出す
  const keyLine = raceKeyLine(result, me, rc.course, rc.training, field.length, place);
  const keyHtml = keyLine
    ? `<div class="key-line" data-key-line>${keyLine
        .split('。')
        .map((x) => esc(trx(x)))
        .join(lang === 'en' ? '. ' : '。')}</div>`
    : '';
  const sixTactics = tacticsFor(rulesOfCareer(c)).length > TACTICS.length;
  const extraReview = [
    ...(rc.tactic && !paceNow
      ? [
          `${tr('作戦は「')}${tr(TACTIC_LABEL[rc.tactic])}${sixTactics ? tr('」。このレースの前に行くカモは') : tr('」。このレースの先行は')}${senkoN}${tr('羽')}${senkoN >= SENKO_CROWD ? tr('（前が競り合ってばてやすい）') : ''}`,
        ]
      : []),
    // 性格の名前は、信頼が上がってから（D201。信頼が低いうちは、かけらが見えたことだけ。くわしくは実況と読みメモの手がかりで）
    ...(trustOf((rc.outcome?.career ?? c).races) >= TRUST_FOR.traits
      ? seenTraits.map((q) => `${tr('性格が見えた：')}${tr(QUIRK_LABEL[q])}`)
      : seenTraits.length
        ? [tr('性格のかけらが見えた（信頼が上がると、名前が分かる）')]
        : []),
  ];
  const growthLineNews = retiredNow || !rc.outcome ? '' : growthNewsHtml(c, rc.outcome.career);
  if (growthLineNews) sfx('levelup');
  // 「くわしく」にしまうもの（D400）: 着順のわけの3行・決め手・勝った人のカモの数・図鑑・やる気・ふりかえり
  const review = [...raceReview(field, result, me, rc.course, rc.weather, rc.training), ...extraReview];
  const moreLines = [
    reason ? placeRowsHtml(reason, rc.course) : '',
    keyHtml,
    beat > 0 ? `<div class="small">${tr('ほかの人のカモに')} <b class="hit">${beat}${tr('羽')}</b> ${tr('勝った')}</div>` : '',
    albumLine,
    retiredNow ? '' : moodChangeHtml(before, after),
    reviewHtml(review.map((l) => esc(trx(l)))),
  ];
  /** 引退の回数を数えはじめたこと・G1 の1着に近づいたこと（3枚の札の日。D454）。 */
  const ran = planned ? rc.outcome?.career : undefined;
  const outNews = ran ? [...outLines(c, ran, nextRisk), triesNews(c, ran)] : [];
  const closer = ran && !retiredNow ? g1Closer(ran) : '';
  const shout = heroLine(place, gap, rc.outcome?.career, { champ, ticket: ticketNow, up });
  const endText = `<div class="end-text ${happy ? 'won' : 'lost'}"><div class="badge dot">${placeStr(place)}</div>
    <div class="dot hero-line${champ ? ' champ' : ''}">${shout}</div>${timeHtml(result.table, result.order, me, up)}</div>`;
  mount(
    `
    <div class="result-hero">${stageHtml(tr('{name}のようす', { name: c.name }), endText)}
      ${whoHtml(rc.outcome?.career ?? c, rc.outcome && !retiredNow ? rc.outcome.career.stage : c.stage)}
      <div class="end-news">${rivalNews.top}${reasonsHtml}${upsetNews}${ptsLine}${rivalNews.html}${boostLine}${starLine}${growthLineNews}${learnedLine}${curedLine}</div></div>
    ${first ? (retiredNow ? guide('着順と、走りの手がかり（ふりかえり）。このカモは、このレースで引退です') : guide('着順と、走りの手がかり（ふりかえり）。「次へ」で次のレースへ')) : ''}
    ${reason ? placeSummaryHtml(reason, { place: placeStr(place), retired: retiredNow, planned, risk: outNews.filter(Boolean).join('<br>'), closer }) : ''}
    <details class="frame splits-box" open><summary class="dot">${tr('着順と区間タイム')}　<span class="nobr">${esc(courseLabel(rc.course))}</span> ${weatherTag(rc.weather)}</summary>
      <table class="final splits"><tr><td></td><td></td><td></td>${kinds.map((s) => `<td class="r dot">${tr(SECTION_LABEL[s])}</td>`).join('')}<td class="r dot total">${tr('合計')}</td></tr>${rows.join('')}</table>
      <div class="small muted">${tr('黄色は区間でいちばん速かったカモ')}${twiceNote(rc.course)}</div></details>
    ${moreHtml(moreLines.join(''))}
    ${rc.outcome && !retiredNow ? tomorrowLine(rc.outcome.career) : ''}
    <div class="go-dock"><button class="go dot" data-next${retiredNow ? ' data-last-run' : ''}>${retiredNow ? tr('引退式へ') : tr('次へ')}</button></div>`,
    'home',
    `${rc.title} ${tr('結果')}`,
  );
  // 空は、負け方で変わる（惜しい負けは夕焼け・ふつうは曇り・大きく離されたときだけ雨。D440）
  const stage = startStage(app, () => myLook(c.look), {
    kind: 'end',
    sky: endSky(happy ? 1 : place, gap, clockTotal(result.table[result.order[0]!]!), lastRec?.cup !== undefined),
    tired: tiredEnd(c, lastRec),
  });
  stage.fit(app.querySelector('[data-reason]'), GO_DOCK_H);
  stop = () => stage.stop();
  bindMore(app);
  // 1戦ごとの賞金が手もちの pt に入っている（D210）。上の帯を読みなおして、増えた分を見せる
  if (online) void refreshWallet();
  app.querySelector('[data-next]')!.addEventListener('click', (ev) => {
    const btn = ev.currentTarget as HTMLButtonElement;
    if (btn.dataset.done) return;
    btn.dataset.done = '1';
    if (!rc.outcome) return void goHome();
    career = rc.outcome.career;
    // 引退したら、読み当ての前にお別れの場面（D238。いきなり読み当てにしない）
    if (career.stage === 'retired') retireFlow(career);
    else if (career.stage === c.stage) void nextRace();
    // 3枚の札の日は、昇級を結果の画面で祝ってあるので、同じ知らせの画面をはさまない（D449）
    else if (planned) restThenNext(c.stage);
    else stageScreen(c.stage, place, rc.motivation ?? c.motivation);
  });
}

/** 同じ区間が2回あるコースの、表のことわり（「4区間なのに、表は3列」。D460）。 */
function twiceNote({ segments }: Course): string {
  const twice = SECTIONS.filter((s) => segments.filter(({ kind }) => kind === s).length > 1);
  return twice.length > 0 ? `<br>${tr('{s}は、2つの区間の合計', { s: twice.map((s) => tr(SECTION_LABEL[s])).join('・') })}` : '';
}

/** 次の出走前へ。未勝利（previous）を脱出したところなら、その前に区切りの広告（D223。1羽に1回まで）。 */
function restThenNext(previous: string): void {
  const c = career!;
  if (isMaidenEscape(previous, c.stage))
    adBreak(adsMode, c.date, () => void nextRace(), `${myDuck(c.look, DUCK_SCALE_INTRO, 'smile')}${px('zzz', AD_ZZZ_SCALE)}`);
  else void nextRace();
}

/** 勝ち上がり・負けの合間の画面（3枚の札の日より前の卵だけ。D449）。 */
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
      ? `<div class="mot-row center">${tr('やる気')} ${motivationTag(before)} → ${motivationTag(c.motivation)}</div><div class="small center">${tr(motivationChangeText(place, c.motivation - before))}</div>`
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
      restThenNext(prev);
    },
    { once: true },
  );
  app.querySelector('[data-home]')!.addEventListener('click', () => void seasonHome(), { once: true });
}

// ---------------------------------------------------------------- 引退カード

/** お別れの場面（ending-view.ts）から、読み当て・引退カードへ（D459。「引退式へ」で、すぐお別れが始まる。読み当ての途中で離れていたら、読み当ての続きから。D461）。 */
function retireFlow(c: Career): void {
  const toQuiz = (): void => {
    quizScreen(c);
  };
  if (keptQuiz(c)) {
    toQuiz();
    return;
  }
  const parts = { c, look: () => myLook(c.look), upset: recalled(c), sound: sfx };
  mount(endingHtml(parts));
  stop = playEnding(app, parts, toQuiz);
}

/** お別れのあとの「読み当て」（quiz-view.ts）。得意な区間・得意な天気・性格を当てる（答えは、引退カードに載る。D355・D461）。 */
function quizScreen(c: Career): void {
  const choices = traitChoices(c.ability, hashFor(c, 'quiz'));
  const kept = keptQuiz(c)?.picked ?? [];
  const parts = { c, choices, kept, duck: (face: Parameters<typeof myDuck>[2]) => myDuck(c.look, DUCK_SCALE_ANSWER, face), sound: sfx };
  let toCard: (() => void) | null = null;
  mount(quizHtml(parts));
  const answered = (quiz: QuizAnswer): void => {
    quizLog = quiz;
    toCard = retireScreen(c, quiz, endStop);
  };
  const endStop = playQuiz(app, parts, {
    keep: (picked) => {
      keepQuiz(c, { retire: retiredByPlayer, picked });
    },
    answered,
    done: () => toCard?.(),
  });
  stop = endStop;
  // 3つとも答えたあと、記録を送り終わる前に離れていたら、いま送る
  const ready = quizOf(kept);
  if (ready) answered(ready);
}

/**
 * 記録を送って、引退カードを作る。3つとも答えたときに始め、読み当てのまとめを見せているあいだに進める。返すのは「引退カードへ」を押したときに呼ぶ関数。
 * 順位はサーバーが決める（つながらなければ、手元でゴーストと比べる。D284）。
 */
function retireScreen(c: Career, quiz: QuizAnswer, endStop: () => void): () => void {
  const readHits = quizHits(c, quiz);
  const saved = submitRun(c);
  // 読み当てのまとめを見せているあいだに、記録を送り、手元でも比べておく（つながらないときの順位）
  let endDone = false;
  let pending: [number, number, boolean, Saved | null] | null = null;
  const toCard = (): void => {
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
  };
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
    // 答え合わせが終わるまでは取っておく（サーバーの返事があれば、それを優先）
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
    // 見出しは、サーバーと同じ日本語の文（shownHead）を元にして、見せるときに訳す
    const head = shownHead(c);
    // ひとこと（D109。弱くても貼りたくなるように）
    const tagJa = careerTag(c.races, c.endReason, rulesOfCareer(c));
    // 人気薄で G1 を勝ったカモは、そのことを言う（D453。この端末で描くカードだけ。倍率は記録に残らない）
    const tag = upsetSaid(c) ?? (tagJa ? trx(tagJa) : null);
    const bars = (['run', 'swim', 'fly', 'stamina'] as const)
      .map((key) => {
        const v = Math.round(c.ability[key]);
        const label = key === 'stamina' ? tr('スタミナ') : tr(SECTION_LABEL[key]);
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
    const before = loadAlbum();
    const raised = addRaised(before, {
      date: c.date,
      eggNo: c.eggNo,
      look: c.look,
      name: c.name,
      head,
      topPercent,
      title: titleJa,
      strip,
      ...(rec ? { id: rec.id } : {}),
    });
    // 前の日のカモの読み当てでは、今日遊んだことにしない（D387）
    const album = c.date === date ? addDay(raised, date) : raised;
    saveAlbum(album);
    const dayName = jpDay(c.date) + eggSuffix(c.eggNo);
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
        tag,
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
      ${guide('引退カードは、シェアや保存ができます')}
      ${topPercent <= RARE_TOP ? `<div class="rare-line dot">${tr('上位{n}%の珍しさ！', { n: topPercent })}</div>` : ''}
      <section class="retire card-img"><div data-prev class="boot">${tr('カードを描いています…')}</div></section>
      <div class="btns"><button class="btn yellow dot" data-share>${tr('シェアする')}</button><button class="btn dot" data-save>${tr('横の画像を保存')}</button><button class="btn dot" data-copy>${tr('文をコピー')}</button><button class="btn dot" data-tall>${tr('縦の画像を保存')}</button></div>
      <div class="small muted center saved-line" data-saved></div>
      ${rec ? tomorrowBox(c) : ''}
      <div data-ach-slot role="status"></div>
      ${rec ? guardNudge(c.races.some((x) => x.stage === 'kessho') || album.raised.length >= GUARD_NUDGE_RAISED) || guardLine() : ''}
      ${beatAll > 0 ? `<section class="frame small center">${myDuck(c.look, 2)}${esc(c.name)}${tr('は、ほかの人のカモに')} <b class="hit">${beatAll}${tr('羽')}</b> ${tr('勝ちました')}</section>` : ''}
      <section class="frame"><h2>${tr('答え合わせ（隠れていた能力）')}　<span class="nobr">${tr('読み当て')} ${String(readHits)}/3</span></h2>${bars}
        <div class="small">${tr('得意な天気：')}<b>${tr(WEATHER_LABEL[c.ability.weather])}</b>　<span class="one-line">${tr('性格：')}<b>${traitNames}</b></span></div>${growthLine(c)}${(c.waza ?? []).length ? `<div class="waza-row"><span class="dot">${tr('わざ')}</span>${wazaChips(c.waza ?? [], rulesOfCareer(c))}</div>` : ''}${(c.kuse ?? []).length ? `<div class="waza-row"><span class="dot">${tr('くせ')}</span>${kuseChips(c.kuse ?? [])}</div>` : ''}
        <details class="tips ans-more"><summary class="dot">${tr('くわしく（性格と気質）')}</summary><div class="small traits-ans">${traitsHtml}</div>
        <div class="stat-ans"><div class="small muted">${tr('気質（生まれつき。両はしに得と損がある）')}</div>${STATS.map((s) => `<div class="sbar"><span class="dot">${tr(STAT_NAME[s])}</span><span class="small end">${tr(STAT_ENDS[s][0])}</span><span class="strack">${[-STAT_MAX, -1, 0, 1, STAT_MAX].map((x) => `<i class="${x === statOf(c.ability, s) ? 'on' : ''}"></i>`).join('')}</span><span class="small end">${tr(STAT_ENDS[s][1])}</span></div>`).join('')}</div></details></section>
      <section class="frame small">${tr('賞金')} ${c.prize.toLocaleString('en-US')} pt${tr('（1戦ごとに入っています）')} ${tr('＋ 珍しさ')} ${pt.toLocaleString('en-US')} pt<div class="muted">${rank ? esc(rank.note) : tr('珍しさは、同じ卵を自動で何度も育てて、くらべた順位（上位{n}%）', { n: topPercent })}</div></section>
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
          ? `${tr('記録しました（カードの番号')} ${rec.id}${lang === 'en' ? ')' : '）'}`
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
        ...upsetPlaque(c, head),
        tone: headTone(head),
        races: c.races.map((x) => ({ stage: x.stage, place: x.place, ...(x.cup === undefined ? {} : { cup: x.cup }) })),
        ...(({ head, main }) => ({ record: head, mainWin: main }))(recordParts(c, lang === 'en')), // 戦績（D241）
        topPercent,
        trials,
        title,
        rankReal: real,
        place: rec?.place ?? null,
        readHits,
        readOf: 3,
        answer: answerText(careerAnswer(c), (w) => tr(w), lang === 'en'), // 隠れていた答え（D355）
        waza: (c.waza ?? []).map((w) => tr(WAZA_NAME[w])),
        wazaRank: (c.waza ?? []).map((w) => WAZA_RANK[w]),
        ...(wallet?.equip.frame ? { frame: wallet.equip.frame } : {}),
        ...(wallet?.equip.stage ? { stage: wallet.equip.stage } : {}),
      };
      blob = new Blob([await encodePng(renderKamoCard(cardData), COLORS)], { type: 'image/png' });
      const isTall = showsTall();
      const prev = app.querySelector('[data-prev]');
      sfx('card');
      if (prev) prev.outerHTML = cardHtml(URL.createObjectURL(isTall ? await tallCard(cardData, COLORS) : blob), c.name, isTall);
      // 動くカードは、少し待ってから作る（先に止まったカードを見せる）
      await new Promise((r) => setTimeout(r, CARD_GIF_DELAY_MS));
      const { kamoCardGif } = await import('../../pixel/kamo-card-gif.ts');
      gif = new Blob([kamoCardGif(cardData, COLORS)], { type: 'image/gif' });
      // 縦のカードは止まった絵のまま（動く縦の絵は重いので、保存するときに作る）
      if (isTall) return;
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
  return toCard;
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
  // ふつうのコースの日は、知らせることがないので出さない（D454）
  const course =
    g === 'ryo'
      ? ''
      : `<div class="tb-row"><span class="small muted">${tr('コース：')}</span><b class="dot">${tr(GOING_LABEL[g])}</b><span class="small">${tr('昨夜の雨・風で、{note}', { note: tr(GOING_NOTE[g]) })}</span></div>`;
  return `<div class="event-bar today-bar"><span class="dot ev-tag">${tr('今日のお知らせ')}</span><div class="tb-row"><b class="dot">${tr(ev.name)}</b><span class="small">${tr(ev.note)}</span></div>${course}</div>`;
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
  enterGame();
  const course = courseOf(r.course);
  const result = simulateRace(r.field, r.seed, course, r.weather, true);
  raceScreen(r.field, result, {
    title,
    course,
    weather: r.weather,
    training: null,
    food: null,
    odds: null,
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
                `<a class="my-card" href="/k/${e.id}"><img class="card-png" src="${cardImagePath(e.id!)}" alt="${esc(e.name)}${tr('の引退カード')}" width="1200" height="630" loading="lazy"><span class="small">${jpDay(e.date)}　<b>${esc(e.name)}</b>　${esc(trx(e.head))}</span></a>`,
            )
            .join('')
        : `<section class="frame small center">${tr('まだ引退カードがありません')}</section>`
    }
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  app.querySelector('[data-back]')?.addEventListener('click', () => void goHome());
}

/**
 * みんなの引退したカモ（D329。持ち主の「KAMOCUP内でコミュニティみたいに、カモの引退カードを他の人からも見られるようにしたい」）。
 * 新しい順の引退カードと、賞金ランキング（D426）を、上の2つのボタンで切りかえる。押すと大きく見られる（シェアの着地ページ /k/番号）。
 */
async function retiredScreen(order: RetiredOrder = 'recent'): Promise<void> {
  mount(tr('<div class="boot">引退カードをひらいています…</div>'));
  const html = await retiredHtml(order);
  mount(`
    <div role="heading" aria-level="1" class="res-head dot">${tr(RETIRED_TITLE[order])}</div>
    ${guide(RETIRED_GUIDE[order])}
    ${html}
    <div class="btns"><button class="btn dot" data-back>${tr('卵にもどる')}</button></div>`);
  for (const button of app.querySelectorAll<HTMLElement>('[data-order]'))
    button.addEventListener('click', () => void retiredScreen(button.dataset.order === 'prize' ? 'prize' : 'recent'), { once: true });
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
    <h2 class="dot album-head">${tr('カモ図鑑')} ${al.seen.length}${tr('羽')}</h2>
    <section class="frame small center">${tr('連続')} <b class="hit">${dayCount(st.count)}</b>　${tr('育てたカモ')} ${al.raised.length}${tr('羽')}<br><span class="muted">${tr('一緒に走ったカモも図鑑に入ります。黄色の枠と右上の三角は、あなたが育てたカモ')}</span></section>
    <section class="frame">${seen.length ? `<div class="album-grid">${seen.map((l) => `<span class="album-cell ${raisedLooks.has(l) ? 'mine' : ''}${fresh.has(l) ? ' new' : ''}" title="#${lookNo(l)} ${esc(lookLabel(l) || tr('ふつう'))}">${duck(l, 0, 2)}</span>`).join('')}</div>` : tr('<div class="small muted">まだいません。卵をかえして走らせましょう</div>')}</section>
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

/**
 * 苦手を鍛える意味のひとこと（版9。D331）。手ごたえが「いまひとつ」（△）のときだけ。苦手な区間は、レースで余計に遅れ、鍛えると大きく伸びる。
 */
function weakHint(c: Career, mark: '◎' | '○' | '△'): string {
  return mark === '△' && rulesOfCareer(c) >= WEAK_RULES
    ? `<br><span class="small muted">${tr('苦手な区間ほど、鍛えると大きく伸びる（レースでの遅れも減る）')}</span>`
    : '';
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
      retireFlow(career); // 引退にしたあとのカモを渡す（D464。前のカモのままだと、カードの見出しと肩書きがサーバーの記録とちがった）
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

/** サーバーに鍵と今日の日付を聞いてから始める（ME_TIMEOUT_MS で返事がなければ「つながっていません」。つながったら戻る。D380）。 */
async function boot(): Promise<void> {
  if (lang === 'en') void loadRomaji();
  const touched = firstTouch(globalThis); // さわったか（D391）。読み込み中にさわった人も数えるので、はじめから聞く
  // PWA（D148）: Service Worker とホーム画面に置く合図。サーバーを待たずに始める
  initPwa(() => noticeBar('update', tr('新しい版になりました。開き直すと、新しい画面になります'), { label: tr('開き直す'), onClick: () => location.reload() }));
  watchNetwork();
  watchDayChange();
  initBackGuard(() => {
    if (!hold.waiting()) void goHome();
  }); // スマホの「戻る」でゲームの外に出ない（D345）
  let ahead: Promise<SeasonView | null> | undefined; // 図鑑といっしょに読む今日のカモ（D386。送り直す記録があれば、送ってから読む）
  // 配信モード（D227 で外した）を前に入れた端末の印は消す
  forget('kamo_stream');
  try {
    const res = await fetch('/api/kamo/me', { signal: AbortSignal.timeout(takeMeTimeout()), credentials: 'same-origin' });
    if (res.ok) {
      const sent = [sendCount('open')];
      openedOn = jstToday();
      // 来た元（D270。5つの分け方だけ。アドレスは送らない）。ログインから戻ったときは来た元を数えない（D275）
      const qs = new URLSearchParams(location.search);
      if (!qs.has('account')) sent.push(sendCount(sourceOf(document.referrer, location.pathname, location.host)));
      // 来た元のしるし（D320）: 投稿サイト・記事のリンクの ?via=itch など。決まったしるしだけ
      const via = viaOf(location.search);
      if (via) sent.push(sendCount(via));
      void afterTouch(touched, sent, () => count('touch'));
      const me = (await res.json()) as { key?: unknown; today?: unknown; rules?: unknown };
      if (typeof (me as { operator?: unknown }).operator === 'string') operator = (me as { operator: string }).operator;
      // 決まりの版（D117）: サーバーのほうが新しければ、この画面は古い。開き直してもらう（古い決まりで走ると、サーバーではねられる）
      if (typeof me.rules === 'number' && me.rules > RULES_LATEST) {
        oldVersionScreen();
        return;
      }
      if (typeof (me as { contact?: unknown }).contact === 'string') contact = (me as { contact: string }).contact;
      adsMode = parseAds((me as { ads?: unknown }).ads);
      login = parseLogin((me as { login?: unknown }).login);
      if (typeof me.key === 'string' && ME_KEY_RE.test(me.key)) {
        KEY = me.key;
        online = true;
      }
      if (online && pendingRuns().length === 0 && HOME_PATH_RE.test(location.pathname)) ahead = fetchSeason();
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
  if (online && (k || dl0)) await landInvite(k ? `k:${k[1]}` : `c:${dl0![1]!.toUpperCase()}`);
  if (k) return landingScreen(Number(k[1]));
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
  // 一緒に見る部屋のリンク（D143）は D227 で外した。前のリンクから来たら、ふつうのはじめの画面へ
  if (new URLSearchParams(location.search).has('watch')) history.replaceState(history.state, '', '/duck.html');
  const dl = /^\/c\/([0-9A-Za-z]{6})$/.exec(location.pathname);
  if (dl) {
    if (online) {
      season = await fetchSeason();
      if (season?.name && season.turns.length) career = todayCareer(season);
    }
    return duelScreen(dl[1]!.toUpperCase());
  }
  return goHome(ahead);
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
  const inParens = (text: string): string => `（${text}）`;
  const labels: Partial<Record<string, (note: string) => string>> = {
    run: (note) => `${tr('引退の賞金・珍しさ pt')}${inParens(esc(note))}`,
    prize: (note) => `${tr('レースの賞金')}${inParens(esc(note))}`,
    buy: (note) => `${esc(tr(note))}${tr('を買った')}`,
    invite: (note) => `${tr('シェアから来た人が遊んだお礼')}${inParens(`${esc(note)}${tr('さん')}`)}`,
    invited: () => tr('はじめてのお祝い'),
    // 一緒に見る部屋の「みんなで予想」
    roompick: () => tr('予想の的中'),
    // ここから下は、外したもの（予想・券・道具・pt のエサ・シェアのお礼）の前の記帳（D207・D465）
    final: () => tr('予想の的中'),
    pick: () => tr('予想の的中'),
    last: () => tr('予想の的中'),
    ticketwin: () => tr('予想の的中'),
    ticket: () => `${tr('予想の券')}${tr('を買った')}`,
    item: () => tr('道具を使った'),
    food: (note) => `${tr((FOOD_LABEL as Partial<Record<string, string>>)[note] ?? '')}${tr('をあげた')}`,
    share: () => tr('シェアのお礼'),
  };
  const kindLabel = ({ kind, note }: Wallet['recent'][number]): string => labels[kind]?.(note ?? '') ?? esc(kind);
  return `
    <section class="frame center"><div class="dot shop-pt">${w.pt} pt</div>
      <div class="small">${tr('pt は、レースの賞金（1戦ごと）と、引退の珍しさ pt でたまります。pt は売り買いできず、ほかの人にも渡せません')}</div></section>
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
    ${guide(countsForRank(date, 1) ? '今日いちばんよいカモで決まる、今日の順位' : '今日の1羽目のカモで決まる、今日の順位')}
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

/** 実績の知らせを出さない画面（引退する日の結果から、読み当てまで。D460）。 */
const QUIET = '[data-last-run], [data-ending], [data-quiz-play]';
/** もう知らせた実績（同じ実績を二重に知らせない。D194: 2つの読みが「見た」の記録より先に届くと、同じ実績が2回出た）。 */
const announced = new Set<string>();

/**
 * 新しく解除した実績を知らせる（Steam の実績解除のように。D166・D175）。画面の下（大きなボタンの上）に出し、上のボタンにかぶらない。引退カードの画面では、ボタンの下に置いたままにする（D453）。
 * いくつも同時に解除したときは、1つの知らせにまとめる（D248。レビューの「知らせが上に出たままで、ボタンを隠す」）。
 */
function announceUnlocks(v: TitlesView): void {
  // 引退する日の結果・お別れ・読み当てでは知らせず、引退カードの画面でまとめて知らせる（D460）
  if (app.querySelector(QUIET)) return;
  const fresh = v.titles.filter((t) => v.fresh.includes(t.id) && !announced.has(t.id));
  if (!fresh.length) return;
  for (const t of fresh) announced.add(t.id);
  void api('/api/kamo/titles/seen', {}).catch(() => undefined);
  const slot = app.querySelector<HTMLElement>('[data-ach-slot]');
  let layer = slot ?? document.querySelector<HTMLElement>('.ach-layer');
  if (!layer) {
    layer = document.createElement('div');
    layer.className = 'ach-layer';
    layer.setAttribute('role', 'status');
    document.body.appendChild(layer);
  }
  // 明日の卵の知らせがある画面（今日のカモ）では、それを隠さないように上に出す（D393）
  if (!slot) layer.classList.toggle('at-top', document.querySelector('[data-tomorrow]') !== null);
  // まとめて1つ（いちばん誇れる実績を見出しに。D459）
  [proudest(fresh)].forEach((t, k) =>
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
      if (slot) return;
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

/** 留守のあいだに、あなたのカモがほかの人のレースで走った成績（前に見たところから先だけ）と、シェアから遊びに来た人（D152）。 */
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
      invite?: { total: number; paid: number; welcomedBy: string | null };
    };
    // シェアから来た人（D152）: 前に見たところから増えた分と、自分がリンクから来たお祝い（1回だけ）
    const inv = n.invite ?? { total: 0, paid: 0, welcomedBy: null };
    const newVisitors = Math.max(0, inv.total - readNum('kamo_invite_seen'));
    const newPt = Math.max(0, inv.paid - readNum('kamo_invite_paid_seen')) * INVITE_PT;
    const welcome = inv.welcomedBy && !readNum('kamo_welcome_seen') ? inv.welcomedBy : null;
    const box = app.querySelector('[data-news]');
    if (!box || (!n.races && !newVisitors && !welcome)) return;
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
      ${welcome ? `<div>${tr('はじめてのお祝い')} <b class="hit">+${INVITE_PT}pt</b></div>` : ''}</section>`);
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
      loadAlbum().raised.length > 0
        ? `<div class="btns one"><button class="btn dot" data-recent-cards>${tr('引退したカモ・賞金ランキング')}</button></div>`
        : '';
    if (!box || (!h.entries?.length && !recent)) return;
    box.innerHTML = enPunct(
      `${h.entries?.length ? `<section class="hall"><div class="hall-title dot">${tr('昨日の殿堂')}</div>${h.entries.map((e, i) => `<div class="hall-row"><span class="hall-rank dot r${i + 1}">${i + 1}</span>${duck(Number(e.look) || 0, 0, 2, i === 0 ? 'joy' : 'run1')}<span><b>${esc(String(e.name))}</b><span class="owner">${esc(String(e.owner))}${tr('さんのカモ')}・${esc(trx(String(e.head)))}</span></span></div>`).join('')}</section>` : ''}${recent}`,
    );
    box.querySelector('[data-recent-cards]')?.addEventListener('click', () => void retiredScreen(), { once: true });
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
    ${run ? `<section class="retire card-img"><img class="card-png" src="${cardImagePath(id)}" alt="${esc(name)}${tr('の引退カード')}" width="1200" height="630"></section>` : tr('<section class="frame small center">カードが見つかりませんでした</section>')}
    ${inviteLine()}
    <section class="frame small center">${tr('お金を賭けない、ドット絵のカモレース。毎日の卵を、その日のうちに未勝利から G1 へ。')}<br>${tr('G1 を勝つと、最後の大一番へ。')}<br>${tr('1戦1分ほど、登録なし。')}</section>
    ${run?.mine === true ? `<div class="btns one"><button class="btn dot" data-my-cards>${tr('自分の引退カードをすべて見る')}</button></div>` : ''}
    <div class="go-dock"><button class="go dot" data-play>${tr('今日の卵で遊ぶ')}</button></div>`);
  // 自分のカモのカードなら、ほかの引退カードへ（D297）
  app.querySelector('[data-my-cards]')?.addEventListener('click', () => {
    enterGame();
    void myCardsScreen();
  });
  app.querySelector('[data-play]')!.addEventListener(
    'click',
    () => {
      count('land_play');
      enterGame();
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
