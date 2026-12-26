/**
 * 遊び方のページの、クラスの上がり方と引退の説明のうち、版22（D402）で変わったところ。前の決まりの説明（pages.ts）と、その日の卵の版で入れかえる。
 */
import { YOUNG_RACES } from '../../core/duckyoung.ts';

/** 最後の1戦を選べる、いちばん遅い KAMO DERBY の戦目。 */
const DERBY_LAST = String(YOUNG_RACES + 1);
/** 若いカモとして走れる戦数。 */
const YOUNG = String(YOUNG_RACES);

const LAST_RACE_JA = `<li><b>G1</b>: 勝つと、最後の1戦の出走権。<b>${YOUNG}戦目までに勝てば KAMO DERBY</b>、そのあとは <b>KAMO CUP</b>。どちらも走ったら引退です。出るかはレースの前に選べて、KAMO DERBY に${DERBY_LAST}戦目までに出なければ、KAMO CUP の出走権に変わります（出る前に引退が決まると、出られません）。早熟は KAMO DERBY、晩成は KAMO CUP がねらいやすいです。</li>
          <li>重賞と G1 は8羽立て、KAMO DERBY と KAMO CUP は10羽立て。人のカモが足りない枠は、KAMO DERBY は若い CPU のカモ（1羽はとても強い）、KAMO CUP は名物のカモが埋めます。</li>
          <li>距離は、未勝利戦が60mと120m、L・重賞・G1 が120mと180m。陸・水・空のうち2つを走るコースと、<b>1つだけのコース</b>（陸だけ・水だけ・空だけ）があります。KAMO DERBY と KAMO CUP は、陸・水・空が80mずつの240m。苦手な区間もためされます。</li>`;
const LAST_RACE_EN = `<li><b>G1</b>: a win earns a spot in one last race: the <b>KAMO DERBY if you win by race ${YOUNG}</b>, or the <b>KAMO CUP</b> after that. Your duck retires after either one. You choose before each race whether to enter; a KAMO DERBY spot not used by race ${DERBY_LAST} turns into a KAMO CUP spot (if it has to retire first, it misses both). The Derby suits early bloomers, the Cup late bloomers.</li>
          <li>Graded races and G1s run 8 ducks; the KAMO DERBY and KAMO CUP run 10. Empty seats are filled by young CPU ducks in the Derby (one is very strong) and by house ducks in the Cup.</li>
          <li>Maiden races are 60 m or 120 m. L, graded races and G1s are 120 m or 180 m. Courses use two of land, water and sky, or <b>just one</b>. The KAMO DERBY and KAMO CUP are 240 m: 80 m each of land, water and sky, so its weak section is tested too.</li>`;
/** G1 と、そのあとの最後の1戦・頭数・距離の行（HTML）。 */
export const howLastRace = (en: boolean): string => (en ? LAST_RACE_EN : LAST_RACE_JA);

const RETIRE_JA = `<li>未勝利戦で勝てないまま、7〜9戦走った（早熟7・ふつう8・晩成9）</li>
          <li><b>6着以下が2回続いた</b>（未勝利を抜けたあと。どのカモも同じ）</li>
          <li><b>4着以下が3回続いた</b>（いちばん強い時期を過ぎてから。早熟は7戦目、ふつうは11戦目、晩成は15戦目から数えます。上のクラスに上がると数え直し）</li>
          <li>1日に20戦走った</li>
          <li>KAMO DERBY か KAMO CUP を走った</li>`;
const RETIRE_EN = `<li>No win in 7 to 9 maiden races (early 7, normal 8, late 9)</li>
          <li><b>6th or worse 2 times in a row</b> (once out of maiden class; the same for every duck)</li>
          <li><b>4th or worse 3 times in a row</b>, once past its best (counted from race 7 for early bloomers, 11 for normal ducks, 15 for late bloomers; the count resets when it moves up)</li>
          <li>It ran 20 races in a day</li>
          <li>It ran the KAMO DERBY or KAMO CUP</li>`;
/** 引退するときの一覧（HTML）。 */
export const howRetire = (en: boolean): string => (en ? RETIRE_EN : RETIRE_JA);
