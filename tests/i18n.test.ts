/**
 * KAMO CUP の英語の辞書のテスト（R7）。画面のコードの tr('…') の文が、すべて辞書にあるか。
 */
import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { EN } from '../src/web/duck/strings-en.ts';
import { coursesFor, kamoCupCoursesFor } from '../src/core/duckcourse.ts';
import { QUIRK_SCENE } from '../src/core/duckquirk.ts';
import { REASON_WORDS } from '../src/core/duckreasonwords.ts';
import { dayBeforeRules, rulesFrom, SIDE_RULES, YOUNG_RULES } from '../src/core/duckrules.ts';
import partsJson from '../assets/kamo/parts.json';
import { TITLES } from '../src/core/ducktitles.ts';
import {
  QUIRK_LABEL,
  QUIRK_NAME,
  SECTION_LABEL,
  STAGE_LABEL,
  TACTIC_LABEL,
  TACTIC_NOTE,
  TRAINING_LABEL,
  WEATHER_LABEL,
  FOOD_LABEL,
  MOTIVATION_LABEL,
  COURSES,
  rarityTitle,
} from '../src/core/duckrace.ts';

describe('英語の辞書', () => {
  it('画面の文（tr の中の日本語）が、すべて辞書にある', () => {
    // 出走前の使いどきの文（D360）は src/web/duck/preptip.ts、出走前のようすの1行（D363）は status.ts、引退の決まりの文（D377）は retire-view.ts、明日の卵の欄（D387）は tomorrow-view.ts に分けた
    const src = [
      'main.ts',
      'ending-view.ts',
      'race-screen.ts',
      'preptip.ts',
      'status.ts',
      'retire-view.ts',
      'final-view.ts',
      'tomorrow-view.ts',
      'food-chips.ts',
      'practice-view.ts',
      'food-fit.ts',
      'pace-hint.ts',
      'favorite-view.ts',
      'growth-view.ts',
      'plan-view.ts',
      'nest-view.ts',
      'memo-view.ts',
      'goal-view.ts',
      'top-view.ts',
      'top-demo.ts',
      'pages.ts',
      'luck-view.ts',
      'side-view.ts',
      'bar-view.ts',
      'scene-view.ts',
      'quiz-view.ts',
    ]
      .map((f) => readFileSync(new URL(`../src/web/duck/${f}`, import.meta.url), 'utf8'))
      .join('\n');
    // 値を渡す tr('…', { … }) も拾う（D360）
    const keys = [...src.matchAll(/tr\('((?:[^'\\]|\\.)*)'[,)]/g)].map((m) => m[1]!.replace(/\\'/g, "'"));
    const missing = [...new Set(keys)].filter((k) => !(k in EN));
    expect(missing).toEqual([]);
  });

  it('3枚の札と巣の卵の文（D396・D397。表にまとめた言葉も）が、すべて辞書にある', () => {
    const words = [
      'ending-view.ts',
      'plan-view.ts',
      'nest-view.ts',
      'reason-view.ts',
      'wonder-view.ts',
      'luck-view.ts',
      'side-view.ts',
      'pace-hint.ts',
      'scene-view.ts',
      'quiz-view.ts',
      'growth-view.ts',
    ]
      .flatMap((f) => readFileSync(new URL(`../src/web/duck/${f}`, import.meta.url), 'utf8').split('\n'))
      .flatMap((line) => [...line.matchAll(/'([^']*)'/g)].map((m) => m[1]!))
      .filter((text) => /[ぁ-んァ-ヶ一-龠]/.test(text));
    expect(words.length).toBeGreaterThan(30);
    expect(words.filter((k) => !(k in EN))).toEqual([]);
  });

  it('着順のわけの文（言いかえも）が、すべて辞書にある', () => {
    expect(REASON_WORDS.filter((k) => !(k in EN))).toEqual([]);
  });

  it('実績の名前と取り方・見た目の部品の名前（D402）が、すべて辞書にある', () => {
    const words = [
      ...TITLES.flatMap((title) => [title.name, title.note]),
      ...Object.values({ ...partsJson, contrast: [] }).flatMap((x) => (Array.isArray(x) ? x.map((part) => part.name) : [])),
    ];
    expect(words.length).toBeGreaterThan(150);
    expect(words.filter((k) => !(k in EN))).toEqual([]);
  });

  it('ひとやすみのコツ（D254・D361）が、すべて辞書にある', async () => {
    const { REST_TIPS, tipsFor, YOUNG_TIPS } = await import('../src/web/duck/ads.ts');
    // 版22のコツは、版22の卵にだけ見せる（D402）
    expect(tipsFor(dayBeforeRules(YOUNG_RULES))).toEqual(REST_TIPS);
    expect(tipsFor(rulesFrom(YOUNG_RULES))).toEqual([...REST_TIPS, ...YOUNG_TIPS]);
    expect([...REST_TIPS, ...YOUNG_TIPS].filter((k) => !(k in EN))).toEqual([]);
  });

  it('出走前の使いどきと調教の効き目の文（D360）が、すべて辞書にある', async () => {
    const { ADVICE_WHY, FOOD_WHY, TRAIN_WHY } = await import('../src/web/duck/preptip.ts');
    expect([...Object.values(FOOD_WHY), ...Object.values(TRAIN_WHY), ...Object.values(ADVICE_WHY)].filter((k) => !(k in EN))).toEqual([]);
  });

  it('決まった名前（区間・天気・調教・エサ・段・作戦・性格・やる気・コース・称号）が、すべて辞書にある', () => {
    const names = [
      ...Object.values(SECTION_LABEL),
      ...Object.values(WEATHER_LABEL),
      ...Object.values(TRAINING_LABEL),
      ...Object.values(FOOD_LABEL),
      ...Object.values(STAGE_LABEL),
      ...Object.values(TACTIC_LABEL),
      ...Object.values(TACTIC_NOTE),
      ...Object.values(QUIRK_NAME),
      ...Object.values(QUIRK_LABEL),
      ...Object.values(QUIRK_SCENE),
      ...Object.values(MOTIVATION_LABEL),
      ...[
        ...COURSES,
        ...coursesFor(rulesFrom(SIDE_RULES), 'maiden'),
        ...coursesFor(rulesFrom(SIDE_RULES)),
        ...kamoCupCoursesFor(rulesFrom(SIDE_RULES)),
      ].flatMap((c) => [c.name, c.note]),
      ...[0.5, 3, 10, 30, 80].map(rarityTitle),
    ];
    expect(names.filter((k) => !(k in EN))).toEqual([]);
  });

  it('英語の文に日本語が残っていない', () => {
    const jp = Object.entries(EN).filter(([, v]) => /[ぁ-んァ-ン一-龥]/.test(v));
    expect(jp).toEqual([]);
  });
});

