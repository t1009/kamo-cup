/**
 * カモの画面で使う時間の数（ミリ秒）と、日本時間の計算に使う数。
 * 待ち時間・通信の時間切れ・演出の間（ま）を、ここ1か所で見渡して直せるようにまとめた。値を変えると手ざわりが変わる。
 */

// ---------------------------------------------------------------- 時間の単位と日本時間

/** 1秒（ミリ秒）。秒とミリ秒の換算に使う。 */
export const SECOND_MS = 1000;
/** 1時間（ミリ秒）。 */
export const HOUR_MS = 3_600_000;
/** 日本時間が UTC より進んでいる時間（時間）。 */
const JST_OFFSET_HOURS = 9;
/** 日本時間が UTC より進んでいる分（ミリ秒）。UTC の時刻に足すと、getUTC〜 や toISOString で日本時間が読める。 */
export const JST_OFFSET_MS = JST_OFFSET_HOURS * HOUR_MS;
/** ISO の日時の先頭「YYYY-MM-DD」の文字数（日付だけを切り出す）。 */
export const ISO_DATE_LEN = 10;

// ---------------------------------------------------------------- 通信

/** 通信が長引いたときに「通信中」を出すまでの時間（ミリ秒）。すぐ終わる通信では出さない。 */
export const BUSY_DELAY_MS = 600;
/** 1回の通信の時間切れ（ミリ秒）。 */
export const FETCH_TIMEOUT_MS = 30_000;
/** 読むだけの通信が切れたとき、やり直すまでに待つ時間（ミリ秒）。 */
export const FETCH_RETRY_WAIT_MS = 800;
/** 自動マッチングの返事を待つ時間（ミリ秒）。過ぎたら相手なし（CPU だけ）。 */
export const MATCH_TIMEOUT_MS = 3000;
/** 開いたときに、サーバーの「あなた」の情報を待つ時間（ミリ秒）。過ぎたら「つながっていません」の画面（D207）。 */
export const ME_TIMEOUT_MS = 2000;
/** 「つながっていません」の画面で、サーバーに聞きなおす最初の間（ミリ秒。D380。聞くたびに倍にする）。 */
export const OFFLINE_RETRY_MS = 3000;
/** 聞きなおす間の上限（ミリ秒。D380。サーバーが重いときに、開いたままの人が重ねて聞かないように）。 */
export const OFFLINE_RETRY_MAX_MS = 60_000;
/** 引退の記録を送るときの時間切れ（ミリ秒）。サーバーがゴーストと比べる数秒を待つ。 */
export const RUN_POST_TIMEOUT_MS = 10_000;
/** 予定表のファイルを保存させたあと、一時的な URL を片づけるまでの時間（ミリ秒）。 */
export const ICS_REVOKE_DELAY_MS = 1000;

// ---------------------------------------------------------------- 読み直しの間隔

/** 一緒に見る部屋: スタートしたあと、サーバーを読み直す間隔（ミリ秒）。 */
export const WATCH_POLL_STARTED_MS = 500;
/** 一緒に見る部屋: スタートを待つあいだ、サーバーを読み直す間隔（ミリ秒）。 */
export const WATCH_POLL_WAIT_MS = 3000;

// ---------------------------------------------------------------- 演出の間

