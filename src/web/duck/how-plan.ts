/**
 * 遊び方のページの、3枚の札（版19。D397）と巣の卵（版18。D396）の説明。前の決まりの説明（pages.ts）と、その日の卵の版で入れかえる。
 */
import { AIM_RULES, QUALIFY_RULES, SPRINT_RULES, STAMINA_RULES } from '../../core/duckrules.ts';

/** 札・作戦の選び方。 */
const TIPS_JA = `<h2>選ぶのは2つだけ</h2>
        <p>2戦目からは、<b>札を1枚</b>選んで、<b>作戦を1つ</b>押すと出走です。練習とごはんは、札に合わせてカモが自分でします。</p>
        <h3>1. 札</h3>
        <ul class="guide">
          <li><b>勝ちにいく</b>: いまのクラスの、いちばん合いそうなコース@WIN@。伸びは少し</li>
          <li><b>きたえる</b>: @DRILL@。練習で疲れて、その日は負けやすい。「チャンス」の日（苦手のコツをつかみそう・先輩のカモと練習。2戦目は必ず）は、さらに伸びます</li>
          <li><b>格上に挑む</b>: ひとつ上のクラスのレース。相手は強いけれど、勝てば近道。未勝利から L に勝つと重賞へ。@UP@@STAMINA@</li>
        </ul>
        <p>G1 には、毎日1羽か2羽の<b>「今日の強敵」</b>が出ます。前に G1 を勝った、みんなのカモが務めます（足りない日は CPU のカモ）。とても強いので、先着できたらじまんできます。</p>
        <p>札には、<b>勝ったら何がもらえるか</b>・どこが伸びるか・負けたら引退かが書いてあります。</p>
        <h3>2. 作戦</h3>
        <ul class="guide">
          <li><b>前へ</b>: 前に行くカモが少ない（スローペース）と、逃げ切れる@SHORT@</li>
          <li><b>まんなか</b>: 迷ったら。流れに合わせます</li>
          <li><b>後ろから</b>: 前に行くカモが多い（ハイペース）と、前がばてて届く</li>
          <li><b>大逃げ</b>: 前に行くカモがいない・コースが長い・最後が空か水、の3つがそろったときだけ「チャンス」で出ます</li>
        </ul>
        <h3>勝つためのコツ</h3>
        <ul class="guide">
          <li>@TIP@。力がついたら「勝ちにいく」。チャンスの日は、きたえるのがお得</li>
          <li>いっしょに走るほど信頼が上がり、読みメモに得意・苦手・天気・性格が出ます。「合いそう」の札が目安です</li>
          <li><b>やる気</b>は走り全体の速さに効きます。好物と勝ちで上がり、大きく負けると下がります</li>
        </ul>`;
const TIPS_EN = `<h2>Just two choices</h2>
        <p>From race 2, pick <b>one card</b>, then tap <b>where to run</b>. Your duck trains and eats by itself to match the card.</p>
        <h3>1. The card</h3>
        <ul class="guide">
          <li><b>Go for the win</b>: the best-fitting course in your class@WIN@. It grows a little</li>
          <li><b>Train hard</b>: @DRILL@ On "Chance" days (about to get the knack, or training with a senior duck; always before race 2) it grows even more</li>
          <li><b>Aim higher</b>: a race one class up. The rivals are strong, but a win is a shortcut: win an L from maiden to reach graded races. @UP@@STAMINA@</li>
        </ul>
        <p>Every G1 has one or two <b>champions</b>: players' ducks that won a G1 before (or CPU ducks, when there are not enough). They are very strong, so beating one is something to brag about.</p>
        <p>Each card shows <b>what a win earns</b>, what grows, and whether a loss could end its career.</p>
        <h3>2. Where to run</h3>
        <ul class="guide">
          <li><b>Up front</b>: holds on when few ducks go to the front (slow pace)@SHORT@</li>
          <li><b>Middle</b>: when in doubt; it goes with the flow</li>
          <li><b>From behind</b>: gets there when many ducks go to the front and tire (fast pace)</li>
          <li><b>Runaway</b>: appears as a "Chance" only when nobody else goes to the front, the course is long, and it ends in the sky or water</li>
        </ul>
        <h3>How to win</h3>
        <ul class="guide">
          <li>@TIP@ Chance days are the best days to train</li>
          <li>The more you race together, the more trust grows and the more your notes show: strong and weak sections, weather, personality. Look for "Good fit"</li>
          <li><b>Motivation</b> affects speed over the whole race. Favorite food and wins raise it; big losses lower it</li>
        </ul>`;
/** 巣の卵。 */
const NEST_JA = `<h2>巣の卵</h2>
        <ul class="guide">
          <li>カモは引退すると、<b>卵を1つ</b>、巣に残します。その日のうちに、次の卵としてすぐ割れます</li>
          <li><b>陸の卵・水の卵・空の卵</b>: 前のカモがいちばん速かった区間の卵。その区間が、かならずいちばん得意なカモが生まれます</li>
          <li><b>星</b>: 重賞に勝つと1つ・G1 に勝つと2つ・KAMO DERBY か KAMO CUP で優勝すると3つ。多いほど、少し強く生まれます。勝てなくても、星のない卵が残ります</li>
          <li>使った卵はなくなります。えらべるのは、星の多い順に3つです</li>
        </ul>`;
