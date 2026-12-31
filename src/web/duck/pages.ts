/**
 * KAMO CUP の読みものページ（遊び方・利用規約・プライバシー）。文はここ1か所で直す。
 * 規約とプライバシーは下書き。お金・換金・個人情報を扱わないので、専門家の確認は広告で収入が出るときまで後回し（持ち主の判断）。
 * 運営者の名前と問い合わせ先は、サーバーの環境変数（KAMO_OPERATOR・KAMO_CONTACT）から差し込む（コードに書かない）。
 */
import { howNest, howPlan } from './how-plan.ts';
import { howGraded, howLastRace, howRetire } from './how-rules.ts';
export { eggIntro } from './how-rules.ts';
import { PRACTICE_RULES } from '../../core/duckpractice.ts';
import {
  AIM_RULES,
  CLASS_COURSES_RULES,
  GROWTH_PEAK_RULES,
  LADDER_RULES,
  PLAN_RULES,
  RULES_LATEST,
  rulesFor,
  SIDE_RULES,
  YOUNG_RULES,
} from '../../core/duckrules.ts';
import { WAZA50_RULES } from '../../core/duckwaza.ts';
import { GRADED_OUT_STREAK, gradedStreakRule } from '../../core/duckretire.ts';
import { t as tr } from './i18n.ts';

export type PageKind = 'how' | 'stream' | 'terms' | 'privacy';

export const PAGE_TITLE: Record<PageKind, string> = { how: '遊び方', stream: '配信・動画OK', terms: '利用規約', privacy: 'プライバシー' };

/** ページの URL（D312。ゲームの外でも、それぞれの URL で開ける。遊び方は /guide）。 */
export const PAGE_PATH: Record<PageKind, string> = { how: '/guide', stream: '/stream', terms: '/terms', privacy: '/privacy' };

/** その日（卵の日付）の卵が、重賞を勝ったカモの引退を6着以下・4着以下の続きで決める日か（D379。日付がなければ新しい決まり）。 */
const streakRetireOn = (date: string | undefined): boolean => date === undefined || gradedStreakRule(date);
/**
 * その日（卵の日付）の卵が版11か（遊び方の文を、版に合わせる。日付がなければ版11）。
 * 版11は、わざが50種類（D372・D373）。
 */
const v11On = (date: string | undefined): boolean => date === undefined || rulesFor(date) >= WAZA50_RULES;

/** 遊び方の「とくべつなエサ」の行。版11までと、1つずつちがう効き方にした版12（D388）。 */
const SPECIAL_JA_V11 = [
  '<li><b>サイダー</b>: やる気が上がる。調教の伸びは半分</li>',
  '<li><b>おかゆ</b>: やる気が下がっているときに</li>',
  '<li><b>お祝いケーキ</b>: 勝ったあと。やる気と調子が上がるが、体が重い</li>',
  '<li><b>どんぐり</b>: 根性が出るが、出だしがのんびり</li>',
  '<li><b>はちみつ湯</b>: 雨のレースだけ。調子が上がるが、体が重い</li>',
  '<li><b>氷のかけら</b>: 晴れのレースだけ。落ち着くが、調子が少し下がる</li>',
  '<li><b>木の実</b>: 調教の伸びが1.5倍。やる気は上がらない</li>',
];
const SPECIAL_JA_V12 = [
  '<li><b>サイダー</b>: やる気が上がって、出だしも速い。調教の伸びは 50%DOWN</li>',
  '<li><b>おかゆ</b>: やる気が下がっているときに。ふつうまで戻る</li>',
  '<li><b>お祝いケーキ</b>: 勝ったあと。やる気が上がって、調子がとてもいい</li>',
  '<li><b>どんぐり</b>: 最後の区間でばてない。出だしはのんびり</li>',
  '<li><b>はちみつ湯</b>: 雨のレースだけ。雨に強くなる</li>',
  '<li><b>氷のかけら</b>: 晴れのレースだけ。差し・追い込みに効く。逃げると、先頭で手を抜く</li>',
  '<li><b>木の実</b>: 調教していない区間も、ぜんぶ伸びる。やる気は上がらない</li>',
];
const SPECIAL_EN_V11 = [
  '<li><b>Soda</b>: lifts motivation; training grows half as much</li>',
  '<li><b>Rice porridge</b>: for when motivation is down</li>',
  '<li><b>Celebration cake</b>: after a win; lifts motivation and condition, but the duck runs heavy</li>',
  '<li><b>Acorn</b>: more grit, slower start</li>',
  '<li><b>Honey drink</b>: rain races only; better condition, runs heavy</li>',
  '<li><b>Ice chips</b>: sunny races only; calmer, condition drops a little</li>',
  '<li><b>Berries</b>: training grows 1.5x; no motivation boost</li>',
];
const SPECIAL_EN_V12 = [
  '<li><b>Soda</b>: lifts motivation and gives a fast start; training growth 50%DOWN</li>',
  '<li><b>Rice porridge</b>: when motivation is down; brings it back to normal</li>',
  '<li><b>Celebration cake</b>: after a win; lifts motivation and gives great condition</li>',
  '<li><b>Acorn</b>: does not tire in the last section; slower start</li>',
  '<li><b>Honey drink</b>: rain races only; strong in rain</li>',
  '<li><b>Ice chips</b>: sunny races only; good for closers, but a leader eases off in front</li>',
  '<li><b>Berries</b>: every section grows, even untrained ones; no motivation boost</li>',
];
/** とくべつなエサの行（日本語）。 */
const specialFoodsJa = (v12: boolean): string => (v12 ? SPECIAL_JA_V12 : SPECIAL_JA_V11).join('');
/** とくべつなエサの行（英語）。 */
const specialFoodsEn = (v12: boolean): string => (v12 ? SPECIAL_EN_V12 : SPECIAL_EN_V11).join('');
/** その日（卵の日付）の卵が版12か（突発の出来事と、新しいエサの効き方。日付がなければ版12）。 */
const v12On = (date: string | undefined): boolean => date === undefined || rulesFor(date) >= PRACTICE_RULES;

