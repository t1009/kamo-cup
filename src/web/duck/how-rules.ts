/**
 * 遊び方のページの、クラスの上がり方と引退の説明のうち、版22（D402）で変わったところ。前の決まりの説明（pages.ts）と、その日の卵の版で入れかえる。
 */
import { DARE_RULES, FIELD_RULES, LAST_CUP_RULES, QUALIFY_RULES, rulesFor, SIDE_RULES, TRIES_RULES } from '../../core/duckrules.ts';
import { YOUNG_RACES } from '../../core/duckyoung.ts';

/** 最後の1戦を選べる、いちばん遅い KAMO DERBY の戦目。 */
const DERBY_LAST = String(YOUNG_RACES + 1);
/** 若いカモとして走れる戦数。 */
const YOUNG = String(YOUNG_RACES);

/** レースの距離（版30までと、40m ずつの版31から。D435）。 */
const LENGTHS = {
  old: {
    ja: { length: '距離は、未勝利戦が60mと120m、L・重賞・G1 が120mと180m。', last: 'KAMO DERBY と KAMO CUP は、陸・水・空が80mずつの240m。' },
    en: {
      length: 'Maiden races are 60 m or 120 m. L, graded races and G1s are 120 m or 180 m.',
      last: 'The KAMO DERBY and KAMO CUP are 240 m: 80 m each of land, water and sky,',
    },
  },
  now: {
    ja: {
      length: '距離は、未勝利戦が80mと120m、L・重賞・G1 が120mから240mまで（40m ずつ）。',
      last: 'KAMO DERBY は、陸・水・空が80mずつの240m。KAMO CUP は320m で、3つを走ったあと、はじめの区間をもう一度走ります。',
    },
    en: {
      length: 'Maiden races are 80 m or 120 m. L, graded races and G1s run from 120 m to 240 m, in steps of 40 m.',
      last: 'The KAMO DERBY is 240 m: 80 m each of land, water and sky. The KAMO CUP is 320 m: all three, then the first one again,',
    },
  },
} as const;

/** 羽数の文と、KAMO CUP の空いた枠を埋めるカモ（版31まで・版32から。名物のカモは9羽なので、12羽では CPU も入る）。 */
const SIZES = {
  old: {
    ja: '重賞と G1 は8羽立て、KAMO DERBY と KAMO CUP は10羽立て。',
    en: 'Graded races and G1s run 8 ducks; the KAMO DERBY and KAMO CUP run 10.',
    fillJa: '名物のカモ',
    fillEn: 'house ducks',
  },
  now: {
    ja: 'G3 は8羽立て、G2 と G1 は10羽立て、KAMO DERBY と KAMO CUP は12羽立て。',
    en: 'G3s run 8 ducks, G2s and G1s 10, and the KAMO DERBY and KAMO CUP 12.',
    fillJa: '名物のカモ（足りなければ CPU）',
    fillEn: 'house ducks (then CPU ducks)',
  },
} as const;

const LAST_RACE_JA = `<li><b>G1</b>: 勝つと、最後の1戦の出走権。<b>${YOUNG}戦目までに勝てば KAMO DERBY</b>、そのあとは <b>KAMO CUP</b>。どちらも走ったら引退です。出るかはレースの前に選べて、KAMO DERBY に${DERBY_LAST}戦目までに出なければ、KAMO CUP の出走権に変わります（出る前に引退が決まると、出られません）。早熟は KAMO DERBY、晩成は KAMO CUP がねらいやすいです。</li>
          <li>@SIZE@人のカモが足りない枠は、KAMO DERBY は若い CPU のカモ（1羽はとても強い）、KAMO CUP は@FILL@が埋めます。</li>
          <li>@LENGTH@陸・水・空のうち2つを走るコースと、<b>1つだけのコース</b>（陸だけ・水だけ・空だけ）があります。@LAST@苦手な区間もためされます。</li>`;
