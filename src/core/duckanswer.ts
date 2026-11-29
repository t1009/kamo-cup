/**
 * 引退カードに載せる答え（D355。持ち主の「答えも載せる」）: 隠れていた得意な区間・得意な天気・性格の言葉。
 * 答え合わせの画面（src/web/duck/main.ts の runEnding）と、引退カード（画面とサーバーの OGP）で、同じ求め方を使う。
 * 前は「全員おなじ卵」だったので答えを伏せていたが、D123 から卵は一羽ずつちがい、自分の答えはほかの人のネタばれにならない。
 */
import { QUIRK_NAME, SECTIONS, SECTION_LABEL, WEATHER_LABEL, type Ability } from './duckrace.ts';

/** 答えの言葉（日本語。英語は呼ぶ側が訳す）。sections は得意な区間（いちばん高い区間。同じ高さならどれも）、weather は得意な天気、nature は性格（2つあれば2つ）。 */
export interface AnswerWords {
  sections: string[];
  weather: string;
  nature: string[];
}

/** カモの能力から、答えの言葉を出す。 */
export function answerWords(a: Pick<Ability, 'run' | 'swim' | 'fly' | 'weather' | 'quirk' | 'quirk2'>): AnswerWords {
  const top = Math.max(...SECTIONS.map((s) => a[s]));
  return {
    sections: SECTIONS.filter((s) => a[s] === top).map((s) => SECTION_LABEL[s]),
    weather: WEATHER_LABEL[a.weather],
    nature: [a.quirk, ...(a.quirk2 ? [a.quirk2] : [])].map((q) => QUIRK_NAME[q]),
  };
}

/** 答えの言葉を訳して、カードに載せる形につなげる（得意は区間と天気。日本語は「・」、英語は「, 」で区切る）。 */
export function answerText(words: AnswerWords, translate: (s: string) => string, en: boolean): { strong: string; nature: string } {
  const join = (list: readonly string[]) => list.map((w) => translate(w)).join(en ? ', ' : '・');
  return { strong: join([...words.sections, words.weather]), nature: join(words.nature) };
}
