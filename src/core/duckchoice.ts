/**
 * 負けたレースの、選び方の採点（D450。3枚の札の日。辛口レビューの7組全員の「負けたとき、次に何を変えればいいか分からない」）。
 * 大きな疲れ → 走るところ → 前がふさがったこと → 札 の順に見て、はじめに見つけた1つを名ざしする。選び方がよかったなら、そう言う。
 * 決まりは変えず、結果の画面の言葉だけを決める。
 */
import { GAP, sideChoice, type SideChoice, type SidePick } from './ducklean.ts';
import type { Plan } from './duckplanrules.ts';
import { CHOICE, TIP } from './duckreasonwords.ts';
import { paceOfFronts } from './duckside.ts';

/** 採点に使うもの。 */
export interface ChoiceRun extends SidePick {
  plan: Plan;
  /** 選んだ作戦を忘れて、ちがうところを走ったか。 */
  forgot: boolean;
  /** 性格の向きが、手がかりから分かっているか（まだなら、答えを言わない）。 */
  leanKnown: boolean;
  /** 直線で前が壁になったか。 */
  walled: boolean;
  /** わけの1行で、もう壁のことを言ったか。 */
  wallTold: boolean;
  /** 調子のうち、練習の疲れの分（速さの割合。0 か、マイナス）。 */
  tired: number;
  /** カモの力が、出走したカモの中で上・まんなか・下のどれか。 */
  power: 'good' | 'mid' | 'bad';
  /** 今日の運が悪かったか。 */
  unlucky: boolean;
  /** 自分のクラスより上のレースか。 */
  higher: boolean;
  /** G1 の仕上げが効いていたか。 */
  polished: boolean;
  /** 次のレースで引退になりうるか。 */
  risky: boolean;
}

/** 選び方の話ではない次の一手と、作戦だけの話（採点ができれば、置きかえる）。 */
const VAGUE: ReadonlySet<string> = new Set([
  TIP.keep,
  TIP.luck,
  TIP.train,
  TIP.avoid,
  TIP.crowd,
  TIP.pace,
  TIP.front,
  TIP.back,
  // G1 のクラスの一手（D453）
  TIP.drill,
  TIP.drillOnly,
  TIP.ready,
  TIP.risky,
  TIP.polish,
]);
/** 変えることを何も言っていない次の一手（採点で名ざしするものがなければ、「これでいい」と言う）。 */
const NOTHING_TO_CHANGE: ReadonlySet<string> = new Set([TIP.keep, TIP.luck]);
/** 次のレースがかならず最後のときは言わない一手（続けて走ること・育てることの話）。 */
export const NO_ADVICE: ReadonlySet<string> = new Set([TIP.keep, TIP.luck, TIP.risky, CHOICE.right, CHOICE.rightLuck, CHOICE.rightWeak]);
/** 「あちらを走れば、もっと前だった」と言う、ゴールでの差の下限（m）。 */
const BETTER_M = 2;
/** 走るところより先に言う、練習の疲れの大きさ（速さの割合。160m で、およそ 2.5m おくれる）。 */
const HEAVY_TIRED = 0.05;

/** 走るところの一手: もっと前でゴールできたところ（性格に合うところか、前へ行くカモの数で得をするところ）。なければ undefined。 */
function sideTip(run: ChoiceRun, { side, suits, gain, slipLoss }: SideChoice): string | undefined {
  // 走る前に分かったことでは悪くなかったのに、ペースが運でずれて損をした
  if (gain < BETTER_M) return slipLoss >= BETTER_M ? CHOICE.slip : undefined;
  if (suits && !run.leanKnown) return CHOICE.probe;
  const usual = paceOfFronts(run.fronts, run.line);
  if (side === 'front') {
    if (suits) return CHOICE.suitFront;
    return usual === 'slow' ? CHOICE.slowFront : undefined;
  }
  if (suits) return CHOICE.suitBack;
  return usual === 'high' ? CHOICE.highBack : undefined;
}

/** 前が壁になったときの一手: 前へ行くと損な日は、前をすすめない。そのとき「運」と言うのは、わけで壁のことを言った日だけ（D457）。 */
function wallTip({ walled, wallTold }: ChoiceRun, { frontGain }: SideChoice): string | undefined {
  if (!walled) return undefined;
  if (frontGain < 0) return wallTold ? CHOICE.wallLuck : undefined;
  return wallTold ? CHOICE.wall : CHOICE.wallSeen;
}

/** きたえた疲れの一手: 疲れが least より大きいとき。力が足りないカモには、きたえるのを止めない。 */
const drillTip = ({ plan, tired, power }: ChoiceRun, least: number): string | undefined =>
  plan === 'drill' && tired < -least && power !== 'bad' ? CHOICE.drill : undefined;

/** 強い相手に挑んだときの一手: 格上なら「勝ちにいく」、G1 のクラスのカモの G1 なら仕上げ（引退が近ければ、遅くなるのですすめない）。 */
function upTip({ plan, power, higher, polished, risky }: ChoiceRun): string | undefined {
  if (plan !== 'up' || power === 'good') return undefined;
  if (higher) return CHOICE.up;
  return polished || risky ? undefined : CHOICE.g1;
}

/** 選び方がよかったときの一手: 走るところが、あとから見てもよかったときだけ。運のせいにするのは、運が悪かった日だけ。 */
function rightTip({ power, unlucky, risky }: ChoiceRun, { gain, slipLoss }: SideChoice): string | undefined {
  if (Math.max(gain, slipLoss) > GAP.good) return undefined;
  if (unlucky) return CHOICE.rightLuck;
  if (power === 'good') return CHOICE.right;
  return risky ? TIP.risky : CHOICE.rightWeak;
}

/** 次の一手 tip を、選び方の採点に置きかえる（置きかえるものがなければ undefined）。 */
export function choiceTip(tip: string, run: ChoiceRun): string | undefined {
  if (!VAGUE.has(tip)) return undefined;
  // 選んだところを走っていないので、走るところの採点はしない
  if (run.forgot) return TIP.forgot;
  const pick = sideChoice(run);
  const named = drillTip(run, HEAVY_TIRED) ?? sideTip(run, pick) ?? wallTip(run, pick) ?? upTip(run) ?? drillTip(run, 0);
  return named ?? (NOTHING_TO_CHANGE.has(tip) ? rightTip(run, pick) : undefined);
}