describe('コアの文の英語（trx.ts）', () => {
  const JP = /[ぁ-んァ-ン一-龥]/;

  it('作戦を忘れて、性格に合う作戦で走った文（版11。D375）が、作戦の組み合わせごとに英語になる', async () => {
    const { toEnglish } = await import('../src/web/duck/trx.ts');
    const core = await import('../src/core/duckrace.ts');
    const left: string[] = [];
    for (const plan of core.ALL_TACTICS)
      for (const ran of core.ALL_TACTICS)
        for (const s of [
          `1番 Duck0、作戦（${core.TACTIC_LABEL[plan]}）を忘れて、${core.TACTIC_LABEL[ran]}で走っている`,
          `作戦（${core.TACTIC_LABEL[plan]}）を忘れて、${core.TACTIC_LABEL[ran]}で走った（賢さと性格の手がかり）`,
        ])
          if (JP.test(toEnglish(s))) left.push(s);
    expect(left).toEqual([]);
  });

  it('引退のひとこと（retireNote）は、戦数・回数が変わっても英語になる（未勝利戦の7〜9戦・重賞を勝ったカモの6着以下の続き。D377）', async () => {
    const { toEnglish } = await import('../src/web/duck/trx.ts');
    const notes = [
      ...[7, 8, 9].map((n) => `未勝利戦を${String(n)}戦で勝てなかったので、このレースで引退です`),
      '重賞を勝ったカモが6着以下だったので、このレースで引退です',
      ...[2, 3].map((n) => `重賞を勝ったカモが6着以下を${String(n)}回続けたので、このレースで引退です`),
    ];
    expect(notes.filter((s) => JP.test(toEnglish(s)))).toEqual([]);
  });

  it('レースの実況・調教・エサ・読みメモ・ふりかえり・答え合わせが、日本語を残さず英語になる', async () => {
    const { toEnglish } = await import('../src/web/duck/trx.ts');
    const core = await import('../src/core/duckrace.ts');
    const memo = await import('../src/core/duckmemo.ts');
    const { playTurn, careerHead } = await import('../src/core/duckturn.ts');
    const left = new Set<string>();
    const check = (s: string) => {
      const e = toEnglish(s);
      if (JP.test(e)) left.add(`${s} → ${e}`);
    };
    // めったに出ないわざが効いたときの実況（D372。40羽ではめったに出ないので、名前ごとに見る）
    for (const w of core.WAZA) if (core.WAZA_RANK[w] === 'rare' || core.WAZA_RANK[w] === 'legend') check(`1番 Duck0、わざ「${core.WAZA_NAME[w]}」！`);
    for (let k = 0; k < 40; k++) {
      const key = `en${k}`;
      // 版11（D372）の日も走らせる
      const oldDay = k % 2 ? '2026-11-13' : '2026-11-23';
      let c = core.newCareer(k % 3 === 0 ? rulesFrom(11) : oldDay, key);
      const history: import('../src/core/duckmemo.ts').Clues[] = [];
      for (let r = 0; c.stage !== 'retired'; r++) {
        const choice = {
          option: 0,
          training: (['run', 'swim', 'fly', 'rest', 'fureai'] as const)[(k + r) % 5]!,
          food: (['pan', 'sakana', 'aona'] as const)[r % 3]!,
          tactic: 'sashi' as const,
        };
        const out = playTurn(c, key, choice);
        // 名前は日本語のままなので、英字の名前にして実況を作り直す
        const field = out.prep.field.map((e, i) => ({ ...e, name: `Duck${i}` }));
        const res = core.simulateRace(field, out.prep.option.seed, out.prep.option.course, out.prep.option.weather, false, 'ryo', core.rulesOf(c));
        res.events.forEach((e) => check(e.text));
        check(out.prep.feelText);
        check(out.prep.foodText);
        if (out.prep.trait) check(out.prep.trait.text);
        out.prep.motivationNotes.forEach(check);
        const me = field.findIndex((e) => e.isPlayer);
        memo.raceReview(field, res, me, out.prep.option.course, out.prep.option.weather, choice.training).forEach(check);
        // 決め手の1行（D315）は「。」で分けて1つずつ訳す
        memo.raceKeyLine(res, me, out.prep.option.course, choice.training, field.length).split('。').filter(Boolean).forEach(check);
        history.push(out.career.races[out.career.races.length - 1]!.clues ?? {});
        const m = memo.readMemo(history, memo.TRUST_MAX);
        core.SECTIONS.forEach((s) => m.sections[s].notes.forEach(check));
        core.raceOptions(out.career, key).forEach((o) => check(memo.optionFit(m, o).why));
        check(memo.tacticAdvice(field, m, core.rulesOf(c), out.prep.option.course.segments.at(-1)?.kind).text);
        c = out.career;
      }
      core.revealLines(c.ability).forEach(check);
      check(careerHead(c));
    }
    expect([...left]).toEqual([]);
  });
});