const NEST_EN = `<h2>Eggs in the nest</h2>
        <ul class="guide">
          <li>Every duck leaves <b>one egg</b> in your nest when it retires. You can hatch it right away as your next egg</li>
          <li><b>Land, water and sky eggs</b>: from the section your duck was fastest in. The duck inside is always best at that section</li>
          <li><b>Stars</b>: one for a graded win, two for a G1 win, three for winning the KAMO DERBY or KAMO CUP. More stars mean it hatches a little stronger. A duck with no graded win still leaves an egg, just without stars</li>
          <li>A hatched egg is used up. You can pick from the 3 with the most stars</li>
        </ul>`;

/** 「勝ちにいく」の足し書きと、「格上に挑む」の L と重賞からの行き先（版23までと、版24から。D410）。 */
const UP_OLD = {
  winJa: '',
  winEn: '',
  ja: 'L から G3 に勝つと重賞へ。重賞からは、<b>8戦目までは G1 に、9戦目からは G2 に</b>挑めます（どちらも勝つと G1 のクラスへ）',
  en: 'Win a G3 from L to reach graded races. From graded races you can challenge <b>a G1 up to race 8, and a G2 from race 9</b> (a win in either reaches G1 class)',
} as const;
const UP_NEW = {
  winJa: '（G1 に出られるようになったら、G2）',
  winEn: ' (a G2 once it can run in G1s)',
  ja: 'L から G3 に勝つと、いきなり G1 へ。重賞からは G2 に挑めて、<b>2着までに入れば G1 へ</b>。G1 に出られるようになると、この札は「G1 に挑む」に変わります',
  en: 'Win a G3 from L to go straight to G1 class. From graded races you can challenge a G2, and <b>a top-2 finish there reaches G1 class</b>. From then on this card becomes "Take on a G1"',
} as const;

/** 「前へ」の足し書き（版28から。短い距離ではハイペースでも前が残る。D425）。 */
const SHORT = {
  ja: '。60m なら、ハイペースでも残れる（120m は少しばてる）',
  en: '. Over 60 m it can hold on even at a fast pace (over 120 m it tires a little)',
} as const;

/** スタミナの足し書き（版29から。D428）。 */
const STAMINA = {
  ja: '。「きたえる」か、格上や G1 に挑むと、負けても<b>スタミナもつく</b>。スタミナは、最後の区間で効きます',
  en: '. "Train hard", aiming higher and taking on a G1 also build <b>stamina</b>, win or lose. Stamina counts on the final section',
} as const;

/** 「きたえる」の説明と、いちばんはじめのコツ（版24までは、いちばん苦手な区間。版25からは、区間を選ぶ。D415）。 */
const DRILL_OLD = {
  ja: 'いちばん苦手な区間が大きく伸びる',
  en: 'its weakest section grows a lot, but it is tired and harder to win that day.',
  tipJa: '早いうちに「きたえる」で苦手をなくす',
  tipEn: 'Train hard early to fix the weak section, then go for the win.',
} as const;
const DRILL_NEW = {
  ja: '陸・水・空から選んだ区間が大きく伸びる。<b>今日の G1</b> に出る区間をきたえると「仕上げ」がたまり、G1 でだけ速くなる（3回まで）',
  en: "the section you pick (land, water or sky) grows a lot, but it is tired and harder to win that day. Training hard on a section used in <b>today's G1</b> also adds G1 prep: faster in G1s only, up to 3 times.",
  tipJa: '今日の G1 は、どれも同じコース。出る区間をきたえるほど G1 に強く、苦手をなくすほど、陸・水・空ぜんぶを走る最後の1戦に強くなる',
  tipEn:
    "Every one of today's G1s uses the same course. Train its sections to be strong in G1s, or fix the weak section to be strong in the last race, which uses all three. Once your duck is strong, go for the win.",
} as const;

/**
 * 札・作戦の説明（HTML）。
 * @param rules その日の卵の決まりの版
 */
export function howPlan(en: boolean, rules: number): string {
  const up = rules >= QUALIFY_RULES ? UP_NEW : UP_OLD;
  const drill = rules >= AIM_RULES ? DRILL_NEW : DRILL_OLD;
  const short = en ? SHORT.en : SHORT.ja;
  const stamina = en ? STAMINA.en : STAMINA.ja;
  return (en ? TIPS_EN : TIPS_JA)
    .replace('@STAMINA@', rules >= STAMINA_RULES ? stamina : '')
    .replace('@SHORT@', rules >= SPRINT_RULES ? short : '')
    .replace('@DRILL@', en ? drill.en : drill.ja)
    .replace('@TIP@', en ? drill.tipEn : drill.tipJa)
    .replace('@UP@', en ? up.en : up.ja)
    .replace('@WIN@', en ? up.winEn : up.winJa);
}
/** 巣の卵の説明（HTML）。 */
export const howNest = (en: boolean): string => (en ? NEST_EN : NEST_JA);
