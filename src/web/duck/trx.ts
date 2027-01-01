/**
 * コア（src/core/）が作る日本語の文を、英語の画面で訳す（R7）。コアはサーバーとも共用なので、文はコアでは変えない。
 * まず辞書（strings-en.ts）にそのまま同じ文があるかを見て、なければ型（下の PATTERNS）に合わせて組み立て直す。
 * どれにも合わなければ、日本語のまま出す（tests/i18n.test.ts で、出うる文を一通り確かめる）。
 */
import { TALK_MY_WIN } from '../../core/ducktalk.ts';
import { EN } from './strings-en.ts';
import { lang } from './i18n.ts';
import { CAST_PATTERNS } from './trx-cast.ts';
import { STORY_PATTERNS } from './trx-story.ts';
import { ordinal, who } from './trx-words.ts';

/** 名前（区間・天気・エサなど）を英語に。 */
const L = (x: string): string => EN[x] ?? x;

/** 空のようす（天気の名前から）。 */
const SKY: Record<string, string> = { 晴れ: 'Sunny skies', 雨: 'Rain', 風: 'Wind' };

/** 文の型と、英語の組み立て方。上から順に試す。 */
const PATTERNS: [RegExp, (m: RegExpExecArray) => string][] = [
  ...CAST_PATTERNS,
  ...STORY_PATTERNS,
  [/^(KAMO [A-Z]+) を走ったので、これで引退です$/, (m) => `The ${m[1]!} was its last race. Time to retire.`],
  // 引退のひとこと（retireNote）の、戦数・回数が変わる文（未勝利戦は成長の型で7〜9戦。重賞を勝ったカモの6着以下の続きは 12/17 の卵から2回。D379）
  [/^未勝利戦を(\d+)戦で勝てなかったので、このレースで引退です$/, (m) => `No win in ${m[1]!} maiden races, so this was its last race`],
  [/^(\d+)戦で1勝もできなかったので、このレースで引退です$/, (m) => `No win in ${m[1]!} races, so this was its last race`],
  [
    /^重賞を勝ったカモが6着以下を(\d+)回続けたので、このレースで引退です$/,
    (m) => `A graded-race winner finishing 6th or worse ${m[1]!} times in a row retires. This was the last race.`,
  ],
  // G1 に挑める回数（版34。D455）
  [/^G1 に(\d)回挑んで勝てなかったので、このレースで引退です$/, (m) => `No win in ${m[1]!} G1 tries, so this was its last race`],
  // だれでも同じ引退の決まり（版22。D402）
  [/^(\d)着以下が(\d)回続いたので、このレースで引退です$/, (m) => `${ordinal(Number(m[1]))} or worse ${m[2]!} times in a row, so this was its last race`],
  // 作戦を忘れて、性格に合う作戦で走った（版11。D375。実況とふりかえり）
  [/^作戦（(.+?)）を忘れて、(.+?)で走っている$/, (m) => `forgot the plan (${L(m[1]!)}) and is running as ${L(m[2]!)}`],
  [
    /^作戦（(.+?)）を忘れて、(.+?)で走った（賢さと性格の手がかり）$/,
    (m) => `Forgot the plan (${L(m[1]!)}) and ran as ${L(m[2]!)} (a clue to its smarts and personality)`,
  ],
  // 作戦の目安（前に行くカモが3羽以上。D234）
  [
    /^前に行くカモが(\d+)羽。ペースが速くなって前がばてそうなので、「追い込み」が届きそう$/,
    (m) => `${m[1]} front-runners. The pace will be fast and they will tire, so Late charge should get there`,
  ],
  // 実況
  [/^KAMO CUP (\d+)組 優勝$/, (m) => `KAMO CUP Group ${m[1]} champion`],
  [/^前走 (\d+)着・(.+?)の区間(\d+)番$/, (m) => `Last race: ${ordinal(Number(m[1]))}, ${ordinal(Number(m[3]))} on ${L(m[2]!).toLowerCase()}`],
  [/^前走 (\d+)着$/, (m) => `Last race: ${ordinal(Number(m[1]))}`],
  [
    /^(.+?)、天気は(.+?)。(\d+)羽そろって、よーい……スタート！$/,
    (m) =>
      `${L(m[1]!)}, ${L(m[2]!).toLowerCase()}. ${['', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten'][Number(m[3])] ?? m[3]} ducks at the line… and they're off!`,
  ],
  [/^(\d+)番 (.+?)、前がふさがって、外へ持ち出した！$/, (m) => `${who(m[1]!, m[2]!)} is boxed in and swings out wide!`],
  [/^(\d+)番 (.+?)、ラチ沿いの内につけた$/, (m) => `${who(m[1]!, m[2]!)} tucks in along the rail`],
  // めったに出ないわざが効いたとき（D372）
  [/^(\d+)番 (.+?)、わざ「(.+?)」！$/, (m) => `${who(m[1]!, m[2]!)} uses ${L(m[3]!)}!`],
  [/^コースは(良|やや重|重)。(.+)している$/, (m) => `The course is ${L(m[1]!).toLowerCase()}: ${L(m[2]!)}`],
  [/^pt が足りません（(.+?)は (\d+)pt）$/, (m) => `Not enough pt (${L(m[1]!)} costs ${m[2]}pt)`],
  [/^ハンデ戦。いちばん後ろは (\d+)番 (.+?)（(\d+)m 後ろから）$/, (m) => `Handicap race: ${who(m[1]!, m[2]!)} starts furthest back (${m[3]}m)`],
  [/^(\d+)番 (.+?)が先頭に立った！$/, (m) => `${who(m[1]!, m[2]!)} takes the lead!`],
  [/^(\d+)番 (.+?)が先頭をうばった！$/, (m) => `${who(m[1]!, m[2]!)} grabs the lead!`],
  [/^先頭は(\d+)番 (.+?)に替わった！$/, (m) => `${who(m[1]!, m[2]!)} is the new leader!`],
  [/^(.+?)は(晴れ|雨|風)。(\d+)羽がいっせいにスタート！$/, (m) => `${L(m[1]!)}, ${L(m[2]!).toLowerCase()}. ${m[3]} ducks are off together!`],
  [/^(晴れ|雨|風)の(.+)。(\d+)羽のゲートが開いた！$/, (m) => `${SKY[m[1]!]!} over the ${L(m[2]!)}. The gates open for ${m[3]} ducks!`],
  [
    /^(\d+)番 (.+?)、(陸|水|空)で本領発揮！ うしろから追い上げる！$/,
    (m) => `${who(m[1]!, m[2]!)} shows its true form on ${L(m[3]!).toLowerCase()}! Closing from behind!`,
  ],
  [
    /^(\d+)番 (.+?)、(陸|水|空)でごぼう抜き！ (\d+)羽かわした。(陸|水|空)が得意？$/,
    (m) => `${who(m[1]!, m[2]!)} storms through on ${L(m[3]!).toLowerCase()}, passing ${m[4]}! Strong there?`,
  ],
  [
    /^(\d+)番 (.+?)、(陸|水|空)に入って見ちがえる動き！ (\d+)羽抜いた$/,
    (m) => `${who(m[1]!, m[2]!)} looks transformed on ${L(m[3]!).toLowerCase()}! Passes ${m[4]}`,
  ],
  [/^(\d+)番 (.+?)、(陸|水|空)で伸びない……苦手なのかな$/, (m) => `${who(m[1]!, m[2]!)} can't pick up on ${L(m[3]!).toLowerCase()}… a weak spot?`],
  [/^(\d+)番 (.+?)、(陸|水|空)でつらそう。どんどん下がる……$/, (m) => `${who(m[1]!, m[2]!)} is struggling on ${L(m[3]!).toLowerCase()}, dropping back…`],
  [
    /^(\d+)番 (.+?)、得意の(陸|水|空)で、うしろから追い上げてきた！$/,
    (m) => `${who(m[1]!, m[2]!)} surges from behind on its strong ${L(m[3]!).toLowerCase()}!`,
  ],
  [/^(\d+)番 (.+?)、うしろから追い上げてきた！$/, (m) => `${who(m[1]!, m[2]!)} surges from behind!`],
  [/^(\d+)番 (.+?)、外から一気に差してきた！$/, (m) => `${who(m[1]!, m[2]!)} sweeps past on the outside!`],
  [/^先頭が(.+)$/, (m) => `The leader ${toEnglish(m[1]!)}`],
  [/^突風！ (\d+)番 (.+?)、(.+)$/, (m) => `Gust! ${who(m[1]!, m[2]!)} ${toEnglish(m[3]!)}`],
  [
    /^(\d+)番 (.+?)、(.+?)で(\d+)羽抜いた！ (.+?)が得意なのかも$/,
    (m) => `${who(m[1]!, m[2]!)} passes ${m[4]} on ${L(m[3]!).toLowerCase()}! Maybe strong there`,
  ],
  [/^(\d+)番 (.+?)、(.+?)でずるずる後退……$/, (m) => `${who(m[1]!, m[2]!)} is fading on ${L(m[3]!).toLowerCase()}…`],
  [/^(\d+)番 (.+?)、(.+)$/, (m) => `${who(m[1]!, m[2]!)} ${toEnglish(m[3]!)}`],
  // 調教の手ごたえ
  [/^(.+)の動きがいい！ 体が軽そう$/, (m) => `Great moves on ${L(m[1]!).toLowerCase()}! Light on its feet`],
  [/^(.+)はまずまずの手ごたえ$/, (m) => `Decent feel on ${L(m[1]!).toLowerCase()}`],
  [/^(.+)は、いまひとつ……$/, (m) => `${L(m[1]!)} feels so-so…`],
  // エサ
  [/^また(.+?)？ ぷいっとそっぽを向いた……$/, (m) => `${L(m[1]!)} again? It turns away in a huff…`],
  [/^(.+?)をぺろり！ 何でもよく食べる$/, (m) => `Gobbled the ${L(m[1]!).toLowerCase()}! Eats anything`],
  [/^(.+?)が大好物みたい！$/, (m) => `Loves ${L(m[1]!).toLowerCase()}!`],
  // きらいなエサ（版5。D277）
  [/^(.+?)は口に合わないみたい……$/, (m) => `It does not seem to like ${L(m[1]!).toLowerCase()}…`],
  [/^(.+?)をもぐもぐ$/, (m) => `Munching ${L(m[1]!).toLowerCase()}`],
  // 読みメモ
  [/^(\d+)戦目の調教の手ごたえ (.)$/, (m) => `Race ${m[1]}: training feel ${m[2]}`],
  [/^(\d+)戦目、好物に大喜び（弱い手がかり）$/, (m) => `Race ${m[1]}: loved its food (weak clue)`],
  [
    /^(\d+)戦目の前、([陸水空])が苦手と(分かった|分かり、鍛えた)$/,
    (m) => `Before race ${m[1]}: found out it is weak on ${L(m[2]!).toLowerCase()}${m[3] === '分かった' ? '' : ', and trained it'}`,
  ],
  [
    /^(\d+)戦目、(.+?)の区間は(\d+)羽中(\d+)番目(（調教した区間）)?$/,
    (m) => `Race ${m[1]}: ${ordinal(Number(m[4]))} of ${m[3]} on ${L(m[2]!).toLowerCase()}${m[5] ? ' (trained section)' : ''}`,
  ],
  // レースの合いそう度の理由
  [
    /^いちばん長いのは(.+?)（メモ (.)）、(.+?)（メモ (.)）$/,
    (m) => `Longest: ${L(m[1]!).toLowerCase()} (note ${m[2]}), ${L(m[3]!).toLowerCase()} (note ${m[4]})`,
  ],
  [
    /^(.+?)（メモ (.)）と(.+?)（メモ (.)）が同じ長さ、(.+?)（メモ (.)）$/,
    (m) => `Equal: ${L(m[1]!).toLowerCase()} (note ${m[2]}) and ${L(m[3]!).toLowerCase()} (note ${m[4]}), ${L(m[5]!).toLowerCase()} (note ${m[6]})`,
  ],
  [/^3つの区間が同じ長さ、(.+?)（メモ (.)）$/, (m) => `All sections equal, ${L(m[1]!).toLowerCase()} (note ${m[2]})`],
  // 結果の画面の決め手の1行（D315。「。」で分けて1つずつ訳す）
  [/^決め手は(陸|水|空)の区間（(\d+)位）$/, (m) => `Key: ${L(m[1]!)} (${ordinal(Number(m[2]))})`],
  // 苦手な区間で遅れる（版9。D331。名前のあとの部分）
  [/^(陸|水|空)でもたついている……$/, (m) => `is struggling in the ${L(m[1]!).toLowerCase()}...`],
  // 負けたレース（D330）
  [/^よかったのは(陸|水|空)の区間（(\d+)位）$/, (m) => `Best: ${L(m[1]!)} (${ordinal(Number(m[2]))})`],
  [/^(走りこみ|泳ぎこみ|飛びこみ)が効いた$/, (m) => `${L(m[1]!)} paid off`],
  [/^足りなかったのは(陸|水|空)の区間（(\d+)位）$/, (m) => `Weak spot: ${L(m[1]!)} (${ordinal(Number(m[2]))})`],
  // ふりかえり
  [
    /^区間の順位：(.+)（(\d+)羽中）$/,
    (m) =>
      `Section ranks: ${m[1]!
        .split('・')
        .map((p) => {
          const [lab = '', no = ''] = p.split(' ');
          return `${L(lab)} ${ordinal(Number(no.replace('位', '')))}`;
        })
        .join(', ')} (of ${m[2]})`,
  ],
  [
    /^調教した(.+?)は(\d+)m。いちばん長い(.+?)を調教すると、もっと効いたかも$/,
    (m) => `You trained ${L(m[1]!).toLowerCase()} (${m[2]}m). Training ${L(m[3]!).toLowerCase()}, the longest, may help more`,
  ],
  // 作戦の目安
  [
    /^ほかに先行が(\d+)羽。前で競り合ってばてそうなので、「差し」が届きそう$/,
    (m) => `${m[1]} other front-runners. They will fight and fade, so a closer should get there`,
  ],
  [
    /^前に行くカモが(d+)羽。ペースが速くなって前がばてそうなので、「追い込み」が届きそう$/,
    (m) => `${m[1]} front-runners. The pace will be fast and they will fade, so a late charge should get there`,
  ],
  // 答え合わせ
  [/^実は(.+?)の日が得意でした$/, (m) => `It actually loved ${L(m[1]!).toLowerCase()} days`],
  [/^実は(.+?)が得意でした$/, (m) => `It was actually strong on ${L(m[1]!).toLowerCase()}`],
  [/^(.+?)は苦手でした$/, (m) => `It was weak on ${L(m[1]!).toLowerCase()}`],
  [/^性格は(.+)でした$/, (m) => `Personality: ${m[1]!.split('・').map(L).join(' & ')}`],
  // 見出し
  [/^(.+)で敗退$/, (m) => `Out in the ${L(m[1]!).toLowerCase()}`],
  [/^(.+)で引退$/, (m) => `Retired in the ${L(m[1]!).toLowerCase()}`],
  [/^(L|重賞)まで$/, (m) => `Reached ${m[1] === '重賞' ? 'graded races' : m[1]}`],
  [/^(G3|G2) 勝ち$/, (m) => `${m[1]} winner`],
  [/^G1 優勝$/, () => 'G1 champion'],
  [/^(\d)戦で頂点$/, (m) => `Champion in ${m[1]} races`],
  [/^デビュー(\d)連勝$/, (m) => `${m[1]} wins from debut`],
  [/^(\d)連勝$/, (m) => `${m[1]} wins in a row`],
  [/^最終戦で(L|重賞|G1)へ$/, (m) => `Up to ${m[1] === '重賞' ? 'graded' : m[1]} in the last race`],
  [/^G1 (\d+)着$/, (m) => `G1, ${ordinal(Number(m[1]))}`],
  [/^(KAMO CUP|KAMO DERBY) (\d+)着$/, (m) => `${m[1]!}, ${ordinal(Number(m[2]))}`],
  [/^(G1|KAMO CUP|KAMO DERBY) 出走$/, (m) => `Ran in the ${m[1]!}`],
  [/^KAMO DERBY 優勝$/, () => 'KAMO DERBY champion'],
  [/^決勝 (\d+)着$/, (m) => `Final: ${ordinal(Number(m[1]))}`],
  // 名前のエラー
  [/^「(.+)」はカードに描けない文字です$/, (m) => `"${m[1]}" cannot be drawn on the card`],
];

/** コアの文を今の言語にする。 */
export function trx(s: string): string {
  return lang === 'en' ? toEnglish(s) : s;
}

/** 自分のカモが勝ったときの、行のはじまり。 */
const MY_WIN = TALK_MY_WIN('');

/** コアの文を英語にする（言語の設定によらない。テストでも使う）。 */
export function toEnglish(s: string): string {
  const exact = EN[s];
  if (exact !== undefined) return exact;
  // 自分のカモが勝ったときの、ゴールの行（TALK_MY_WIN）
  if (s.startsWith(MY_WIN)) return `Yes! ${toEnglish(s.slice(MY_WIN.length))}`;
  for (const [re, f] of PATTERNS) {
    const m = re.exec(s);
    if (m) return f(m);
  }
  return s;
}
