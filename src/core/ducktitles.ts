/**
 * プレイヤーの称号（D165）。予想・育成・対戦・みんな の4つの分け方で、遊んだ記録から決まる。いくつかは取るまで名前を伏せる（secret）。
 * 1つを選んで、順位表・今日のカモの画面・シェアの文に出せる。
 * 条件は TitleStats（サーバーが記録から数える）だけで決める。名前と条件は、ここ1か所で直す。
 * 「馬」の字は使わない（D159）。
 */
import type { CareerStats } from './ducktitlestats.ts';

/** 称号を決めるための数（サーバーが記録から数える）。 */
export interface TitleStats extends CareerStats {
  // 予想（入口をしまっているので、もう取れない印にする。また出すときは、2連単・ワイドのほかの retired を外す。D400）
  /** 単勝（今夜のメインレース）の的中の数。 */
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
  /** 上位1%のカモ。 */
  top1: number;
  /** 読み当て 3/3。 */
  read3: number;
  /** 未勝利のまま引退したカモ。 */
  mishori: number;
  maxGen: number;
  /** 遊んだ日が続いたいちばん長い日数。 */
  dayStreak: number;
  // 対戦
  duelWins: number;
  duelDefends: number;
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
  /** もう取れない（その遊びを外した。D227）。取った人にだけ見せ、全部の数にも入れない。 */
  retired?: boolean;
  /** 取れる条件（書いた数のどれもが、この値以上なら取れる。note の数とそろえる）。 */
  need: Readonly<Partial<Record<keyof TitleStats, number>>>;
}