/** その日（卵の日付）のレースが、クラスごとの距離（2区間のコースと、240m の KAMO CUP）か（D390。日付がなければ版14）。 */
const v14On = (date: string | undefined): boolean => date === undefined || rulesFor(date) >= CLASS_COURSES_RULES;
/** その日（卵の日付）の卵は、全員が L を通るか（とび級と降格がない。D394。日付がなければ版16）。 */
const v16On = (date: string | undefined): boolean => date === undefined || rulesFor(date) >= LADDER_RULES;
/** その日（卵の日付）の出走前が、3枚の札か（D397。巣の卵の版18も同じ日から。日付がなければ版19）。 */
const v19On = (date: string | undefined): boolean => date === undefined || rulesFor(date) >= PLAN_RULES;
/** その日（卵の日付）の決まりが、版22（D402）か（日付がなければ版22）。 */
const v22On = (date: string | undefined): boolean => date === undefined || rulesFor(date) >= YOUNG_RULES;
/** 成長の型ごとの、いちばん強い戦目の行（版17の日から。D395）。 */
const growthLine = (date: string | undefined, en: boolean): string => {
  if (date !== undefined && rulesFor(date) < GROWTH_PEAK_RULES) return '';
  return en
    ? '\n          <li><b>Growth types</b> (hidden; you can read it at full trust): early bloomers are born strong and strongest around race 6, normal ducks around race 10, late bloomers around race 14. After that they decline, early bloomers fastest.</li>'
    : '\n          <li><b>成長の型</b>（隠れていて、信頼をいちばん上げると読めます）: いちばん強いのは、早熟は6戦目、ふつうは10戦目、晩成は14戦目のころ。早熟は生まれつき強く、山を過ぎると早く衰えます。</li>';
};
/** とび級と降格の文（英語。版16からはない）。 */
const skipEn = (v16: boolean): string => (v16 ? '' : ' Win race 1 or 2 to skip L and jump to graded races (then no graded win by race 5 sends you back to L).');
/** 遊び方の、区間の話（版14のコースは区間が同じ長さなので、「いちばん長い区間」と「効く」の札がない。D390）。 */
const sectionTip = (date: string | undefined): { pick: string; train: string } =>
  v14On(date)
    ? { pick: '得意な区間があるコース', train: 'そのコースにある区間（札の「速」）' }
    : { pick: '得意な区間が長いコース', train: 'そのコースでいちばん長い区間（札の「効く」）' };

/** その日の卵の決まりの版（日付がなければ、いちばん新しい版）。 */
const rulesOn = (date: string | undefined): number => (date === undefined ? RULES_LATEST : rulesFor(date));
/** その決まりの日なら yes、前の日なら no の文。 */
const when = (on: boolean, yes: string, no: string): string => (on ? yes : no);

/** 卵の画面の「遊び方とコツ」の一覧（その日の卵の決まりに合わせる）。 */
export function eggTips(date: string): string {
  if (v19On(date)) {
    const lines = [
      tr('札を1枚えらび、どこを走るかを決めて「走る」。札には、勝ったら何がもらえるかが書いてある'),
      rulesFor(date) >= AIM_RULES
        ? tr('「きたえる」は、陸・水・空から選んだ区間が大きく伸びる。今日の G1 に出る区間なら、G1 でも速くなる')
        : tr('「きたえる」は、苦手な区間が大きく伸びる。「チャンス」の日はもっと伸びる'),
      tr('「格上に挑む」は、相手が強いかわりに、勝てば近道'),
      rulesFor(date) >= SIDE_RULES
        ? tr('作戦は、相手の並びと、カモの性格（前が好きか、後ろが好きか）の両方を見て選ぶ')
        : tr('前に行くカモが多いレースは「後ろから」、いなければ「前へ」'),
      tr('引退すると、得意が決まった卵が巣に残る。重賞・G1 を勝つと星がつく'),
    ];
    return `<ol class="guide"><li>${lines.join('</li><li>')}</li></ol>`;
  }
  return `<ol class="guide"><li><b>${tr(v14On(date) ? '得意な区間があるコース' : '得意な区間が長いコース')}</b>${tr('を選ぶ（読みメモの「合いそう」を見る）')}</li>
        <li>${tr('調教は、そのコースで')}<b>${tr(v14On(date) ? '通る区間' : 'いちばん長い区間')}</b>${tr('が効きやすい。前と同じ調教は、あきてやる気が下がる')}</li>
        <li><b>${tr('好物')}</b>${tr('でやる気が上がる。同じエサが続くとすねる。とくべつなエサは札の「使いどき」に')}</li>
        <li>${tr('L からは出走表の')}<b>${tr('作戦')}</b>${tr('を見る。先行が多いと「差し」が届く')}</li>
        <li>${tr('実況と調教のようすに')}<b>${tr('性格')}</b>${tr('が出る。引退の前に当てよう')}</li></ol>`;
}

/** 勝つためのコツ（3枚の札より前の日）。 */
const oldTips = (date: string | undefined): string => `<h2>勝つためのコツ</h2>
        <p>育てた量だけでなく、<b>どのレースを選ぶか</b>と<b>やる気</b>が大きく効きます。</p>
        <ol class="guide">
          <li><b>レース選びがいちばん大事</b>: ${sectionTip(date).pick}と、得意な天気の日を選ぶ。読みメモの「合いそう」が目安です</li>
          <li><b>はじめは読む</b>: まだ調教していない区間（札の「読める」）を試し、手ごたえ（◎○△）とレースの区間の順位から得意を探す。2戦目あたりで1回「ふれあう」と、信頼が1になり、読みメモに区間の得意・苦手と、レースの「合いそう」が出ます（その日の速さと伸びはないので、軽いレースのうちに）</li>
          <li><b>調教は今日のレースに合わせる</b>: ${sectionTip(date).train}。効き目はそのレースで大きく、ずっと残る伸びは少しです</li>
          <li><b>同じことを続けない</b>: 前と同じ調教は、あきてやる気が下がる（札の「あきる」）。同じエサは3回目から、すねることがある（札の「すねる〇割」）。前と同じ調教になるとき、やる気がふつう以下なら「ひと休み」（今日の調子とやる気が上がる）、やる気があれば効く調教を続けてもよい</li>
          <li><b>やる気を保つ</b>: やる気は走り全体の速さに効きます。好物と勝ちで上がり、大きく負けると下がる</li>
          <li><b>とくべつなエサは「使いどき」に</b>: たとえば、おかゆはやる気が下がったとき。サイダーは、やる気が低くて好物がまだ分からないときや、好物が続いてすねそうなときのつなぎ。木の実は、やる気が満々でもう上がらない日に区間の調教をするとき。お祝いケーキは勝った直後（やる気が満々でなければ）。くせを直す組み合わせにも「使いどき」が出ます</li>
          <li><b>作戦</b>は、出走表の前に行くカモの数で決める（下の「作戦の読み方」）</li>
        </ol>
        <p class="small muted">得意の調教とエサを毎回くり返すだけだと、カモがあきてやる気が下がり、勝ちにくくなります。</p>`;