/** マッチング中の「...」を1つ増やす間隔（ミリ秒）。 */
export const MATCH_DOTS_STEP_MS = 300;
/** マッチング中を見せる最短の時間（ミリ秒）。返事が早くても、探している感じを出す。 */
export const MATCH_MIN_MS = 1200;
/** 見つかった相手を1羽ずつ見せる間隔（ミリ秒）。 */
export const MATCH_ROW_STEP_MS = 260;
/** 相手がそろってから、次の欄へ進むまでの間（ミリ秒）。 */
export const MATCH_DONE_PAUSE_MS = 700;
/** レースが終わってから、結果の画面へ進むまでの間（ミリ秒）: 勝ったときと、負けたとき（負けたあとの待ち時間は、長く感じる。D459）。 */
export const RACE_END_PAUSE_MS = { won: 1200, lost: 700 } as const;
/** 止まった引退カードを見せてから、動くカードを作り始めるまでの間（ミリ秒）。 */
export const CARD_GIF_DELAY_MS = 50;
/** ボタンの文字を「作っています…」に描きかえてから、重い処理を始めるまでの間（ミリ秒）。 */
export const PAINT_WAIT_MS = 30;
/** 実績解除の知らせが消え始めるまでの時間（ミリ秒）。 */
export const ACH_TOAST_OUT_MS = 2600;
/** 実績解除の知らせを片づけるまでの時間（ミリ秒。消えるアニメのあと）。 */
export const ACH_TOAST_REMOVE_MS = 2700;
/** 実績解除の知らせを続けて出すときの間隔（ミリ秒）。 */
export const ACH_TOAST_GAP_MS = 2900;
/** 「おすすめで決める」で、調教のようすを見せ終わってから、エサを選ぶまでの間（ミリ秒。D194）。 */
const AUTO_FOOD_DELAY_MS = 500;
/** きたえる・食べるようすを見せる長さ（ミリ秒）。 */
export const PREP_PLAY_MS = 1500;
/** 札を選んでから作戦の画面までに見せるものの長さ（ミリ秒）: 練習・ごはん・練習のあとの知らせ。 */
interface PrepWait {
  train: number;
  meal: number;
  news: number;
}
/** 3枚の札の日の長さ（D449。前は、相手を探す演出と合わせて毎回7秒ほど待たせていた）と、うれしい知らせのある日にのばす分。 */
const PLAN_PREP: PrepWait = { train: 1000, meal: 800, news: 0 };
const PLAN_NEWS_MS = 1500;
/** 札を選んだあとの、見せる長さ。planned は3枚の札の日か、happy はうれしい知らせ（チャンス・大化け・わざ）があるか。 */
export function prepWait(planned: boolean, happy = false): PrepWait {
  if (!planned) return { train: PREP_PLAY_MS, meal: PREP_PLAY_MS, news: AUTO_FOOD_DELAY_MS };
  return { ...PLAN_PREP, news: happy ? PLAN_NEWS_MS : 0 };
}
/** 「おまかせで出走」で、選び終わってから出走するまでの間（ミリ秒。選んだ札と、調教・エサのようすを一目見せる。D208）。 */
export const AUTO_GO_DELAY_MS = 900;
/** pt が増えたときの「+〇」を見せる長さ（ミリ秒。D210）。 */
export const PT_POP_MS = 1600;
/**
 * 引退のエンディングの間（ミリ秒。D212・D460）: 最後の場面のあと、次へのボタンが出るまで・はじめの思い出が出るまで・思い出の字を読むもと（1字ごとの時間を足す）・いちばん短い場面・いちばん長い場面・いちばんの勝ちの場面に足す時間・おつかれさま・肩書きのハンコ・歩いて去るのを見送る。
 */
export const ENDING_MS = {
  button: 650,
  first: 300,
  read: 700,
  letter: 75,
  shortest: 2000,
  longest: 4000,
  peak: 600,
  thanks: 2000,
  stamp: 1200,
  leave: 1600,
} as const;
/** 読み当ての答えを見せてから、ひとりでに次の問いへ進むまで（ミリ秒。D461。はずれは、本当の答えを読む分だけ長く）。guard は、ひとりでに進んだすぐあと、選ぶものを押せなくしておく間（答えの言葉を押そうとした指が、次の答えを選ばないように）。 */
export const QUIZ_MS = { hit: 2000, miss: 3200, guard: 400 } as const;
/** 次の画面を待つとき、押したボタンを「準備中…」にするまで（ミリ秒。D463）。返事がすぐ来るとき（日本では0.2秒以内がほとんど）は、字がちらつかないよう変えない。 */
export const HOLD_LABEL_MS = 200;
/** 開いたまま日付が変わったかを見る間隔（ミリ秒。D464）。 */
export const NEW_DAY_CHECK_MS = 60_000;
/** 0時からこれだけたったら、画面を今日の卵に替える（ミリ秒。D464）。卵の画面は1分（端末の時計が少し進んでいてもよいように）。カモがいるときは、サーバーが前の日の1戦を受け付ける10分（kamoseason.ts の WEEK_GRACE_MINUTES。D117）。 */
export const STALE_AFTER_MS = { egg: 60_000, duck: 600_000 } as const;
/** ひとやすみ（区切りの広告の場所。D223・D254）を見せる長さ（ミリ秒）。コツを読めるように6秒。「次のレースへ」ですぐ進める。 */
export const AD_PLACEHOLDER_MS = 6000;
/** 区切りの広告の残り秒を数えなおす間隔（ミリ秒）。 */
export const AD_TICK_MS = 1000;
/** 見せ場のカットイン（大逆転・KAMO CUP 優勝）を見せる長さ（ミリ秒。D229）。 */
export const CUT_IN_MS = 2200;
/** 覚醒（D418）で時間が止まってから、カットインを出すまで（ミリ秒。目が光るのを先に見せる）。 */
export const AWAKE_CUT_DELAY_MS = 620;
/** 覚醒のカットインを見せる長さ（ミリ秒。レースの続きにかぶらないよう短く）。 */
export const AWAKE_CUT_MS = 1700;
/** 発走の知らせ（D261）を、発走の時刻からこれだけ遅らせて出す（ミリ秒。サーバーが発走を決めるのを待つ）。 */
export const RACE_START_DELAY_MS = 3000;
/** 発走の知らせを出しておく時間（ミリ秒）。 */
export const RACE_START_TOAST_MS = 30_000;