export const TITLES: readonly TitleDef[] = [
  // 予想
  { id: 'hit1', name: 'はじめての的中', group: 'yoso', note: '予想レースを1回当てる', retired: true, need: { hits: 1 } },
  { id: 'hit10', name: '予想好き', group: 'yoso', note: '10回当てる', retired: true, need: { hits: 10 } },
  { id: 'hit50', name: '予想の鬼', group: 'yoso', note: '50回当てる', retired: true, need: { hits: 50 } },
  { id: 'hit100', name: '名予想家', group: 'yoso', note: '100回当てる', retired: true, need: { hits: 100 } },
  { id: 'long1', name: '大穴師', group: 'yoso', note: '10倍以上を当てる', retired: true, need: { longHits: 1 } },
  { id: 'long5', name: '大穴コレクター', group: 'yoso', note: '10倍以上を5回当てる', retired: true, need: { longHits: 5 } },
  { id: 'huge1', name: '超大穴師', group: 'yoso', note: '30倍以上を当てる', secret: true, retired: true, need: { hugeHits: 1 } },
  { id: 'fav10', name: '本命党', group: 'yoso', note: '3倍未満の人気のカモで10回当てる', retired: true, need: { favHits: 10 } },
  { id: 'solo1', name: 'ひとり占め', group: 'yoso', note: '当てたのが自分だけ', secret: true, retired: true, need: { soloHits: 1 } },
  { id: 'exacta1', name: '2連単の目', group: 'yoso', note: '2連単を当てる', retired: true, need: { exactaHits: 1 } },
  { id: 'exacta5', name: '順番まで見える', group: 'yoso', note: '2連単を5回当てる', retired: true, need: { exactaHits: 5 } },
  { id: 'wide5', name: 'ワイドの達人', group: 'yoso', note: 'ワイドを5回当てる', retired: true, need: { wideHits: 5 } },
  { id: 'betstreak7', name: '毎晩の予想屋', group: 'yoso', note: '7日つづけて予想する', retired: true, need: { betStreak: 7 } },
  { id: 'hitstreak3', name: '3日連続的中', group: 'yoso', note: '3日つづけて当てる', retired: true, need: { hitStreak: 3 } },
  { id: 'recovery', name: '回収の鬼', group: 'yoso', note: '20回以上予想して、回収率150%以上', retired: true, need: { bets: 20, recovery: 150 } },
  // 育成
  { id: 'win1', name: 'はじめての勝利', group: 'ikusei', note: 'カモをレースで1着にする', need: { wins: 1 } },
  { id: 'reachL', name: '未勝利脱出', group: 'ikusei', note: 'L に上がる', need: { reachedL: 1 } },
  { id: 'graded1', name: '重賞ウィナー', group: 'ikusei', note: '重賞（G3・G2）で勝つ', need: { gradedWins: 1 } },
  { id: 'g1run', name: 'G1 の舞台へ', group: 'ikusei', note: 'G1 に出る', need: { g1Runs: 1 } },
  { id: 'g1win', name: 'G1 ホルダー', group: 'ikusei', note: 'G1 で勝つ', need: { g1Wins: 1 } },
  { id: 'cup1', name: 'KAMO CUP 王者', group: 'ikusei', note: 'KAMO CUP（SG）で優勝', need: { cupWins: 1 } },
  { id: 'g1win3', name: '名門カモ小屋', group: 'ikusei', note: 'G1 で3回勝つ', need: { g1Wins: 3 } },
  { id: 'g1win10', name: 'G1 コレクター', group: 'ikusei', note: 'G1 で10回勝つ', need: { g1Wins: 10 } },
  { id: 'derby1', name: 'ダービーオーナー', group: 'ikusei', note: 'KAMO DERBY で優勝', need: { derbyWins: 1 } },
  { id: 'derby3', name: 'ダービー請負人', group: 'ikusei', note: 'KAMO DERBY で3回優勝', need: { derbyWins: 3 } },
  { id: 'cup3', name: 'カップの名門', group: 'ikusei', note: 'KAMO CUP で3回優勝', need: { cupWins: 3 } },
  { id: 'bothcups', name: 'ふたつの頂点', group: 'ikusei', note: 'KAMO DERBY と KAMO CUP の両方で優勝', secret: true, need: { derbyWins: 1, cupWins: 1 } },
  { id: 'graded10', name: '重賞コレクター', group: 'ikusei', note: '重賞（G3・G2）で10回勝つ', need: { gradedWins: 10 } },
  { id: 'up1', name: '背のび上手', group: 'ikusei', note: '「格上に挑む」で勝つ', need: { upWins: 1 } },
  { id: 'up10', name: '下克上の達人', group: 'ikusei', note: '「格上に挑む」で10回勝つ', need: { upWins: 10 } },
  { id: 'upg1', name: 'いきなり G1', group: 'ikusei', note: 'はじめての G1 で勝つ', need: { upG1Wins: 1 } },
  { id: 'g1run2', name: 'G1 連覇', group: 'ikusei', note: '1羽で G1 を2回続けて勝つ', need: { g1Streak: 2 } },
  { id: 'g1run3', name: 'G1 3連勝', group: 'ikusei', note: '1羽で G1 を3回続けて勝つ', need: { g1Streak: 3 } },
  { id: 'honmei1', name: '強敵くずし', group: 'ikusei', note: 'G1 で「今日の強敵」に先着する', need: { honmeiBeats: 1 } },
  { id: 'honmei10', name: '強敵ハンター', group: 'ikusei', note: '「今日の強敵」に10回先着する', need: { honmeiBeats: 10 } },
  { id: 'top1', name: '伝説の育て手', group: 'ikusei', note: '上位1%のカモを育てる', need: { top1: 1 } },
  { id: 'read3', name: '読み当て名人', group: 'ikusei', note: '読み当てを 3/3 で当てる', need: { read3: 1 } },
  { id: 'read10', name: '心が読める', group: 'ikusei', note: '読み当て 3/3 を10回', need: { read3: 10 } },
  { id: 'raised10', name: 'カモ好き', group: 'ikusei', note: 'カモを10羽育てる', need: { raised: 10 } },
  { id: 'raised50', name: 'カモ牧場', group: 'ikusei', note: '50羽育てる', need: { raised: 50 } },
  { id: 'raised100', name: 'カモの親代わり', group: 'ikusei', note: '100羽育てる', need: { raised: 100 } },
  // 血統をやめたので（D396）、3代目・5代目はもう取れない
  { id: 'gen3', name: '三代目', group: 'ikusei', note: '3代目のカモを育てる', retired: true, need: { maxGen: 3 } },
  { id: 'gen5', name: '血統書つき', group: 'ikusei', note: '5代目のカモを育てる', retired: true, need: { maxGen: 5 } },
  { id: 'rain3', name: '雨カモ使い', group: 'ikusei', note: '雨のレースで3回勝つ', need: { rainWins: 3 } },
  { id: 'heavy1', name: 'どろんこ名人', group: 'ikusei', note: '重のコースで勝つ', secret: true, need: { heavyWins: 1 } },
  { id: 'rain15', name: '雨の日が待ちどおしい', group: 'ikusei', note: '雨のレースで15回勝つ', need: { rainWins: 15 } },
  { id: 'wind3', name: '風を読む人', group: 'ikusei', note: '風のレースで3回勝つ', need: { windWins: 3 } },
  { id: 'sun10', name: 'お日さまの味方', group: 'ikusei', note: '晴れのレースで10回勝つ', need: { sunWins: 10 } },
  { id: 'solo3', name: 'ひとすじの道', group: 'ikusei', note: '陸だけ・水だけ・空だけのコースで3回勝つ', need: { soloWins: 3 } },
  { id: 'front5', name: '逃げの美学', group: 'ikusei', note: '「大逃げ」「逃げ」で5回勝つ', need: { frontWins: 5 } },
  { id: 'closer5', name: '追い込みの美学', group: 'ikusei', note: '「差し」「追い込み」で5回勝つ', need: { closerWins: 5 } },
  { id: 'photo1', name: 'くちばし差', group: 'ikusei', note: 'くちばしの差で勝つ', secret: true, need: { photoWins: 1 } },
  { id: 'big1', name: 'ひとり旅', group: 'ikusei', note: '大差で勝つ', secret: true, need: { bigWins: 1 } },
  { id: 'streak4', name: '4連勝', group: 'ikusei', note: '1羽で4回続けて勝つ', need: { winStreak: 4 } },
  { id: 'wins50', name: '50勝', group: 'ikusei', note: '育てたカモが合わせて50勝', need: { wins: 50 } },
  { id: 'wins200', name: '200勝', group: 'ikusei', note: '育てたカモが合わせて200勝', need: { wins: 200 } },
  { id: 'second10', name: '2着の名人', group: 'ikusei', note: '2着に10回入る', secret: true, need: { seconds: 10 } },
  { id: 'boost5', name: '会心の手ごたえ', group: 'ikusei', note: '会心の調教・大化け・覚醒が、合わせて5回', need: { boosts: 5 } },
  { id: 'awase3', name: '併せ鴨の先生', group: 'ikusei', note: '併せ鴨の調教が3回', need: { awase: 3 } },
  { id: 'waza10', name: 'わざ集め', group: 'ikusei', note: 'わざを10種類覚えさせる', need: { wazaKinds: 10 } },
  { id: 'waza30', name: 'わざ博士', group: 'ikusei', note: 'わざを30種類覚えさせる', need: { wazaKinds: 30 } },
  { id: 'nest1', name: '巣をつぐ者', group: 'ikusei', note: '巣の卵からカモを育てる', need: { nestEggs: 1 } },
  { id: 'nest10', name: '巣の守り手', group: 'ikusei', note: '巣の卵から10羽育てる', need: { nestEggs: 10 } },
  { id: 'gold1', name: '金の卵', group: 'ikusei', note: '星3つの巣の卵からカモを育てる', need: { goldEggs: 1 } },
  { id: 'early1', name: '早咲きを咲かせる', group: 'ikusei', note: '早熟のカモで G1 を勝つ', need: { earlyG1: 1 } },
  { id: 'late1', name: '遅咲きを待つ', group: 'ikusei', note: '晩成のカモで G1 を勝つ', need: { lateG1: 1 } },
  { id: 'long15', name: '長く走らせる', group: 'ikusei', note: '1羽で15戦走る', need: { longest: 15 } },
  { id: 'dayducks3', name: '3羽の日', group: 'ikusei', note: '1日に3羽を引退まで育てる', need: { dayDucks: 3 } },
  { id: 'patterns5', name: 'もよう集め', group: 'ikusei', note: '羽のもようのちがうカモを5種類育てる', need: { patterns: 5 } },
  { id: 'patterns10', name: 'もよう名人', group: 'ikusei', note: '羽のもようのちがうカモを10種類育てる', need: { patterns: 10 } },
  { id: 'cider10', name: 'しゅわしゅわ党', group: 'ikusei', note: 'サイダーを10回あげる', need: { cider: 10 } },
  { id: 'cake3', name: 'お祝い上手', group: 'ikusei', note: 'お祝いケーキを3回あげる', need: { cake: 3 } },
  { id: 'mishori10', name: '負けても負けても', group: 'ikusei', note: '未勝利のまま引退を10回', secret: true, need: { mishori: 10 } },
  { id: 'day7', name: '7日つづけて', group: 'ikusei', note: '7日つづけて遊ぶ', need: { dayStreak: 7 } },
  { id: 'day30', name: '30日つづけて', group: 'ikusei', note: '30日つづけて遊ぶ', need: { dayStreak: 30 } },
  { id: 'day100', name: '100日つづけて', group: 'ikusei', note: '100日つづけて遊ぶ', need: { dayStreak: 100 } },
  // 対戦
  { id: 'duel1', name: '挑戦者', group: 'taisen', note: '挑戦状に勝つ', need: { duelWins: 1 } },
  { id: 'duel10', name: '道場やぶり', group: 'taisen', note: '挑戦状に10回勝つ', need: { duelWins: 10 } },
  { id: 'defend5', name: '門番', group: 'taisen', note: '自分の挑戦状で5回返りうち', need: { duelDefends: 5 } },
  { id: 'versus20', name: '勝負師', group: 'taisen', note: '人のカモに20回勝つ', need: { versusWins: 20 } },
  // みんな
  { id: 'beta', name: 'はじまりのカモ使い', group: 'minna', note: 'ベータの席で遊ぶ（公開のはじめの先着の人だけ）', need: { beta: 1 } },
  { id: 'invite1', name: '呼び込み上手', group: 'minna', note: 'シェアから1人が遊びに来る', need: { invites: 1 } },
  { id: 'invite10', name: '客寄せ名人', group: 'minna', note: 'シェアから10人が遊びに来る', need: { invites: 10 } },
  { id: 'seen100', name: '図鑑の虫', group: 'minna', note: 'カモ図鑑に100羽', need: { seen: 100 } },
  { id: 'seen300', name: 'カモ博士', group: 'minna', note: 'カモ図鑑に300羽', need: { seen: 300 } },
  { id: 'seen1000', name: 'カモ大博士', group: 'minna', note: 'カモ図鑑に1000羽', need: { seen: 1000 } },
];