/** 出走前にすることと作戦の読み方（3枚の札より前の日）。 */
const oldPrep = `<h2>出走前にすること</h2>
        <ul class="guide">
          <li><b>レース</b>: 得意な区間が長いコースを選ぶ。コースはどれもまっすぐで、陸・水・空の長さと順番だけがちがいます</li>
          <li><b>調教</b>: 「効く」（今日のレースに効く）か「読める」（まだ分からない区間が分かる）</li>
          <li><b>苦手</b>: 苦手な区間では、レースで余計に遅れます。苦手な区間ほど、調教すると大きく伸びます（苦手が長いコースの前は、その区間を鍛えるのも手）</li>
          <li><b>エサ</b>: 好物でやる気が上がる。きらいなエサや、同じエサが続くとすねる。パン・小魚・青菜は、同じ区間の調教（飛びこみ・泳ぎこみ・走りこみ）といっしょだと、調教の伸びが大きい。くせも、エサと調教の組み合わせで直ることがある</li>
          <li><b>作戦</b>（2戦目から）: 下の「作戦の読み方」</li>
        </ul>

        <h2>作戦の読み方</h2>
        <ul class="guide">
          <li>作戦は6つ: 大逃げ・逃げ・先行・自在・差し・追い込み</li>
          <li>出走表で、前に行くカモ（大逃げ・逃げ・先行）を数える</li>
          <li><b>多いと前がばてて、差し・追い込みが届く</b>。いなければ逃げが残る</li>
          <li>先行は、直線で先頭のすぐ後ろにいれば抜け出せる</li>
          <li>気質で合う作戦がちがう（気が強いと逃げ、おっとりなら追い込み）</li>
        </ul>`;

/** 勝つためのコツの英語の版。 */
const oldTipsEn = `<h2>How to win</h2>
        <p>Not just how much you train: <b>which race you pick</b> and <b>motivation</b> matter a lot.</p>
        <ol class="guide">
          <li><b>Picking the race matters most</b>: choose a course where its strong section is long, on its favorite weather. Look for "Good fit" in your notes</li>
          <li><b>Read it first</b>: try sections you have not trained yet ("Reveal" tag) and find its strong section from the feel (◎○△) and its section ranks in races. Bond once around race 2: at trust 1, your notes show its strong and weak sections and races show "Good fit" (no speed or growth that day, so do it while races are easy)</li>
          <li><b>Train for today's race</b>: the longest section of that course ("Boost" tag). The effect is big for that race; lasting growth is small</li>
          <li><b>Don't repeat</b>: the same training as last time bores it and lowers motivation ("Bored" tag). The same food a third time in a row may make it sulk ("Sulk" tag). If you would repeat: when motivation is Normal or lower, Rest (better condition and motivation today); when it is Good or higher, keeping the Boost training is fine</li>
          <li><b>Keep motivation up</b>: it affects speed over the whole race. Favorites and wins raise it; big losses lower it</li>
          <li><b>Use special food when it says "Good now"</b>: for example, porridge when motivation is low; soda when motivation is low and you do not know its favorite yet, or as a bridge when its favorite would sulk; berries when motivation is already maxed and you train a section; cake right after a win (unless motivation is already maxed). Combos that fix a habit also show "Good now"</li>
          <li><b>Tactics</b>: count the front runners in the field (see "Reading tactics" below)</li>
        </ol>
        <p class="small muted">If you only repeat its best training and food, the duck gets bored, its motivation drops, and it wins less.</p>`;

/** 出走前にすることの英語の版。 */
const oldPrepEn = `<h2>Before each race</h2>
        <ul class="guide">
          <li><b>Race</b>: pick a course where its best section is long. Every course is straight; only the length and order of land, water and air differ</li>
          <li><b>Training</b>: "Boost" helps today's race, "Reveal" shows a section you don't know yet</li>
          <li><b>Weak sections</b>: Your duck loses extra time in a weak section. Weak sections grow the most when trained (before a course with a long weak section, training it can pay off)</li>
          <li><b>Food</b>: its favorite lifts motivation. A disliked food or the same food too often makes it sulk. Bread, small fish and greens grow more with the matching training (fly, swim, run). Some food and training combos can cure a habit</li>
          <li><b>Tactic</b> (from race 2): see "Reading tactics" below</li>
        </ul>

        <h2>Reading tactics</h2>
        <ul class="guide">
          <li>Six tactics: Runaway, Leader, Front, Flexible, Closer, Late charge</li>
          <li>Count the front-runners (Runaway, Leader, Front) in the field</li>
          <li><b>Many front-runners tire, so closers and late chargers get there</b>. With none, a leader holds on</li>
          <li>A Front duck just behind the leader can break out in the straight</li>
          <li>Each duck suits some tactics better (strong-tempered ducks lead, calm ones charge late)</li>
        </ul>`;

/** G1 と、そのあとの最後の1戦の行（版21までの卵。日本語）。 */
const oldLastRaceJa = (
  date: string | undefined,
): string => `<li><b>G1</b>: 勝つと KAMO CUP（SG）の出走権。KAMO CUP は最後の1戦で、走ったら引退です（勝てば KAMO CUP 優勝）。出るかはレースの前に選べます。まだ出ないなら${when(v19On(date), 'ほかのレース', ' G1・G2・G3 ')}を走りつづけて、あとで出られます（出る前に引退が決まると、出られません）。</li>
          <li>重賞と G1 は8羽立て。KAMO CUP は10羽立てで、人のカモが足りない枠は名物のカモ（G1 並みの強さ）が埋めます。</li>${v14On(date) ? '\n          <li>距離は、未勝利戦が60mと120m、L・重賞・G1 が120mと180m。陸・水・空のうち2つを走ります。KAMO CUP は、陸・水・空が80mずつの240m。苦手な区間もためされます。</li>' : ''}`;
