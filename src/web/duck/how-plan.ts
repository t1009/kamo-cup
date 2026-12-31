/**
 * 遊び方のページの、3枚の札（版19。D397）と巣の卵（版18。D396）の説明。前の決まりの説明（pages.ts）と、その日の卵の版で入れかえる。
 */
import { AIM_RULES, QUALIFY_RULES, SIDE_RULES, SPRINT_RULES, STAMINA_RULES, TIRED_RULES, TRIES_RULES } from '../../core/duckrules.ts';

/** 札・作戦の選び方。 */
const TIPS_JA = `<h2>選ぶのは2つだけ</h2>
        <p>2戦目からは、<b>札を1枚</b>選んで、<b>どこを走るか</b>を決めたら、「走る」で出走です。練習とごはんは、札に合わせてカモが自分でします。</p>
        <h3>1. 札</h3>
        <ul class="guide">
          <li><b>勝ちにいく</b>: いまのクラスの、いちばん合いそうなコース@WIN@。伸びは少し</li>
          <li><b>きたえる</b>: @DRILL@。練習で疲れて、その日は負けやすい。@CHANCE@</li>
          <li><b>格上に挑む</b>: ひとつ上のクラスのレース。相手は強いけれど、勝てば近道。未勝利から L に勝つと重賞へ。@UP@@STAMINA@</li>
        </ul>@TIRED@@LUCK@
        <p>G1 には、毎日1羽か2羽の<b>「今日の強敵」</b>が出ます。前に G1 を勝った、みんなのカモが務めます（足りない日は CPU のカモ）。とても強いので、先着できたらじまんできます。</p>
        <p>札には、<b>勝ったら何がもらえるか</b>・どこが伸びるか・負けたら引退かが書いてあります。</p>
        <h3>2. 作戦</h3>
        @SIDES@
        <h3>勝つためのコツ</h3>
        <ul class="guide">
          <li>@TIP@。力がついたら「勝ちにいく」@BEST@</li>
          <li>いっしょに走るほど信頼が上がり、読みメモに得意・苦手・天気・性格が出ます。@FIT@</li>
          <li><b>やる気</b>は走り全体の速さに効きます。好物と勝ちで上がり、大きく負けると下がります</li>
        </ul>`;