/** その称号の条件を満たしているか（need のどの数も、その値以上）。 */
export function meetsTitle(t: TitleDef, s: TitleStats): boolean {
  return (Object.keys(t.need) as (keyof TitleStats)[]).every((k) => s[k] >= (t.need[k] ?? 0));
}

/** 取った称号の id（並びは TITLES の順）。 */
export function earnedTitles(s: TitleStats): string[] {
  return TITLES.filter((t) => meetsTitle(t, s)).map((t) => t.id);
}

/** 誇れる順の実績（大きな勝ちから）。解除した人の割合が同じとき、知らせの見出しはこの順で選ぶ（D459）。 */
const PRIDE: readonly string[] = ['bothcups', 'cup1', 'derby1', 'g1run3', 'g1run2', 'upg1', 'g1win', 'honmei1', 'graded1', 'streak4', 'up1'];

/** 誇れる順の番号（小さいほど誇れる。大きな勝ちでなければ、表であとのものから）。 */
const prideOf = (id: string): number => (PRIDE.includes(id) ? PRIDE.indexOf(id) : PRIDE.length + TITLES.length - TITLES.findIndex((t) => t.id === id));

/** いくつも解除したときの見出しにする、いちばん誇れる実績: 解除した人の割合が少ないもの。同じなら大きな勝ち、それもなければ、表であとのもの。 */
export function proudest<T extends { id: string; rate: number }>(fresh: readonly T[]): T {
  // 割合 0 は、まだだれの数も入っていない（珍しいのではない）
  const rate = (title: T): number => title.rate || Infinity;
  return fresh.toSorted((a, b) => (rate(a) === rate(b) ? prideOf(a.id) - prideOf(b.id) : rate(a) - rate(b)))[0]!;
}

/** id から称号（なければ undefined）。 */
export const titleById = (id: string): TitleDef | undefined => TITLES.find((t) => t.id === id);

/** 1日のミリ秒。 */
const DAY_MS = 86_400_000;

/** 日付（YYYY-MM-DD）の並びの、続いたいちばん長い日数。 */
export function longestStreak(dates: readonly string[]): number {
  const days = [...new Set(dates)].map((d) => Date.parse(`${d}T00:00:00Z`) / DAY_MS).sort((a, b) => a - b);
  let best = 0;
  let run = 0;
  for (let i = 0; i < days.length; i++) {
    const prev = days[i - 1];
    run = prev !== undefined && days[i]! - prev === 1 ? run + 1 : 1;
    best = Math.max(best, run);
  }
  return best;
}
