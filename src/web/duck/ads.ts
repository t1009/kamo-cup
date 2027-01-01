/**
 * 区切りの広告（D223。持ち主の「未勝利脱出したら広告で次戦に行く。が一番いい」）。
 * 出すのは、未勝利を脱出したあとの「次のレースへ」だけ（1羽に1回まで）。はじめての1戦目・レースの途中・お祝いの途中には出さない。
 * 広告は報酬ではなく区切り: 見ても見なくても、強さ・pt・順位は変わらない（AGENTS.md の課金の決まり）。
 * いまは広告の会社と契約していないので、広告ではない「ひとやすみ」（ゲームのコツを1つ。D254。持ち主の「まだ本物の広告になっていないから、広告の枠って書かないで、違う枠に」）。
 * 「次のレースへ」ですぐ進める（何もしなくても数秒で進む）。本物の広告が通ったら、同じ場所を広告に切りかえる。サーバーの KAMO_ADS が off なら出さない。
 */
import { AIM_RULES, DARE_RULES, GLAD_RULES, QUALIFY_RULES, rulesFor, SIDE_RULES, YOUNG_RULES } from '../../core/duckrules.ts';
import { t as tr } from './i18n.ts';
import { AD_PLACEHOLDER_MS, AD_TICK_MS } from './timing.ts';

/** 広告の出し方（サーバーの /api/kamo/me の ads）。 */
export type AdsMode = 'off' | 'placeholder';

/** サーバーから来た値を読む（知らない値は出さない）。 */
export function parseAds(x: unknown): AdsMode {
  return x === 'placeholder' ? 'placeholder' : 'off';
}

/** 未勝利を脱出したところか（区切りの広告を出すところ）。前のクラスが未勝利で、いまは上のクラス（引退ではない）。 */
export function isMaidenEscape(prev: string, now: string): boolean {
  return prev === 'maiden' && now !== 'maiden' && now !== 'retired';
}

/** 版30までの卵だけのコツ（版31からは、好位の得がない。D435）。 */
const DRAFT_TIP = '先行のカモは、直線で先頭のすぐ後ろにいれば抜け出せる';

/** ひとやすみで見せる、ゲームのコツ（D254。読むと次のレースから役に立つもの。未勝利を抜けたあとに出るので、未勝利戦の話は入れない。D259）。 */
export const REST_TIPS: readonly string[] = [
  '前に行くカモ（大逃げ・逃げ・先行）が多いレースは、差し・追い込みが届きやすい',
  '前に行くカモがいないレースは、逃げが残りやすい',
  '得意な区間があるコースを選ぶと、勝ちやすい',
  '好物を食べると、やる気が上がる',
  '苦手な区間ほど、きたえると大きく伸びる',
  'やる気は走り全体の速さに効く。勝つと上がり、大きく負けると下がる',
  '信頼が上がると、読みメモの手がかりが増える',
  '6着以下が2回続くと引退。大きく負けたら、次は勝てそうなレースを選ぶ',
  'はちみつ湯は雨のレース、氷のかけらは晴れのレースだけ出せる',
  DRAFT_TIP,
];
/** 引退の知らせのコツ（版22の卵から）。 */
const RETIRE_TIP = '引退がかかるレースの前には、黄色の枠で知らせが出る';
/** 版22の卵からのコツ（D402）。前の卵には見せない。 */
export const YOUNG_TIPS: readonly string[] = ['8戦目までは、重賞のクラスから「格上に挑む」で G1 に出られる', RETIRE_TIP];

/** 版24の卵からのコツ（D410・D411。版22のコツと入れかえる）。 */
export const QUALIFY_TIPS: readonly string[] = [
  'G1 には、G3 で1着か、G2 で2着までに入ると出られる',
  'G1 を勝ったあとも走れる。続けて勝つと「G1 連勝」',
  RETIRE_TIP,
];

