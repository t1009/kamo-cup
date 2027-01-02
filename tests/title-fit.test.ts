/**
 * 肩書きの前半が、そのカモの性格や得意と食いちがわない（D460 の4周目。src/core/ducktitle.ts）のテスト。
 * 辛口レビューの「肩書きは『おっとりした』、性格は『負けずぎらい』。別の子の名で送られた気分」。前に出した卵の肩書きは変えない。
 */
import { describe, expect, it } from 'vitest';
import { newCareer, type Ability, type Career, type Waza } from '../src/core/duckrace.ts';
import { careerTitle, TITLE_FIT_FROM } from '../src/core/ducktitle.ts';

/** 肩書きの決まりが変わる前の日。 */
const OLD_DAY = '2027-01-01';

/** その能力とわざのカモを、名前を変えて何羽も作り、肩書きの前半を集める。 */
function prefixes(date: string, ability: Partial<Ability>, waza: Waza[] = []): Set<string> {
  const base = newCareer(date, 'fit');
  const ducks = Array.from({ length: 120 }, (_, k): Career => ({
    ...base,
    name: `カモ${String(k)}`,
    stage: 'retired',
    ability: { ...base.ability, ...ability },
    waza,
    races: [{ stage: 'maiden', place: 1, training: 'run', splits: [] }],
  }));
  return new Set(ducks.map((c) => careerTitle(c).prefix));
}

/** 風の日に4回勝った、得意な天気が weather のカモたちの、肩書きの後半。 */
const nouns = (date: string, weather: 'hare' | 'kaze'): string[] =>
  Array.from({ length: 80 }, (_, k) => {
    const base = newCareer(date, 'fit');
    const races = [3, 1, 4, 1, 4, 1, 4, 1].map((place) => ({
      stage: 'yosen' as const,
      place,
      weather: 'kaze' as const,
      training: 'run' as const,
      splits: [],
    }));
    return careerTitle({ ...base, name: `カモ${String(k)}`, stage: 'retired', ability: { ...base.ability, weather }, races }).noun;
  });

describe('肩書きの前半は、性格と得意に合うものだけ', () => {
  it('負けずぎらいのカモを「おっとりした」と言わない', () => {
    expect(prefixes(TITLE_FIT_FROM, { temper: -2, quirk: 'makezugirai', quirk2: undefined })).not.toContain('おっとりした');
    expect(prefixes(TITLE_FIT_FROM, { temper: -2, quirk: 'nonbiri', quirk2: undefined })).toContain('おっとりした');
  });
  it('こわがりのカモを「気の強い」と言わない', () => {
    expect(prefixes(TITLE_FIT_FROM, { temper: 2, quirk: 'kowagari', quirk2: undefined })).not.toContain('気の強い');
  });
  it('区間と天気のわざは、肩書きにしない（肩書きは読み当ての前に出るので、得意と合えば答えを見せ、合わなければうそになる）', () => {
    const swimmer = { run: 3, swim: 8, fly: 4, weather: 'ame' as const };
    const found = prefixes(TITLE_FIT_FROM, swimmer, ['idaten', 'mizukaki', 'amekosha', 'kazeyomi']);
    for (const word of ['水かき名人の', '雨巧者の', '走り名人の', '風よみの']) expect(found).not.toContain(word);
    expect(prefixes(OLD_DAY, swimmer, ['mizukaki'])).toContain('水かき名人の');
  });
  it('天気の出来事も、肩書きにしない（同じわけ）', () => {
    expect(nouns(TITLE_FIT_FROM, 'hare')).not.toContain('風の日の主役');
    expect(nouns(TITLE_FIT_FROM, 'kaze')).not.toContain('風の日の主役');
    expect(nouns(OLD_DAY, 'hare')).toContain('風の日の主役');
  });
  it('前に出した卵の肩書きは変えない', () => {
    expect(prefixes(OLD_DAY, { temper: -2, quirk: 'makezugirai', quirk2: undefined })).toContain('おっとりした');
  });
});