/** 引退するときの一覧（版21までの卵。日本語）。 */
const oldRetireJa = (date: string | undefined): string => `<li>未勝利戦で勝てないまま、7〜9戦走った（早熟7・ふつう8・晩成9）</li>
          <li>4着以下が3回続いた（L・重賞・G1。格上・格下のレースも数える。上のクラスに上がると数え直し）</li>
          <li>重賞を勝ったカモが、${streakRetireOn(date) ? `6着以下を${String(GRADED_OUT_STREAK)}回続けてとった（4着以下が3回続いたときも引退）` : '6着以下をとった（4着・5着なら走りつづけます）'}</li>
          <li>1日に20戦走った</li>
          <li>KAMO CUP を走った</li>`;
/** G1 と、そのあとの最後の1戦の行（版21までの卵。英語）。 */
const oldLastRaceEn = (
  date: string | undefined,
): string => `<li><b>G1</b>: a win earns a KAMO CUP (SG) entry. The KAMO CUP is the final race; your duck retires after it (a win makes it a KAMO CUP champion). You choose before each race whether to enter. Not yet? Keep running ${when(v19On(date), 'other', 'G1, G2 and G3')} races and enter later (if it has to retire first, it misses the cup).</li>
          <li>Graded races and G1s run 8 ducks. The KAMO CUP runs 10, and empty seats are filled by house ducks (as strong as G1 winners).</li>${v14On(date) ? '\n          <li>Maiden races are 60 m or 120 m. L, graded races and G1s are 120 m or 180 m. Each uses two of land, water and sky. The KAMO CUP is 240 m: 80 m each of land, water and sky, so its weak section is tested too.</li>' : ''}`;
/** 引退するときの一覧（版21までの卵。英語）。 */
const oldRetireEn = (date: string | undefined): string => `<li>No win in 7 to 9 maiden races (early 7, normal 8, late 9)</li>
          <li>4th or worse 3 times in a row (L, graded races and G1; races above or below your class count too; the count resets when you move up)</li>
          <li>A graded-race winner finishes ${streakRetireOn(date) ? `6th or worse ${String(GRADED_OUT_STREAK)} times in a row (or 4th or worse 3 times in a row)` : '6th or worse (4th and 5th are fine)'}</li>
          <li>It ran 20 races in a day</li>
          <li>It ran the KAMO CUP</li>`;

