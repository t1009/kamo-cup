/**
 * 読み当ての途中の保存（D461）: 1問ごとに答えが出るので、答えを見てから画面を離れると、はじめからやり直したり、自分でさせた引退を取り消して、得意を知ったまま走り続けたりできた。
 * 答えるたびに端末に覚えておき、もどってきたら次の問いから続ける。
 * 記録を送ったあとも消さない（送った返事とすれちがいに画面へもどった人が、はじめからやり直さないように）。昨日のカモの途中が今日のカモで消えないように、何羽か覚える。
 */
import { validQuiz, type QuizAnswer } from '../../core/duckturn.ts';
import { recall, remember } from './store.ts';

/** 途中の読み当て: 自分で引退させたか・答えたもの（区間・天気・性格の順）。 */
export interface KeptQuiz {
  retire: boolean;
  picked: readonly string[];
}
/** どのカモの読み当てか（卵の日付・何羽目か・名前・着順）。 */
interface QuizDuck {
  date: string;
  eggNo: number;
  name: string;
  races: readonly { place: number }[];
}

/** 端末に覚える場所の名前。 */
const KEPT_KEY = 'kamo_quiz';
/** 覚えておくカモの数（新しいものから）。 */
const KEPT_MAX = 3;
/** 問いの数。 */
const QUESTIONS = 3;

/** そのカモの目印。 */
const duckId = ({ date, eggNo, name, races }: QuizDuck): string => [date, eggNo, name, races.map(({ place }) => place).join('-')].join('/');

/** 答えたものを、送る形にする（3つそろっていなければ null）。 */
export function quizOf(picked: readonly string[]): QuizAnswer | null {
  const quiz: unknown = { section: picked[0], weather: picked[1], trait: picked[2] };
  return validQuiz(quiz) ? quiz : null;
}

/** 覚えていたものが、読み当ての途中の形か（まだの問いは、正しい答えで埋めて確かめる）。 */
function isPicked(picked: unknown): picked is string[] {
  if (!Array.isArray(picked) || picked.length === 0 || picked.length > QUESTIONS) return false;
  const [section, weather = 'hare', trait = 'majime'] = picked as unknown[];
  return validQuiz({ section, weather, trait });
}

/** 端末に覚えているもの（古い順。壊れていれば空）。 */
function keptList(): Record<string, unknown>[] {
  try {
    const list = JSON.parse(recall(KEPT_KEY) ?? '[]') as unknown;
    return Array.isArray(list) ? list.filter((kept): kept is Record<string, unknown> => typeof kept === 'object' && kept !== null) : [];
  } catch {
    return [];
  }
}

/** 答えるたびに、端末に覚える。 */
export function keepQuiz(duck: QuizDuck, { retire, picked }: KeptQuiz): void {
  const id = duckId(duck);
  const others = keptList().filter((kept) => kept.duck !== id);
  remember(KEPT_KEY, JSON.stringify([...others, { duck: id, retire, picked }].slice(-KEPT_MAX)));
}

/** そのカモの、途中の読み当て（なければ・壊れていれば null）。 */
export function keptQuiz(duck: QuizDuck): KeptQuiz | null {
  const id = duckId(duck);
  const kept = keptList().find((one) => one.duck === id);
  return kept && isPicked(kept.picked) ? { retire: kept.retire === true, picked: kept.picked } : null;
}