const LAST_RACE_EN = `<li><b>G1</b>: a win earns a spot in one last race: the <b>KAMO DERBY if you win by race ${YOUNG}</b>, or the <b>KAMO CUP</b> after that. Your duck retires after either one. You choose before each race whether to enter; a KAMO DERBY spot not used by race ${DERBY_LAST} turns into a KAMO CUP spot (if it has to retire first, it misses both). The Derby suits early bloomers, the Cup late bloomers.</li>
          <li>@SIZE@ Empty seats are filled by young CPU ducks in the Derby (one is very strong) and by @FILL@ in the Cup.</li>
          <li>@LENGTH@ Courses use two of land, water and sky, or <b>just one</b>. @LAST@ so its weak section is tested too.</li>`;
/** G1 と、そのあとの最後の1戦・頭数・距離の行（HTML）。 */
export function howLastRace(en: boolean, rules: number): string {
  const lang = en ? 'en' : 'ja';
  const { length, last } = (rules >= SIDE_RULES ? LENGTHS.now : LENGTHS.old)[lang];
  const sizes = rules >= FIELD_RULES ? SIZES.now : SIZES.old;
  return (en ? LAST_RACE_EN : LAST_RACE_JA)
    .replace('@SIZE@', sizes[lang])
    .replace('@FILL@', en ? sizes.fillEn : sizes.fillJa)
    .replace('@LENGTH@', length)
    .replace('@LAST@', last);
}

const RETIRE_JA = `<li>未勝利戦で勝てないまま、7〜9戦走った（早熟7・ふつう8・晩成9）</li>
          <li><b>6着以下が2回続いた</b>（未勝利を抜けたあと。どのカモも同じ）</li>
          <li><b>4着以下が3回続いた</b>（いちばん強い時期を過ぎてから。早熟は7戦目、ふつうは11戦目、晩成は15戦目から数えます。上のクラスに上がると数え直し@STREAK@）@DARE@</li>@TRIES@
          <li>1日に20戦走った@LAST@</li>
          <li>KAMO DERBY か KAMO CUP を走った</li>`;
const RETIRE_EN = `<li>No win in 7 to 9 maiden races (early 7, normal 8, late 9)</li>
          <li><b>6th or worse 2 times in a row</b> (once out of maiden class; the same for every duck)</li>
          <li><b>4th or worse 3 times in a row</b>, once past its best (counted from race 7 for early bloomers, 11 for normal ducks, 15 for late bloomers; the count resets when it moves up@STREAK@)@DARE@</li>@TRIES@
          <li>It ran 20 races in a day@LAST@</li>
          <li>It ran the KAMO DERBY or KAMO CUP</li>`;
/** 20戦目で G1 を勝ったときの、1戦の足し前（版30から。D432）。 */
const LAST_CUP_JA = '（20戦目で G1 を勝ったら、もう1戦、KAMO CUP だけ走れます）';
const LAST_CUP_EN = ' (winning a G1 in race 20 earns one more race: the KAMO CUP)';
/** G1 に挑める回数の決まり（版34から。D455）。 */
const TRIES = {
  ja: { streak: '。G1 のクラスでは数えない', line: '<li><b>G1 に3回挑んで、一度も勝てなかった</b></li>' },
  en: { streak: '; not counted in G1 class', line: '<li><b>It ran 3 G1s without a win</b> (3 tries per duck)</li>' },
} as const;
/** 挑んだ負けを数えない決まり（版35から。D458）。 */
const DARE = {
  ja: '。<b>格上と G1 に挑んだ負けは、どちらにも数えません</b>',
  en: '. <b>Losses in "Aim higher" races and G1s do not count</b> towards either',
} as const;
/** その日の決まりの、引退するときの一覧（HTML）。 */
export function howRetire(en: boolean, rules: number): string {
  const last = en ? LAST_CUP_EN : LAST_CUP_JA;
  const lang = en ? 'en' : 'ja';
  const tries = rules >= TRIES_RULES ? TRIES[lang] : { streak: '', line: '' };
  return (en ? RETIRE_EN : RETIRE_JA)
    .replace('@LAST@', rules >= LAST_CUP_RULES ? last : '')
    .replace('@STREAK@', tries.streak)
    .replace('@TRIES@', tries.line)
    .replace('@DARE@', rules >= DARE_RULES ? DARE[lang] : '');
}