/** ページの本文（HTML）。operator・contact は esc 済みの文字列を渡す。date は今日の卵の日付（わざの文を版に合わせる）。 */
export function pageHtml(kind: PageKind, operator: string, contact: string, en = false, date?: string): string {
  if (en) return pageHtmlEn(kind, operator, contact, date);
  const v11 = v11On(date);
  const v12 = v12On(date);
  const v19 = v19On(date);
  const v22 = v22On(date);
  const who = operator || '（公開前に記入）';
  const ask = contact || '（公開前に記入）';
  switch (kind) {
    case 'stream':
      return `
        <h2>配信・動画のきまり</h2>
        <p><b>KAMO CUP は、申し込みなしで配信・動画にしてかまいません。</b>個人でも会社でも同じです。</p>
        <ul class="guide">
          <li>生配信、録画の動画、切り抜き、ショート動画：OK</li>
          <li>配信や動画での収益化（広告・投げ銭・メンバーシップ）：OK</li>
          <li>ゲームの BGM・効果音をそのまま流す：OK</li>
          <li>引退カードの画像、画面のスクリーンショット：OK</li>
          <li>概要欄などに「KAMO CUP」と URL を書いてもらえるとうれしいです（なくても大丈夫です）</li>
        </ul>
        <h2>やめてほしいこと</h2>
        <ul class="guide">
          <li>カモの名前で、人を傷つけること</li>
          <li>公式やほかの人になりすますこと</li>
          <li>ゲームの絵や音を使ったグッズなどを売ること</li>
        </ul>
        <h2>リスナーと遊ぶ</h2>
        <ol class="guide">
          <li>今日の卵は一羽ずつちがいます（能力の合計は、成長の型が同じならおなじ）。自分のカモの得意は、自分で読みます。レース表（コース・天気・レース名）は全員おなじなので、「今日の G2」の話ができます</li>
          <li>挑戦状のリンクをコメント欄に貼ると、リスナーが1対1で挑めます</li>
          <li><b>リスナー参戦</b>: 「友だちと勝負」の「リスナー参戦（配信者向け）」で部屋を作り、合言葉かリンクを配ると、入ったリスナーのカモが、その日のあなたのレースの相手に出ます（出走表に「リスナー」の札）。あなたのカモも、リスナーのレースに出ます</li>
          <li><b>みんなで予想</b>: 部屋のリスナーは、あなたのカモの次のレースの着（勝つ・2・3着・4着以下）を無料で予想できます。出走前の画面に「みんなの予想」の人数が出るので、読み上げてから走ると盛り上がります</li>
          <li>パソコンの広い画面では、自動で大きく映ります。大逆転や KAMO CUP 優勝のときは、画面に大きく出ます</li>
        </ol>
        <p>未勝利戦を勝ち上がったあと、次のレースの前に数秒だけ「ひとやすみ」（ゲームのコツ）の画面が出ます。</p>
        <h2>音楽・効果音</h2>
        <p>音楽：魔王魂（https://maou.audio/）。効果音：こんとどぅふぇ（https://conte-de-fees.com/）・イワシロ音楽素材（https://iwashiro-sounds.work/）。配信や動画で流してかまいません（音の素材だけを取り出して配ることはできません）。</p>
`;
    case 'how':
      return `
        <p class="how-lead">毎日0時にかえる卵からカモを育てて、その日のうちに G1 をめざすゲームです。1戦は1分ほど。</p>
        <h2>まずはこれだけ</h2>
        <ol class="guide how-steps">
          <li><b>卵をタップ</b>して割る</li>
          <li><b>名前</b>をつける</li>
          <li><b>${when(v19, '出走！', 'おまかせで出走')}</b>${when(v19, '（1戦目はボタン1つ）', '（レース・調教・エサを自分で選んでもよい）')}</li>
        </ol>
        <p>勝てば上のクラスへ。負けが続くと引退です。</p>

        ${v19 ? howPlan(false, rulesOn(date)) : oldTips(date)}

        <h2>クラスの上がり方</h2>
        <ol class="how-ladder">
          <li>未勝利</li>
          <li>L</li>
          <li>重賞<small>G3・G2</small></li>
          <li>G1</li>
          <li class="cup">KAMO CUP<small>SG</small></li>
        </ol>
        <ul class="guide">
          <li><b>未勝利・L</b>: 1着で次のクラスへ。${v16On(date) ? '' : '1・2戦目で勝てば、L をとばして重賞へ（そのときは5戦目までに重賞で勝てないと L に下がります）。'}</li>
          ${howGraded(false, rulesOn(date))}
          ${v22 ? howLastRace(false, rulesOn(date)) : oldLastRaceJa(date)}${growthLine(date, false)}
        </ul>

        <h2>引退するとき</h2>
        <ul class="guide">
          ${v22 ? howRetire(false, rulesOn(date)) : oldRetireJa(date)}
        </ul>
        <p class="small muted">2026年11月23日までの卵は前の決まり（重賞は4着以下が2回続いたら・衰えきったら〈早熟8・ふつう11・晩成15戦〉引退）。</p>
        <p>引退がかかるレースの前には、黄色の「！」で知らせます。その日のうちに引退しなかったカモは、次の日に引退します。</p>

        <h2>引退したら</h2>
        <ul class="guide">
          <li><b>読み当て</b>: 得意な区間・天気・性格を当てる</li>
          <li><b>引退カード</b>: 今日の卵を育てた全員の中の順位と「ひとこと」、隠れていた得意と性格。卵は一羽ずつちがうので、そのままシェアできます</li>
          <li>引退したカモは、ゴーストとしてほかの人のレースを走り、その結果が届きます</li>
        </ul>

        <h2>カモのひみつ</h2>
        <ul class="guide">
          <li>卵は一羽ずつちがいます。<b>能力の合計は、成長の型が同じならおなじ</b>${when(v19, '（巣の卵の星の分は、少し強い）', '')}</li>
          <li>得意な区間・天気・好物・性格・くせは隠れています。走りと調教の手ごたえから読みます</li>
          <li><b>くせ</b>（赤）: 出遅れぐせ・雨ぎらいなど。そのぶん得意な区間が速い。出遅れぐせは、はじめて勝つ${when(v19, 'と', 'か「ふれあう」で')}直ります</li>
          <li><b>わざ</b>（青）: レースと調教で覚えます${when(v11, '。50種類あり、めったに出ないわざ（黄）や、まぼろしのわざ（橙）も', '')}</li>
          <li>オスは、しっぽの上に巻き毛があります（強さとは関係なし）</li>
        </ul>

        ${v19 ? howNest(false) : oldPrep}

        <h2>もっとくわしく</h2>
        <details class="how-more"><summary>とくべつなエサ</summary>
          <p>効くところが、1つずつちがいます。性格でも反応が変わります。</p>
          <ul class="guide">
            ${specialFoodsJa(v12)}
          </ul>
        </details>
        <details class="how-more"><summary>やる気の動き</summary>
          <ul class="guide">
            <li>勝ち負けのほかにも動きます</li>
            <li>区間で一番速かった・好きな天気で走れた・性格に合った出来事があると、負けても上がる（負けず嫌いの惜しい2着、お調子者が先頭を走った、など）</li>
            <li>まじめなカモは、大負けしても下がらない</li>
          </ul>
        </details>
        <details class="how-more"><summary>出走表の見かた</summary>
          <ul class="guide">
            <li><b>表情</b>: にっこり・半目・足ぶみ・あくびが、今日の調子の手がかり。ただし半分しか顔に出ず、性格でずれる（お調子者はいつもにこにこ、まじめは顔に出ない）</li>
            <li><b>戦績</b>: 「〇戦〇勝」と近走の着順。戦績のよいカモほど人気になる</li>
            <li>未勝利戦では、印と予想オッズは出しません</li>
          </ul>
        </details>
        <details class="how-more"><summary>コースの状態と位置取り</summary>
          <ul class="guide">
            <li>前の晩が雨だと、次の日のコースは「重」か「やや重」（風のあとは、ときどき「やや重」）。陸がぬかるんで遅く、重いカモほど沈み、水は増水して速い。全員おなじです</li>
            <li>スタートしたら枠は関係なし。先行は内へ寄り、差しは外めにかまえる。ゴール前で前がふさがると、外へ持ち出します</li>
            <li>実況と調教のようすに、性格が出ます</li>
          </ul>
        </details>
        ${
          v19
            ? ''
            : `<details class="how-more"><summary>血統（親を選ぶ）</summary>
          <ul class="guide">
            <li>卵を割る前に、自分が育てたカモを親に選べます（父はオス・母はメス。父には種カモも）</li>
            <li>親の得意な区間と天気を受け継ぎやすくなり、何代目かが引退カードに載ります</li>
            <li>強さの合計は全員おなじ。親の得意を知っているほど読みやすい、という差だけです</li>
          </ul>
        </details>`
        }

        <h2>対戦（人のカモと）</h2>
        <ul class="guide">
          <li>今日のカモか、カモ小屋の引退したカモで、人と勝負できます。戦績と順位には入りません</li>
          <li><b>ハンデ戦</b>: 強いカモほど後ろからスタート（未勝利 0m・L 14m・重賞 24m・G1 32m・G1 優勝 36m。いちばん下の段との差だけ下がる）。未勝利のカモでも、G1 優勝のカモに3回に1回ほど勝てます</li>
          <li><b>挑戦状</b>: コースと天気を見て手順を決め、リンクを友だちに送る。受けた人は1対1で挑めます（負けたら手順を変えて3回まで・7日まで）</li>
        </ul>`;
    case 'terms':
      return `
        <p>この規約は、KAMO CUP（以下「本サービス」）を使うときの決まりです。本サービスを使った人は、この規約に同意したものとします。</p>
        <h2>1. 本サービスについて</h2>
        <p>本サービスは、カモを育ててレースを楽しむ、無料のブラウザゲームです。登録なしで遊べます。</p>
        <h2>2. ポイント（pt）について</h2>
        <p>ゲームの中の pt は、遊びの記録です。<b>お金を払って買うことはできず、お金・商品・景品・他のサービスのポイントと交換することもできません。ほかの人に渡すこともできません。</b>
          pt や順位は、運営の判断で直したり、消したりすることがあります。</p>
        <h2>3. 禁止すること</h2>
        <ul class="guide">
          <li>プログラムなどで自動で遊ぶこと、通信を書き換えること、不具合を利用すること</li>
          <li>たくさんの端末や回線を使って、順位や予想の人数を動かすこと</li>
          <li>人を傷つける名前、実在の人や会社の名前、宣伝の名前をカモにつけること</li>
          <li>本サービスや、ほかの人の遊びをじゃますること</li>
          <li>法律や公序良俗に反すること</li>
        </ul>
        <p>これらにあたると運営が判断したときは、記録の取り消しや、利用の制限をすることがあります。</p>
        <h2>4. 公開される情報</h2>
        <p>カモの名前・見た目・戦績・順位は、ほかの人の出走表や毎時の予想レース、シェアのページに表示されることがあります。</p>
        <h2>5. 広告</h2>
        <p>本サービスには、広告が表示されることがあります。広告の中身や、その先のサービスについて、運営は責任を負いません。</p>
        <h2>6. 変更・停止</h2>
        <p>運営は、予告なく本サービスの中身を変えたり、止めたりすることがあります。</p>
        <h2>7. 責任の範囲</h2>
        <p>本サービスは、そのままの状態で提供します。本サービスを使ったこと、使えなかったことで生じた損害について、運営に故意または重大な過失がある場合を除き、運営は責任を負いません。</p>
        <h2>8. 規約の変更</h2>
        <p>この規約は、必要に応じて変えることがあります。変えたときは、このページでお知らせします。</p>
        <h2>9. 準拠法</h2>
        <p>この規約は、日本の法律に従って解釈します。</p>
        <p class="muted">運営: ${who}　／　問い合わせ: ${ask}</p>`;
    case 'privacy':
      return `
        <p>本サービスで扱う情報と、その使い方です。<b>名前・メールアドレス・電話番号などの個人情報は預かりません。</b></p>
        <h2>1. 扱う情報</h2>
        <ul class="guide">
          <li>端末を見分ける番号（クッキー）。ランダムに作った番号で、あなたが誰かは分かりません</li>
          <li>回線のまとまりから作った符号（IP アドレスの一部・ブラウザの種類などをまとめて、元に戻せない形にしたもの）。不正対策だけに使います</li>
          <li>遊んだ記録（カモの名前・見た目・選んだ手順・戦績・順位・毎時の予想レースの予想）</li>
          <li>シェアのリンクから来たとき: どのリンク（引退カード・挑戦状）から来たか。来た人とシェアした人の両方にお礼の pt を入れるためと、同じ人のずるを防ぐためだけに使います</li>
          <li>どこまで遊んだかの人数（画面にさわった・マウスやキーを動かした・卵を割った・2戦目に出た・シェアを押した、など決まった出来事だけを日ごとの人数で数えます。前の日にも来たか、どこから来たか（X・そのほかの SNS・検索・リンク・直接の5つの分け方だけ。来たページのアドレスは残しません）も、日ごとの人数だけを数えます。1人1日1回を見分けるための端末の番号は3日で消します）</li>
          <li>アクセスの記録: ページやデータを取りに来た時刻・アドレス・ブラウザの種類・国、IP アドレスなど。サーバーを置いている Cloudflare の仕組みに7日間だけ残り、不具合の調べと、来た人の数の把握だけに使います</li>
          <li>端末の中だけに保存するもの（音の設定・図鑑の写し）。サーバーには送りません</li>
          <li>発走の通知を受け取ると決めたとき（任意）: ブラウザの会社が発行する通知の送り先（URL）と、表示の言葉。予想したレースの発走を知らせるためだけに使い、「通知をやめる」で消します。届かなくなった送り先も消します</li>
          <li>Google・LINE・X とつないだとき（任意）: そのアカウントの番号（提供元が決めた、あなたを見分ける番号）だけを残します。名前・メールアドレス・写真は残しません（X は、番号を受け取る窓口が名前とユーザー名もいっしょに返しますが、残しません。投稿の権限は求めません）。ほかの端末で同じ記録をよびだすためだけに使います</li>
        </ul>
        <h2>2. 使う目的</h2>
        <p>ゲームの結果を決めて保存するため、順位や「当てたのは〇人」を出すため、不正や荒らしを防ぐため、サービスを良くするための集計（個人を特定しない形）のため。</p>
        <h2>3. ほかの人に渡すこと</h2>
        <p>法律にもとづく場合を除き、ほかの人や会社に渡しません。</p>
        <h2>3-2. 広告について</h2>
        <p>本サービスは、Google などの広告の会社（第三者配信事業者）の広告を表示することがあります。広告の会社は、クッキーを使って、このサイトやほかのサイトにこれまでに来たことをもとに、広告を表示します。Google が広告のクッキーを使うことで、Google と提携先は、このサイトやほかのサイトへの訪問をもとに、広告を出せます。</p>
        <p>見る人に合わせた広告は、<a href="https://adssettings.google.com/" target="_blank" rel="noopener">Google の広告設定</a>で止められます。ほかの広告の会社のクッキーは、<a href="https://www.aboutads.info/" target="_blank" rel="noopener">www.aboutads.info</a> で止められます。広告の会社がクッキーをどう扱うかは、<a href="https://policies.google.com/technologies/ads?hl=ja" target="_blank" rel="noopener">Google の広告に関するポリシー</a>をご覧ください。</p>
        <p>広告は、お金を賭けることとは関係ありません。本サービスの pt は無料で配るもので、売り買い・換金はできません。</p>
        <h2>4. 保存する期間</h2>
        <p>遊んだ記録は、サービスを続けている間保存します。引き継ぎのコードは24時間で消えます。アクセスの記録は7日で消えます。</p>
        <h2>5. 消してほしいとき</h2>
        <p>ブラウザのクッキーを消すと、この端末と記録のつながりはなくなります。サーバーの記録を消してほしいときは、問い合わせ先までご連絡ください。</p>
        <h2>6. 変更</h2>
        <p>この方針は、必要に応じて変えることがあります。変えたときは、このページでお知らせします。</p>
        <p class="muted">運営: ${who}　／　問い合わせ: ${ask}</p>`;
  }
}

