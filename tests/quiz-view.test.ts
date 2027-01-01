/**
 * 読み当ての画面（D461。src/web/duck/quiz-view.ts）のテスト: 1問ずつ・手がかりは絵の数で・性格は名前ではなく見えた場面で・押したらその場で答え。
 * 辛口レビューの「問いの横に、答えが書いてある」「答案返しになっている」。
 */
import { describe, expect, it } from 'vitest';
import { QUIRK_NAME, QUIRK_SCENE, QUIRKS } from '../src/core/duckquirk.ts';
import { newCareer, SECTIONS, WEATHERS, type Career, type RaceRecord, type Weather } from '../src/core/duckrace.ts';
import type { Clues } from '../src/core/duckmemo.ts';
import { quizHits } from '../src/core/duckturn.ts';
import { answerFacts, answerMs, hitsLine, quizQuestions, sayText } from '../src/web/duck/quiz-view.ts';

/** その天気と着順の1戦。 */
const run = (weather: Weather, place: number, clues: Clues = {}): RaceRecord => ({
  stage: 'maiden',
  place,
  weather,
  training: 'run',
  splits: [],
  clues: { weather, place, ...clues },
});
/** 水と雨が得意な、のんびり屋のカモ。 */
function duck(races: RaceRecord[] = [run('ame', 1), run('hare', 5), run('ame', 1), run('ame', 4)]): Career {
  const c = newCareer('2027-01-03', 'answer');
  const ability = { ...c.ability, run: 2, swim: 7.2, fly: 5, weather: 'ame' as const, quirk: 'nonbiri' as const, quirk2: 'maigo' as const };
  return { ...c, name: 'クロ', stage: 'retired', ability, races };
}
/** 性格の選びかた（答えは のんびり屋・まいご）。 */
const CHOICES = ['nonbiri', 'majime', 'maigo', 'medachi'] as const;
/** HTML から字だけ。 */
const plain = (html: string): string =>
  html
    .split('<')
    .map((part) => part.slice(part.indexOf('>') + 1).trim())
    .filter(Boolean)
    .join(' ');

/** 当たりの行。 */
const hits = (rows: readonly { id: string; hit: boolean }[]): string[] => rows.filter(({ hit }) => hit).map(({ id }) => id);

describe('3つの問い', () => {
  const clues: Clues = { traits: ['nonbiri'], feel: { section: 'swim', mark: '◎' } };
  const [section, weather, trait] = quizQuestions(duck([run('ame', 7, { ...clues, happy: true }), run('ame', 3, clues), run('hare', 1)]), CHOICES);

  it('区間は、いい走りをした日の数。天気は、楽しそうだった日の数（平均の着順は出さない）', () => {
    expect(section!.rows.map(({ id, count }) => `${id} ${count}`)).toEqual(['run 0日', 'swim 2日', 'fly 0日']);
    expect(weather!.rows.map(({ id, count }) => `${id} ${count}`)).toEqual(['hare 1戦で0回', 'ame 2戦で1回', 'kaze 0戦']);
    expect(plain(weather!.lead + weather!.rows.map(({ marks }) => marks).join(''))).not.toContain('着');
  });
  it('性格は、名前ではなく、見えた場面で言う', () => {
    expect(plain(trait!.extra)).toBe(`${QUIRK_SCENE.nonbiri} 2回`);
    expect(plain(trait!.lead + trait!.extra)).not.toContain(QUIRK_NAME.nonbiri);
  });
  it('どの場面の言葉にも、性格の名前が入っていない。同じ言葉もない', () => {
    for (const quirk of QUIRKS) expect(QUIRK_SCENE[quirk]).not.toContain(QUIRK_NAME[quirk]);
    expect(new Set(QUIRKS.map((quirk) => QUIRK_SCENE[quirk])).size).toBe(QUIRKS.length);
  });
  it('当たりの決まりは、前と同じ（性格は、2つのどちらでも当たり）', () => {
    expect(hits(section!.rows)).toEqual(['swim']);
    expect(hits(weather!.rows)).toEqual(['ame']);
    expect(hits(trait!.rows)).toEqual(['nonbiri', 'maigo']);
  });
  it('画面の当たりの数は、記録の当たりの数（quizHits）と、どう答えても同じ（いちばん得意な区間が2つ並んでいても）', () => {
    const plainDuck = duck();
    const tied = { ...plainDuck, ability: { ...plainDuck.ability, fly: plainDuck.ability.swim } };
    for (const c of [plainDuck, tied]) {
      const questions = quizQuestions(c, CHOICES);
      const answers = SECTIONS.flatMap((s) => WEATHERS.flatMap((w) => CHOICES.map((t) => ({ section: s, weather: w, trait: t }))));
      for (const quiz of answers) {
        const shown = questions.filter(({ key, rows }) => rows.some(({ id, hit }) => hit && id === quiz[key])).length;
        expect(shown, JSON.stringify(quiz)).toBe(quizHits(c, quiz));
      }
    }
  });
  it('手がかりがなければ、ないと言う', () => {
    const [, sky, nature] = quizQuestions(duck([run('hare', 2)]), CHOICES);
    expect(plain(sky!.lead)).toBe('楽しそうな日は、見られなかった');
    expect(plain(nature!.lead)).toBe('性格の出る場面は、見られなかった');
    expect(nature!.extra).toBe('');
  });
});

describe('答え', () => {
  it('うらづけ（力の数・その天気の成績・見えていなかった性格の説明）を添える', () => {
    const facts = answerFacts(duck());
    expect(facts.section).toBe('陸 2・水 7・空 5（10まで）');
    expect(facts.weather).toBe('雨の日は、3戦2勝だった');
    expect(answerFacts(duck([run('hare', 5)])).weather).toBe('雨の日は、1度も走らなかった');
  });
  it('性格の説明は、場面を見ていないほうだけ（見ていれば、場面に名前をそえる）', () => {
    expect(answerFacts(duck([run('hare', 1, { traits: ['nonbiri'] })])).trait).toBe('まいご：空で迷うことがある');
    expect(answerFacts(duck([run('hare', 1, { traits: ['nonbiri', 'maigo'] })])).trait).toBe('');
  });
  it('当たれば「読めた！」、はずれれば本当の答え', () => {
    const [section, , trait] = quizQuestions(duck(), CHOICES);
    expect(sayText(section!, 'swim')).toBe('読めた！');
    expect(sayText(section!, 'run')).toBe('ほんとうは、水');
    expect(sayText(trait!, 'majime')).toBe('ほんとうは、のんびり屋・まいご');
  });
  it('答えを見せる長さは、字の数で。当たりは2秒、はずれは3.2秒より短くしない', () => {
    const [section, , trait] = quizQuestions(duck(), CHOICES);
    expect(answerMs({ ...section!, fact: '' }, 'swim')).toBe(2000);
    expect(answerMs({ ...section!, fact: '' }, 'run')).toBe(3200);
    const long = { ...trait!, fact: 'まいご：空で迷うことがある'.repeat(4) };
    expect(answerMs(long, 'nonbiri')).toBe(4000);
  });
  it('当たった数で、ひとことが変わる（0でも、終わりを笑える）', () => {
    const said = [0, 1, 2, 3].map((count) => hitsLine(count, 'クロ'));
    expect(new Set(said).size).toBe(4);
    expect(said[0]).toBe('ぜんぶ、はずれ。クロは、最後までひみつのカモだった');
  });
});