const TIPS_EN = `<h2>Just two choices</h2>
        <p>From race 2, pick <b>one card</b>, then tap <b>where to run</b>. Your duck trains and eats by itself to match the card.</p>
        <h3>1. The card</h3>
        <ul class="guide">
          <li><b>Go for the win</b>: the best-fitting course in your class@WIN@. It grows a little</li>
          <li><b>Train hard</b>: @DRILL@ @CHANCE@</li>
          <li><b>Aim higher</b>: a race one class up. The rivals are strong, but a win is a shortcut: win an L from maiden to reach graded races. @UP@@STAMINA@</li>
        </ul>@TIRED@@LUCK@
        <p>Every G1 has one or two <b>champions</b>: players' ducks that won a G1 before (or CPU ducks, when there are not enough). They are very strong, so beating one is something to brag about.</p>
        <p>Each card shows <b>what a win earns</b>, what grows, and whether a loss could end its career.</p>
        <h3>2. Where to run</h3>
        @SIDES@
        <h3>How to win</h3>
        <ul class="guide">
          <li>@TIP@@BEST@</li>
          <li>The more you race together, the more trust grows and the more your notes show: strong and weak sections, weather, personality. @FIT@</li>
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

/** 日本語と英語の文。 */
type Words = Readonly<Record<'ja' | 'en', string>>;
/** 何も足さない。 */
const NONE: Words = { ja: '', en: '' };

/** 作戦の説明（版30まで）。 */
const SIDES_OLD = {
  ja: `<ul class="guide">
          <li><b>前へ</b>: 前に行くカモが少ない（スローペース）と、逃げ切れる@SHORT@</li>
          <li><b>まんなか</b>: 迷ったら。流れに合わせます</li>
          <li><b>後ろから</b>: 前に行くカモが多い（ハイペース）と、前がばてて届く</li>
          <li><b>大逃げ</b>: 前に行くカモがいない・コースが長い・最後が空か水、の3つがそろったときだけ「チャンス」で出ます</li>
        </ul>`,
  en: `<ul class="guide">
          <li><b>Up front</b>: holds on when few ducks go to the front (slow pace)@SHORT@</li>
          <li><b>Middle</b>: when in doubt; it goes with the flow</li>
          <li><b>From behind</b>: gets there when many ducks go to the front and tire (fast pace)</li>
          <li><b>Runaway</b>: appears as a "Chance" only when nobody else goes to the front, the course is long, and it ends in the sky or water</li>
        </ul>`,
} as const;
/** 作戦の説明（版31から。相手の並びと性格の両方を読む。D435）。 */
const SIDES_NEW = {
  ja: `<p>出走表には、相手がどこを走るかが、後ろから・まんなか・前への3列に並びます。列を押すと、あなたのカモがそこへ動きます。<b>相手の並び</b>と、<b>あなたのカモの性格</b>の両方を見て選びます。</p>
        <ul class="guide">
          <li><b>前へ</b>: 前へ行く相手が少ないほど、そのまま残れる</li>
          <li><b>まんなか</b>: 得も損もしない。迷ったら</li>
          <li><b>後ろから</b>: 前へ行く相手が多いほど、つかれた前を最後に抜ける。長いコースは、少し届きやすい</li>
          <li><b>性格</b>: 前へ行きたがるカモ・後ろが好きなカモ・どちらでも走れるカモがいます。前か後ろを走らせると、結果の「くわしく見る」で合っていたかが分かり、次からは「走る」の上に出ます。練習や実況で見えた性格から、「かも」と出ることもあります</li>
        </ul>`,
  en: `<p>The entries are lined up in three columns: From behind, Middle and Up front. Tap a column and your duck moves there. Weigh up <b>the line-up</b> and <b>your duck's personality</b>.</p>
        <ul class="guide">
          <li><b>Up front</b>: the fewer rivals go to the front, the better it holds on</li>
          <li><b>Middle</b>: nothing gained, nothing lost; when in doubt</li>
          <li><b>From behind</b>: the more rivals go to the front, the more they tire and the easier they are to pass. Long courses help a little</li>
          <li><b>Personality</b>: some ducks love to lead, some like to come from behind, some do not mind. Run your duck up front or from behind once, and "Details" in the result tells you whether it suited. After that it is shown above "Run!". Traits seen in practice or commentary can also give you a "may"</li>
        </ul>`,
} as const;

/** 「チャンス」の説明（版30までは「きたえる」だけ。版31からは、どの札にも。D434）。 */
const CHANCE_OLD = {
  ja: '「チャンス」の日（苦手のコツをつかみそう・先輩のカモと練習。2戦目は必ず）は、さらに伸びます',
  en: 'On "Chance" days (about to get the knack, or training with a senior duck; always before race 2) it grows even more',
} as const;
const CHANCE_NEW = {
  ja: '2戦目はかならず「チャンス」の日で、さらに伸びます',
  en: 'Race 2 is always a "Chance" day, when it grows even more',
} as const;
/** 札の一覧のあとの、チャンスと大化けの説明（版31から）。 */
const LUCK = {
  ja: '<p><b>うれしい出来事</b>が、ときどき起きます。「チャンス」の札が出る日もあれば、札を選んだあとや、ゴールのあとに分かる日もあります。どの札でも起きて、ぐんと伸びます。</p>',
  en: '<p><b>Lucky moments</b> happen now and then. Some days a card says "Chance"; other days you only find out after choosing, or after the finish. They can happen with any card, and your duck grows a lot.</p>',
} as const;
/** チャンスの日のすすめ（版30まで）。 */
const BEST_OLD = { ja: '。チャンスの日は、きたえるのがお得', en: ' Chance days are the best days to train' } as const;
/** 札の「勝ちやすさ」の説明（D451）。 */
const WIN_CHANCE = {
  ja: '札の右上の「勝ちやすさ」は、レースの格と、カモの力と調子と、読みメモから出した目安です。力がつくと、増えます',
  en: 'The "Win" bars on each card are a guide, from the grade, how strong and fresh your duck is, and your notes. They grow as your duck gets stronger',
} as const;

/** 疲れの説明（版33から。D447）。 */
const TIRED = {
  ja: '<p><b>疲れ</b>: 「きたえる」と、たまります。疲れているほど、どのレースでも遅くなります。<b>「勝ちにいく」と全部抜け</b>、「格上に挑む」と少し抜けます。きたえて力をつけ、足を休めてから大きなレースへ。</p>',
  en: '<p><b>Tiredness</b>: training hard makes your duck tired, and the more tired it is, the slower it runs in any race. <b>"Go for the win" wears off all of it</b>, and "Aim higher" a little. Train to get strong, then rest its legs before a big race.</p>',
} as const;
/** 重賞を勝ったあとの「勝ちにいく」（版33から。D447）。 */
const WIN_NEW = {
  winJa: '（G1 に出られるようになったら、G3。「きたえる」が G2）',
  winEn: ' (a G3 once it can run in G1s, and "Train hard" becomes a G2)',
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
/** 版34（D455）から: G1 のコースは、挑むたびに変わる。 */
const DRILL_TRIES = {
  ja: '陸・水・空から選んだ区間が大きく伸びる。<b>次の G1</b> に出る区間をきたえると「仕上げ」がたまり、G1 でだけ速くなる（3つまで）',
  en: 'the section you pick (land, water or sky) grows a lot, but it is tired and harder to win that day. Training hard on a section used in <b>your next G1</b> also adds G1 prep: faster in G1s only, up to 3.',
  tipJa: '次の G1 のコースは、挑むまで変わらない。出る区間をきたえて仕上げてから挑む。挑むとコースが変わり、仕上げは、次のコースに出る区間の分だけ残る',
  tipEn:
    'The course of your next G1 stays the same until you run it. Train its sections first, then take it on. After that the course changes, and only prep on sections used in the new course counts.',
} as const;
/** その決まりの「きたえる」の説明。 */
function drillWords(rules: number): Record<'ja' | 'en' | 'tipJa' | 'tipEn', string> {
  if (rules >= TRIES_RULES) return DRILL_TRIES;
  return rules >= AIM_RULES ? DRILL_NEW : DRILL_OLD;
}

/**
 * 札・作戦の説明（HTML）。
 * @param rules その日の卵の決まりの版
 */
export function howPlan(en: boolean, rules: number): string {
  const lang = en ? 'en' : 'ja';
  /** 版 from からは now、前の版は old の文。 */
  const since = (from: number, now: Words, old: Words = NONE): string => (rules >= from ? now : old)[lang];
  const drill = drillWords(rules);
  const up = rules >= QUALIFY_RULES ? UP_NEW : UP_OLD;
  const win = rules >= TIRED_RULES ? WIN_NEW : up;
  return (en ? TIPS_EN : TIPS_JA)
    .replace('@SIDES@', since(SIDE_RULES, SIDES_NEW, SIDES_OLD))
    .replace('@CHANCE@', since(SIDE_RULES, CHANCE_NEW, CHANCE_OLD))
    .replace('@BEST@', since(SIDE_RULES, NONE, BEST_OLD))
    .replace('@TIRED@', since(TIRED_RULES, TIRED))
    .replace('@LUCK@', since(SIDE_RULES, LUCK))
    .replace('@FIT@', WIN_CHANCE[lang])
    .replace('@STAMINA@', since(STAMINA_RULES, STAMINA))
    .replace('@SHORT@', since(SPRINT_RULES, SHORT))
    .replace('@DRILL@', drill[lang])
    .replace('@TIP@', en ? drill.tipEn : drill.tipJa)
    .replace('@UP@', up[lang])
    .replace('@WIN@', en ? win.winEn : win.winJa);
}
/** 巣の卵の説明（HTML）。 */
export const howNest = (en: boolean): string => (en ? NEST_EN : NEST_JA);