/** 英語の版。規約とプライバシーは要約で、日本語の版を正とする。 */
function pageHtmlEn(kind: PageKind, operator: string, contact: string, date: string | undefined): string {
  const [v11, v12] = [v11On(date), v12On(date)];
  const [v16, v19, v22] = [v16On(date), v19On(date), v22On(date)];
  const growth = growthLine(date, true);
  const who = operator || '(to be filled in before launch)';
  const ask = contact || '(to be filled in before launch)';
  switch (kind) {
    case 'stream':
      return `
        <h2>Streaming and videos</h2>
        <p><b>You may stream KAMO CUP or make videos of it without asking.</b></p>
        <ul class="guide">
          <li>Live streams, videos, clips and shorts: OK</li>
          <li>Monetizing them (ads, tips, memberships): OK</li>
          <li>Playing the game's music and sounds: OK</li>
          <li>Retirement card images and screenshots: OK</li>
          <li>A credit ("KAMO CUP" and the URL) is welcome but not required</li>
        </ul>
        <h2>Please don't</h2>
        <ul class="guide"><li>Hurt people with duck names</li><li>Pretend to be the official account or someone else</li><li>Sell goods using the game's art or sounds</li></ul>
        <h2>Play with your viewers</h2>
        <ol class="guide">
          <li>Every duck is different today (ducks of the same growth type have the same total ability). Read your own duck's strengths. The race card (course, weather, race names) is the same for everyone, so you can talk about today's G2</li>
          <li>Paste a challenge link in your chat, and viewers can race you one on one</li>
          <li><b>Viewer races</b>: open a room under "Race a friend" → "Viewer races (for streamers)" and share the code or link. Viewers who join have their ducks race against yours that day (marked "Viewer" in the field), and your duck appears in their races</li>
          <li><b>Viewer picks</b>: viewers in your room can pick how your duck will do in its next race (Win, 2nd-3rd, 4th or lower) for free. The pre-race screen shows the counts, so read them out before you start</li>
          <li>On a wide PC screen the game is shown large automatically. Big comebacks and KAMO CUP wins pop up on screen</li>
        </ol>
        <p>After a duck wins its way out of the maiden races, a short "break" screen with a game tip shows for a few seconds before the next race.</p>
        <h2>Music and sound effects</h2>
        <p>Music: MaouDamashii (https://maou.audio/). Sound effects: Conte de Fees (https://conte-de-fees.com/) and Iwashiro Sounds (https://iwashiro-sounds.work/). You can play them on streams and in videos (but you may not extract and share the sound files themselves).</p>
`;
    case 'how':
      return `
        <p class="how-lead">Raise a duck from the egg that hatches every day at midnight (JST), and aim for a G1 the same day. Each race takes about a minute.</p>
        <h2>Just this to start</h2>
        <ol class="guide how-steps">
          <li><b>Tap the egg</b> to crack it</li>
          <li><b>Name</b> your duck</li>
          <li>${when(v19, '<b>Go!</b> (the first race is one tap)', '<b>Auto race</b> (or pick the race, training and food yourself)')}</li>
        </ol>
        <p>Win to move up a class. Lose too often and it retires.</p>

        ${v19 ? howPlan(true, rulesOn(date)) : oldTipsEn}

        <h2>Moving up</h2>
        <ol class="how-ladder">
          <li>Maiden</li>
          <li>L</li>
          <li>Graded<small>G3/G2</small></li>
          <li>G1</li>
          <li class="cup">KAMO CUP<small>SG</small></li>
        </ol>
        <ul class="guide">
          <li><b>Maiden and L</b>: a win moves you up.${skipEn(v16)}</li>
          ${howGraded(true, rulesOn(date))}
          ${v22 ? howLastRace(true, rulesOn(date)) : oldLastRaceEn(date)}${growth}
        </ul>

        <h2>When a duck retires</h2>
        <ul class="guide">
          ${v22 ? howRetire(true, rulesOn(date)) : oldRetireEn(date)}
        </ul>
        <p class="small muted">Eggs up to Nov 23, 2026 follow the old rules (2 in a row in graded races, and retirement when it fades: early 8, normal 11, late 15 races).</p>
        <p>A yellow "!" warns you before a race that could end its career. A duck that doesn't retire by the end of the day retires the next day.</p>

        <h2>After it retires</h2>
        <ul class="guide">
          <li><b>Guess</b> its best section, favorite weather and personality</li>
          <li><b>Retirement card</b>: your rank among everyone who raised today's egg, plus a short tag. No answers are shown, so share it freely</li>
          <li>Retired ducks keep racing as ghosts in other players' races, and you hear how they did</li>
        </ul>

        <h2>Hidden traits</h2>
        <ul class="guide">
          <li>Every egg is different. <b>Ducks of the same growth type have the same total ability</b>${when(v19, ' (plus a little for nest-egg stars)', '')}</li>
          <li>Best section, weather, favorite food, personality and habits are hidden. Read them from races and training</li>
          <li><b>Habits</b> (red): Slow starter, Hates rain and more. In exchange, the best section is faster. Slow starter goes away after a first win${when(v19, '', ' or bonding')}</li>
          <li><b>Skills</b> (blue): learned through races and training${v11 ? '. There are 50, including rare skills (yellow) and legendary ones (orange)' : ''}</li>
          <li>Males have a curled tail feather (no effect on strength)</li>
        </ul>

        ${v19 ? howNest(true) : oldPrepEn}

        <h2>More details</h2>
        <details class="how-more"><summary>Special food</summary>
          <p>Each one helps in a different way. Personality changes the reaction too.</p>
          <ul class="guide">
            ${specialFoodsEn(v12)}
          </ul>
        </details>
        <details class="how-more"><summary>How motivation moves</summary>
          <ul class="guide">
            <li>It moves with more than wins</li>
            <li>Being fastest on a section, running in its favorite weather, or a moment that suits its personality lifts it even after a loss (a sore loser's close 2nd, a show-off leading, and so on)</li>
            <li>Serious ducks don't lose motivation after a big defeat</li>
          </ul>
        </details>
        <details class="how-more"><summary>Reading the field</summary>
          <ul class="guide">
            <li><b>Looks</b>: smiling, half-closed eyes, stamping, yawning hint at today's condition, but show only about half the time and personality throws them off</li>
            <li><b>Record</b>: "N starts, M wins" and recent finishes. Better records make a duck more popular</li>
            <li>No marks or odds in maiden races</li>
          </ul>
        </details>
        <details class="how-more"><summary>Course condition and positions</summary>
          <ul class="guide">
            <li>If it rained the night before, the next day's course is Heavy or Soft (sometimes Soft after wind). The land gets muddy and slow, heavier ducks sink more, and the high water is faster. The same for everyone</li>
            <li>After the start, lanes no longer matter. Front-runners move to the rail, closers sit wide. A duck boxed in near the finish swings out wide</li>
            <li>Commentary and training reveal its personality</li>
          </ul>
        </details>
        ${
          v19
            ? ''
            : `<details class="how-more"><summary>Bloodline (choosing parents)</summary>
          <ul class="guide">
            <li>Before cracking the egg, you can choose ducks you raised as parents (sire: male, dam: female; champion sires too)</li>
            <li>The egg tends to inherit their best section and weather, and the generation appears on the retirement card</li>
            <li>Total ability stays the same for everyone; knowing the parents only helps you read</li>
          </ul>
        </details>`
        }

        <h2>Versus (other players' ducks)</h2>
        <ul class="guide">
          <li>Race today's duck or a retired duck from your stable against other people. It does not count for your records or ranking</li>
          <li><b>Handicap</b>: stronger ducks start farther back (Maiden 0m, L 14m, Graded 24m, G1 32m, G1 winner 36m, by the gap to the lowest class). A maiden duck still beats a G1 winner about one time in three</li>
          <li><b>Challenge</b>: see the course and weather, pick your plan, and send the link to friends. Each person races it one on one (up to 3 tries if they lose; for 7 days)</li>
        </ul>`;
    case 'terms':
      return `
        <p class="muted">This is an English summary. The Japanese terms prevail.</p>
        <h2>Points (pt)</h2>
        <p><b>pt are only a game record. They cannot be bought, and cannot be exchanged for money, goods, prizes or other points, or given to others.</b></p>
        <h2>Not allowed</h2>
        <ul class="guide"><li>Bots, tampering with traffic, exploiting bugs</li><li>Using many devices or connections to move rankings or pick counts</li><li>Offensive names, real people or companies, or ads as duck names</li><li>Disrupting the service or other players</li></ul>
        <h2>Other</h2>
        <p>Duck names, looks, records and ranks may be shown to others. The service may show ads, may change or stop without notice, and is provided as is.</p>
        <p class="muted">Operator: ${who} / Contact: ${ask}</p>`;
    case 'privacy':
      return `
        <p class="muted">This is an English summary. The Japanese policy prevails.</p>
        <p><b>We do not collect names, email addresses, phone numbers or other personal details.</b></p>
        <h2>What we handle</h2>
        <ul class="guide"><li>A random device ID (cookie)</li><li>A one-way code made from part of your IP address and browser, used only against abuse</li><li>Your game records (duck name, look, choices, results, ranks, picks)</li><li>If you came from a shared link: which link (retirement card or challenge) you came from. Used only to give the welcome pt to you and the person who shared, and to stop abuse</li><li>Daily counts of how far people play (fixed events such as touching the screen or using the mouse or keyboard, hatching an egg, reaching race 2 or pressing share; only the number of people per day is kept; whether you came back from the day before and where you came from are also counted only as daily numbers, in five broad groups: X, other social media, search, links, direct. We do not keep the address of the page you came from. The device ID used to count each person once is deleted after 3 days)</li><li>Settings kept only on your device (sound, a copy of your duck book)</li><li>If you link Google, LINE or X (optional): we keep only that account's ID number. We do not keep your name, email or photo (X returns your name and username together with the ID, but we do not keep them, and we never ask for permission to post). It is used only to load your records on other devices</li></ul>
        <p>If you choose to get race-start notifications (optional), we keep the push address issued by your browser vendor and your display language, only to tell you when a race you picked starts. "Stop notifications" deletes it.</p>
        <p>Access logs (time, page address, browser type, country, IP address and similar) are kept by our hosting provider Cloudflare for 7 days, and used only to fix problems and to see how many people visit.</p>
        <h2>Use and sharing</h2>
        <p>To decide and save results, show ranks and pick counts, prevent abuse, and improve the service with anonymous totals. We do not share data except as required by law.</p>
        <h2>Ads</h2>
        <p>We may show ads from third-party vendors, including Google. These vendors use cookies to serve ads based on your prior visits to this site or other sites. Google's use of advertising cookies enables it and its partners to serve ads based on your visits to this site and/or other sites on the Internet.</p>
        <p>You can opt out of personalized advertising in <a href="https://adssettings.google.com/" target="_blank" rel="noopener">Google Ads Settings</a>, and out of other vendors' cookies at <a href="https://www.aboutads.info/" target="_blank" rel="noopener">www.aboutads.info</a>. See <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener">how Google uses data from sites that use its services</a>.</p>
        <p>Ads have nothing to do with betting money. pt in this game are free; they cannot be bought, sold or cashed out.</p>
        <h2>Deletion</h2>
        <p>Clearing cookies unlinks this device from your records. To delete server records, contact us.</p>
        <p class="muted">Operator: ${who} / Contact: ${ask}</p>`;
  }
}
