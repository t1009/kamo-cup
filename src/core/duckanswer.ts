/**
 * 引退カードに載せる答え（D355。持ち主の「答えも載せる」）: 隠れていた得意な区間・得意な天気・性格の言葉。
 * 答え合わせの画面（src/web/duck/answer-view.ts）と、引退カード（画面とサーバーの OGP）で、同じ求め方を使う。
 * 前は「全員おなじ卵」だったので答えを伏せていたが、D123 から卵は一羽ずつちがい、自分の答えはほかの人のネタばれにならない。
 */
import { careerV2, GROWTH_LABEL, growthOf, QUIRK_NAME, SECTIONS, SECTION_LABEL, WEATHER_LABEL, type Ability, type Career, type Section } from './duckrace.ts';

/** 答えの言葉（日本語。英語は呼ぶ側が訳す）。sections は得意な区間（いちばん高い区間。同じ高さならどれも）、weather は得意な天気、nature は性格（2つあれば2つ）。 */
export interface AnswerWords {
  sections: string[];
  weather: string;
  nature: string[];
  /** 成長の型（D401。型のない古い卵にはない）。 */
  growth?: string;
}
/** カードに載せる形にした答え。 */
export interface CardAnswer {
  strong: string;
  nature: string;
  growth?: string;
}

/** そのカモの成長の型の言葉（早熟・ふつう・晩成。型のない古い卵なら undefined）。 */
export const growthWord = (c: Pick<Career, 'date' | 'eggNo' | 'look'>): string | undefined => (careerV2(c) ? GROWTH_LABEL[growthOf(c)] : undefined);

/** いちばん得意な区間。引退カードの棒（四捨五入した数）が同じ長さなら、どれも得意とする（D459。棒は同じ7なのに、答えは片方だけで、見くらべた人が納得できなかった）。 */
export function bestSections(a: Pick<Ability, Section>): Section[] {
  const top = Math.max(...SECTIONS.map((s) => Math.round(a[s])));
  return SECTIONS.filter((s) => Math.round(a[s]) === top);
}

/** カモの能力から、答えの言葉を出す。 */
export function answerWords(a: Pick<Ability, 'run' | 'swim' | 'fly' | 'weather' | 'quirk' | 'quirk2'>): AnswerWords {
  return {
    sections: bestSections(a).map((s) => SECTION_LABEL[s]),
    weather: WEATHER_LABEL[a.weather],
    nature: [a.quirk, ...(a.quirk2 ? [a.quirk2] : [])].map((q) => QUIRK_NAME[q]),
  };
}

/** そのカモの答え（得意・性格・成長の型）。カードを描く画面とサーバーは、これを使う。 */
export const careerAnswer = (c: Pick<Career, 'ability' | 'date' | 'eggNo' | 'look'>): AnswerWords => ({ ...answerWords(c.ability), growth: growthWord(c) });

/** 答えの言葉を訳して、カードに載せる形につなげる（得意は区間と天気。日本語は「・」、英語は「, 」で区切る）。 */
export function answerText(words: AnswerWords, translate: (s: string) => string, en: boolean): CardAnswer {
  const join = (list: readonly string[]) => list.map((w) => translate(w)).join(en ? ', ' : '・');
  return { strong: join([...words.sections, words.weather]), nature: join(words.nature), ...(words.growth ? { growth: translate(words.growth) } : {}) };
}
