/**
 * プレイヤーの称号（D165）。予想・育成・対戦・みんな の4つの分け方で、遊んだ記録から決まる。いくつかは取るまで名前を伏せる（secret）。
 * 1つを選んで、順位表・仲間内リーグ・今日のカモの画面・シェアの文に出せる。
 * 条件は TitleStats（サーバーが記録から数える）だけで決める。名前と条件は、ここ1か所で直す。
 * 「馬」の字は使わない（D159）。
 */

/** 称号を決めるための数（サーバーが記録から数える）。 */
export interface TitleStats {
  // 予想
  /** 単勝（今夜のメインレース・ファイナルレース）の的中の数。 */
  hits: number;
  /** 10倍以上・30倍以上で当てた数、3倍未満（人気）で当てた数。 */
  longHits: number;
  hugeHits: number;
  favHits: number;
  /** 当てたのが自分だけだった数。 */
  soloHits: number;
  /** 2連単・ワイドの的中の数。 */
  exactaHits: number;
  wideHits: number;
  /** 予想した夜が続いたいちばん長い日数と、当てた夜が続いたいちばん長い日数。 */
  betStreak: number;
  hitStreak: number;
  /** 予想の数（単勝・2連単・ワイド）と回収率（%。払い戻し ÷ 100pt × 予想の数）。 */
  bets: number;
  recovery: number;
  // 育成
  raised: number;
  wins: number;
  /** L・重賞・G1 まで上がったカモの数。 */
  reachedL: number;
  gradedWins: number;
  g1Runs: number;
  g1Wins: number;
  /** 毎晩21時の KAMO CUP の本戦の優勝。 */
  cupWins: number;
  /** ファイナルレースの1着。 */
  finalWins: number;
  /** 上位1%のカモ。 */
  top1: number;
  /** 読み当て 3/3。 */
  read3: number;
  /** ヒントなしで育てきったカモ。 */
  nohint: number;
  /** 未勝利のまま引退したカモ。 */
  mishori: number;
  maxGen: number;
  rainWins: number;
  heavyWins: number;
  partnerRuns: number;
  cider: number;
  premium: number;
  cake: number;
  /** 遊んだ日が続いたいちばん長い日数。 */
  dayStreak: number;
  // 対戦
  duelWins: number;
  duelDefends: number;
  liveWins: number;
  versusWins: number;
  // みんな
  invites: number;
  seen: number;
  /** ベータの席を持っている（1 か 0。D184）。 */
  beta: number;
}

export type TitleGroup = 'yoso' | 'ikusei' | 'taisen' | 'minna';
export const TITLE_GROUP_LABEL: Record<TitleGroup, string> = { yoso: '予想', ikusei: '育成', taisen: '対戦', minna: 'みんな' };

export interface TitleDef {
  id: string;
  name: string;
  group: TitleGroup;
  /** 取り方（取るまでの手がかり）。 */
  note: string;
  /** 取るまで名前と取り方を伏せる。 */
  secret?: boolean;
  check: (s: TitleStats) => boolean;
}