/** 版25の卵から足すコツ（D415）。 */
export const AIM_TIPS: readonly string[] = [
  '次の G1 に出る区間をきたえると、G1 で速くなる（仕上げは3つまで）',
  'KAMO DERBY と KAMO CUP は、陸・水・空のぜんぶを走る。苦手を残すと苦しい',
];

/** 版31の卵から足すコツ（D435）。 */
export const SIDE_TIPS: readonly string[] = [
  '前か後ろを走らせると、カモの性格に合ったかが、結果の「くわしく見る」で分かる',
  '長いコースは、後ろからが少し届きやすい',
];

/** 版35の卵から足すコツ（D458）。 */
const DARE_TIPS: readonly string[] = ['格上と G1 に挑んだ負けは、6着以下の続きに数えない'];
/** 版36（D462）の日から足すコツ。 */
const GLAD_TIPS: readonly string[] = ['好きな天気で走ると、3戦めまでに1度は楽しそうにする'];

/** その日の卵に見せるコツ。 */
export function tipsFor(date: string): readonly string[] {
  const rules = rulesFor(date);
  if (rules >= SIDE_RULES)
    return [
      ...REST_TIPS.filter((x) => x !== DRAFT_TIP),
      ...QUALIFY_TIPS,
      ...AIM_TIPS,
      ...SIDE_TIPS,
      ...(rules >= DARE_RULES ? DARE_TIPS : []),
      ...(rules >= GLAD_RULES ? GLAD_TIPS : []),
    ];
  if (rules >= AIM_RULES) return [...REST_TIPS, ...QUALIFY_TIPS, ...AIM_TIPS];
  if (rules >= QUALIFY_RULES) return [...REST_TIPS, ...QUALIFY_TIPS];
  return rules >= YOUNG_RULES ? [...REST_TIPS, ...YOUNG_TIPS] : REST_TIPS;
}

/**
 * 区切りの広告を出してから、done を呼ぶ。off なら、すぐ done。
 * 仮の枠は、画面の上に重ねる（下の画面はそのまま）。数秒で消えて done。
 * @param date 走っているカモの卵の日（コツは、その卵の決まりに合うもの）
 * @param art 仮の枠に描く絵（ひとやすみするカモ。空っぽの点線の枠は壊れて見えたので。D226）
 */
export function adBreak(mode: AdsMode, date: string, done: () => void, art = ''): void {
  if (mode === 'off') {
    done();
    return;
  }
  const el = document.createElement('div');
  el.className = 'ad-break';
  el.dataset.adBreak = '';
  el.setAttribute('role', 'dialog');
  el.setAttribute('aria-modal', 'true');
  el.setAttribute('aria-label', tr('ひとやすみ'));
  // コツは日ごとではなく、出すたびに選ぶ（何度見ても同じにならないように）
  const tips = tipsFor(date);
  const tip = tips[Math.floor(Math.random() * tips.length)]!;
  let closed = false;
  const close = () => {
    if (closed) return;
    closed = true;
    window.clearInterval(tick);
    el.remove();
    done();
  };
  let left = Math.ceil(AD_PLACEHOLDER_MS / AD_TICK_MS);
  const draw = () => {
    el.innerHTML = `<div class="ad-box"><span class="ad-tag dot">${tr('ひとやすみ')}</span><div class="ad-rest">${art}</div><div class="small ad-tip">${tr('コツ')}${tr('：')}${tr(tip)}</div><button type="button" class="btn dot" data-ad-skip>${tr('次のレースへ')}</button><div class="small muted" aria-live="polite">${tr('あと {n} 秒で次のレースへ', { n: left })}</div></div>`;
    el.querySelector('[data-ad-skip]')?.addEventListener('click', close, { once: true });
  };
  draw();
  document.body.appendChild(el);
  const tick = window.setInterval(() => {
    left--;
    if (left > 0) {
      draw();
      return;
    }
    close();
  }, AD_TICK_MS);
}