/** 重賞の行（版23までは賞金をためる。版24からは着順。D410）。 */
const GRADED = {
  old: {
    ja: '<li><b>重賞</b>: G3 か G2 を選ぶ。賞金（G3 の1着で2・G2 の1着で3・2着で1）が3たまると G1 へ。G2 を勝てばすぐ G1。</li>',
    en: '<li><b>Graded</b>: pick a G3 or G2. Earnings (G3 win 2, G2 win 3, 2nd place 1): at 3 you enter the G1. A G2 win gets you there at once.</li>',
  },
  now: {
    ja: '<li><b>重賞</b>: G3 が2つと G2 が1つから選ぶ。<b>G3 で1着か、G2 で2着まで</b>に入ると G1 へ。そのあとは、いつも G2・G3・G1 の3つから選べます。</li>',
    en: '<li><b>Graded</b>: pick from two G3s and a G2. To reach G1 class, <b>win a G3 or finish in the top 2 of a G2</b>. From then on you always pick from a G2, a G3 and a G1.</li>',
  },
} as const;
/** G1 を勝ったあとの行（版24から。D411）。 */
const G1_RUN = {
  ja: '<li><b>G1 の連勝</b>: G1 を勝ったあとも、最後の1戦に出るか引退が決まるまで、続けて走れます。2連勝・3連勝をねらうか、強いうちに最後の1戦へ行くかを選べます。</li>',
  en: '<li><b>G1 win streaks</b>: after a G1 win your duck can keep racing until it enters its last race or has to retire. Go for two or three G1s in a row, or take the last race while it is still strong.</li>',
} as const;
/** 版34から（D455）の、G1 に挑める回数とコースの行。 */
const G1_TRIES_LINE = {
  ja: '<li><b>G1 に挑めるのは、1羽で3回まで</b>: コースは挑むたびに変わり、次のコースは挑むまで変わりません。いつ挑むかは自分で決めます。勝ったあとも、残りの回数で連勝をねらうか、強いうちに最後の1戦へ行くかを選べます。3回挑み終えたら、勝ったカモには最後の1戦だけが残ります。</li>',
  en: '<li><b>Each duck gets 3 G1 tries</b>: the course changes after each try, and your next one stays the same until you run it, so you decide when to go. After a win, use the tries left to go for a streak, or take the last race while your duck is still strong. When the tries are used up, a G1 winner has only its last race left.</li>',
} as const;
/**
 * 重賞の行と、G1 の連勝の行（HTML）。
 * @param rules その日の卵の決まりの版
 */
export function howGraded(en: boolean, rules: number): string {
  const lang = en ? 'en' : 'ja';
  const run = rules >= TRIES_RULES ? G1_TRIES_LINE : G1_RUN;
  return rules >= QUALIFY_RULES ? `${GRADED.now[lang]}${run[lang]}` : GRADED.old[lang];
}

/** 卵の画面の「遊び方とコツ」の、はじめの文（日本語。画面が tr で訳す。版23までと、版24から）。 */
const EGG_INTRO = {
  old: '毎日新しい卵。その日のうちに続けて走る。未勝利戦で勝つと上のクラスへ。重賞（G3・G2）で賞金をためると G1。G1 を勝つと最後の大一番（KAMO DERBY か KAMO CUP）へ。未勝利は7〜9戦（成長の型で変わる）で勝てないと引退。そのあとは、大きな負けが続くと引退。引退のあと、読み当てと引退カード。',
  now: '毎日新しい卵。その日のうちに続けて走る。未勝利戦で勝つと上のクラスへ。G3 で1着か、G2 で2着までに入ると G1 へ。G1 を勝つと最後の大一番（KAMO DERBY か KAMO CUP）へ。未勝利は7〜9戦（成長の型で変わる）で勝てないと引退。そのあとは、大きな負けが続くと引退。引退のあと、読み当てと引退カード。',
} as const;
/** その日の卵の、はじめの文。 */
export const eggIntro = (date: string): string => (rulesFor(date) >= QUALIFY_RULES ? EGG_INTRO.now : EGG_INTRO.old);