export const TITLES: readonly TitleDef[] = [
  // 予想
  { id: 'hit1', name: 'はじめての的中', group: 'yoso', note: '今夜の予想レースを1回当てる', check: (s) => s.hits >= 1 },
  { id: 'hit10', name: '予想好き', group: 'yoso', note: '10回当てる', check: (s) => s.hits >= 10 },
  { id: 'hit50', name: '予想の鬼', group: 'yoso', note: '50回当てる', check: (s) => s.hits >= 50 },
  { id: 'hit100', name: '名予想家', group: 'yoso', note: '100回当てる', check: (s) => s.hits >= 100 },
  { id: 'long1', name: '大穴師', group: 'yoso', note: '10倍以上を当てる', check: (s) => s.longHits >= 1 },
  { id: 'long5', name: '大穴コレクター', group: 'yoso', note: '10倍以上を5回当てる', check: (s) => s.longHits >= 5 },
  { id: 'huge1', name: '超大穴師', group: 'yoso', note: '30倍以上を当てる', secret: true, check: (s) => s.hugeHits >= 1 },
  { id: 'fav10', name: '本命党', group: 'yoso', note: '3倍未満の人気のカモで10回当てる', check: (s) => s.favHits >= 10 },
  { id: 'solo1', name: 'ひとり占め', group: 'yoso', note: '当てたのが自分だけ', secret: true, check: (s) => s.soloHits >= 1 },
  { id: 'exacta1', name: '2連単の目', group: 'yoso', note: '2連単を当てる', check: (s) => s.exactaHits >= 1 },
  { id: 'exacta5', name: '順番まで見える', group: 'yoso', note: '2連単を5回当てる', check: (s) => s.exactaHits >= 5 },
  { id: 'wide5', name: 'ワイドの達人', group: 'yoso', note: 'ワイドを5回当てる', check: (s) => s.wideHits >= 5 },
  { id: 'betstreak7', name: '毎晩の予想屋', group: 'yoso', note: '7夜つづけて予想する', check: (s) => s.betStreak >= 7 },
  { id: 'hitstreak3', name: '3夜連続的中', group: 'yoso', note: '3夜つづけて当てる', check: (s) => s.hitStreak >= 3 },
  { id: 'recovery', name: '回収の鬼', group: 'yoso', note: '20回以上予想して、回収率150%以上', check: (s) => s.bets >= 20 && s.recovery >= 150 },
  // 育成
  { id: 'win1', name: 'はじめての勝利', group: 'ikusei', note: 'カモをレースで1着にする', check: (s) => s.wins >= 1 },
  { id: 'reachL', name: '未勝利脱出', group: 'ikusei', note: 'L に上がる', check: (s) => s.reachedL >= 1 },
  { id: 'graded1', name: '重賞ウィナー', group: 'ikusei', note: '重賞（G3・G2）で勝つ', check: (s) => s.gradedWins >= 1 },
  { id: 'g1run', name: 'G1 の舞台へ', group: 'ikusei', note: 'G1 に出る', check: (s) => s.g1Runs >= 1 },
  { id: 'g1win', name: 'G1 ホルダー', group: 'ikusei', note: 'G1 で勝つ', check: (s) => s.g1Wins >= 1 },
  { id: 'cup1', name: 'KAMO CUP 王者', group: 'ikusei', note: '毎晩21時の KAMO CUP の本戦で優勝', check: (s) => s.cupWins >= 1 },
  { id: 'g1win3', name: '名門厩舎', group: 'ikusei', note: 'G1 で3回勝つ', check: (s) => s.g1Wins >= 3 },
  { id: 'final1', name: '一発逆転', group: 'ikusei', note: 'ファイナルレースで1着', check: (s) => s.finalWins >= 1 },
  { id: 'top1', name: '伝説の育て手', group: 'ikusei', note: '上位1%のカモを育てる', check: (s) => s.top1 >= 1 },
  { id: 'read3', name: '読み当て名人', group: 'ikusei', note: '読み当てを 3/3 で当てる', check: (s) => s.read3 >= 1 },
  { id: 'read10', name: '心が読める', group: 'ikusei', note: '読み当て 3/3 を10回', check: (s) => s.read3 >= 10 },
  { id: 'nohint', name: 'ヒントいらず', group: 'ikusei', note: 'ヒントなしで引退まで育てる', check: (s) => s.nohint >= 1 },
  { id: 'raised10', name: 'カモ好き', group: 'ikusei', note: 'カモを10羽育てる', check: (s) => s.raised >= 10 },
  { id: 'raised50', name: 'カモ牧場', group: 'ikusei', note: '50羽育てる', check: (s) => s.raised >= 50 },
  { id: 'raised100', name: 'カモの親代わり', group: 'ikusei', note: '100羽育てる', check: (s) => s.raised >= 100 },
  { id: 'gen3', name: '三代目', group: 'ikusei', note: '3代目のカモを育てる', check: (s) => s.maxGen >= 3 },
  { id: 'gen5', name: '血統書つき', group: 'ikusei', note: '5代目のカモを育てる', check: (s) => s.maxGen >= 5 },
  { id: 'rain3', name: '雨カモ使い', group: 'ikusei', note: '雨のレースで3回勝つ', check: (s) => s.rainWins >= 3 },
  { id: 'heavy1', name: 'どろんこ名人', group: 'ikusei', note: '重のコースで勝つ', secret: true, check: (s) => s.heavyWins >= 1 },
  { id: 'partner10', name: '面倒見がいい', group: 'ikusei', note: 'いっしょに走る調教を10回', check: (s) => s.partnerRuns >= 10 },
  { id: 'cider10', name: 'しゅわしゅわ党', group: 'ikusei', note: 'サイダーを10回あげる', check: (s) => s.cider >= 10 },
  { id: 'premium5', name: 'グルメ', group: 'ikusei', note: 'pt のエサを5回あげる', check: (s) => s.premium >= 5 },
  { id: 'cake3', name: 'お祝い上手', group: 'ikusei', note: 'お祝いケーキを3回あげる', check: (s) => s.cake >= 3 },
  { id: 'mishori10', name: '負けても負けても', group: 'ikusei', note: '未勝利のまま引退を10回', secret: true, check: (s) => s.mishori >= 10 },
  { id: 'day7', name: '7日つづけて', group: 'ikusei', note: '7日つづけて遊ぶ', check: (s) => s.dayStreak >= 7 },
  { id: 'day30', name: '30日つづけて', group: 'ikusei', note: '30日つづけて遊ぶ', check: (s) => s.dayStreak >= 30 },
  { id: 'day100', name: '100日つづけて', group: 'ikusei', note: '100日つづけて遊ぶ', check: (s) => s.dayStreak >= 100 },
  // 対戦
  { id: 'duel1', name: '挑戦者', group: 'taisen', note: '挑戦状に勝つ', check: (s) => s.duelWins >= 1 },
  { id: 'duel10', name: '道場やぶり', group: 'taisen', note: '挑戦状に10回勝つ', check: (s) => s.duelWins >= 10 },
  { id: 'defend5', name: '門番', group: 'taisen', note: '自分の挑戦状で5回返りうち', check: (s) => s.duelDefends >= 5 },
  { id: 'live1', name: 'いっせいの星', group: 'taisen', note: 'いっせいレースで1着', check: (s) => s.liveWins >= 1 },
  { id: 'live10', name: 'いっせい王', group: 'taisen', note: 'いっせいレースで10回1着', check: (s) => s.liveWins >= 10 },
  { id: 'versus20', name: '勝負師', group: 'taisen', note: '人のカモに20回勝つ', check: (s) => s.versusWins >= 20 },
  // みんな
  { id: 'beta', name: 'はじまりのカモ使い', group: 'minna', note: 'ベータの席で遊ぶ（公開のはじめの先着の人だけ）', check: (s) => s.beta >= 1 },
  { id: 'invite1', name: '呼び込み上手', group: 'minna', note: 'シェアから1人が遊びに来る', check: (s) => s.invites >= 1 },
  { id: 'invite10', name: '客寄せ名人', group: 'minna', note: 'シェアから10人が遊びに来る', check: (s) => s.invites >= 10 },
  { id: 'seen100', name: '図鑑の虫', group: 'minna', note: 'カモ図鑑に100羽', check: (s) => s.seen >= 100 },
  { id: 'seen300', name: 'カモ博士', group: 'minna', note: 'カモ図鑑に300羽', check: (s) => s.seen >= 300 },
];

/** 取った称号の id（並びは TITLES の順）。 */
export function earnedTitles(s: TitleStats): string[] {
  return TITLES.filter((t) => t.check(s)).map((t) => t.id);
}

/** id から称号（なければ undefined）。 */
export const titleById = (id: string): TitleDef | undefined => TITLES.find((t) => t.id === id);

/** 日付（YYYY-MM-DD）の並びの、続いたいちばん長い日数。 */
export function longestStreak(dates: readonly string[]): number {
  const days = [...new Set(dates)].map((d) => Date.parse(`${d}T00:00:00Z`) / 86400e3).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    const prev = days[i - 1];
    run = prev !== undefined && days[i]! - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}
