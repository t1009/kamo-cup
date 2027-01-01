/**
 * 着順のわけ（duckreason.ts。D392）の言葉。まとめ・レースの中のわけ・次の一手と、その言いかえ（D400。持ち主の「バリエーションは豊富に」）。
 * 文を足すときは、画面の英語（src/web/duck/strings-en.ts）も足す。
 */
import { hashSeed, type EffectKind } from './duckrace.ts';

/** まとめの1行に使う文。 */
export const FACT = {
  winBoth: '力も今日の出来も上だった',
  winPower: '力で勝った',
  winPowerOnly: '今日の出来が悪くても、力で勝った',
  winForm: '今日は出来のよさで勝てた',
  winPolish: 'G1 の仕上げが効いて勝てた',
  winTactic: '作戦がペースに合って勝てた',
  winSuited: '性格に合う走りで勝てた',
  winLuck: '運も味方して勝った',
  winClose: 'ゴール前のきわどい勝負を、ものにした',
  upForm: '力は足りなくても、今日の出来のよさで上位に入った',
  upPolish: '力は足りなくても、G1 の仕上げが効いて上位に入った',
  upFlow: '力は足りなくても、上位に入った',
  lackBoth: '力も今日の出来も足りなかった',
  lackPower: 'まだ力が足りない',
  lackForm: '力は足りていた。今日は運が悪かった',
  badForm: '今日は運が悪かった',
  lackLuck: '力は上のほうだった。あと一歩、及ばなかった',
  lackFar: '力は上のほうだったのに、大きく離された',
  middle: '力も今日の出来も、まんなかくらいだった',
  formOnly: '今日の出来はよかった。もう少し力がほしい',
  tired: 'きたえた疲れが残っていた',
  gloomy: 'やる気が低くて、力を出しきれなかった',
  unlucky: 'やる気は十分だった。今日は運が悪かった',
  othersUp: '今日は、まわりのカモの出来がよかった',
  othersUpStrong: '力は足りていた。今日は、まわりのカモの出来がよかった',
  winAwake: '覚醒して、まとめて抜き去った',
  upAwake: '覚醒して追い上げたが、あと少し届かなかった',
  farAwake: '覚醒したが、前が遠すぎた',
  peakGap: 'いちばん強い日だったが、{s}の区間で{n}秒離された',
  peakClose: 'いちばん強い日だった。{name}まで、あと{n}秒',
  peakLost: 'いちばん強い日だったが、届かなかった',
} as const;
export type FactKey = keyof typeof FACT;

/** 力が足りていた（まんなかより上の）カモが負けた、レースの中のわけ。 */
export const CAUSE = {
  trip: '転んだのが響いた',
  slowed: '途中で足が止まったのが響いた',
  late: '出遅れたのが響いた',
  slept: '寝ぼけて、出遅れた',
  forgot: '作戦を忘れて、ペースに合わなかった',
  forgotSuit: '作戦を忘れて、性格に合わないところを走った',
  tactic: '作戦がペースに合わなかった',
  unsuited: '走ったところが、性格に合わなかった',
  faded: '最後にばてた',
  walled: '前が壁になって抜け出せなかった',
  unspent: '仕掛けが遅れて届かなかった',
} as const;
export type CauseKey = keyof typeof CAUSE;

/** 足が止まった出来事ごとの、くわしい言い方。 */
export const SLOWED_BY: Partial<Record<EffectKind, string>> = {
  pan: 'パンくずに気をとられて、足が止まった',
  maigo: '道に迷って、足が止まった',
  slip: 'すべって、足が止まった',
  gust: '突風にあおられて、足が止まった',
  sweat: '飛び立つのをためらって、足が止まった',
};
/** 作戦が合わなかったときの、ペースごとのくわしい言い方（前へ行ってハイ・後ろから行ってスロー）。 */
export const PACE_MISS = { high: '前の争いに加わって、力を使いすぎた', slow: 'ゆっくりの流れで、前のカモに逃げきられた' } as const;

/** レースで起きたこと（src/core/duckracestory.ts）。{s} は区間、{name} は勝ったカモ、{n} は秒。 */
export const STORY = {
  led: '{s}の手前までは先頭だった。最後に抜かれた',
  lostBest: '{s}は、どのカモより速かった。ほかの区間で差をつけられた',
  wonBest: '{s}を、どのカモより速くぬけて勝った',
  chased: '最後の{s}で順位を上げたが、1着には足りなかった',
  dropped: '最後の{s}で、順位を落とした',
  close: '{name}まで、あと{n}秒だった',
  tie: '{name}とほとんど同時。くちばしの差だった',
  gap: '{s}の区間で、{name}に{n}秒離された',
  stamina: '最後の{s}で、スタミナの差が出た',
} as const;
/** 勝ったカモの力が、出走したカモの中でいちばん上だったとき。 */
export const OUTCLASSED = '{name}の力が、ひとつ上だった';

/** 力が上のほうだったカモの、わけの前につける。 */
export const STRONG_HEAD = '力はあった。';

/** 次の一手（D393。「得意な区間のコースへ」と言っても、得意がまだ「？」で決められなかったので、見えたことから1つだけ名指しする）。 */
export const TIP = {
  train: '遅かったのは{s}（{n}位）。次は{t}で伸ばそう',
  avoid: '遅かったのは{s}（{n}位）。次は、{s}が短いか、ないコースへ',
  drill: '遅かったのは{s}（{n}位）。次は「きたえる」で、{s}を',
  drillOnly: '次は「きたえる」で、{s}を',
  polish: '次の G1 の前に、「きたえる」で仕上げておこう',
  ready: '仕上げは、もうじゅうぶん。次は「勝ちにいく」',
  risky: '次は大事な1戦。「勝ちにいく」が、いちばん勝ちやすい',
  luck: '今日の出来は、レースごとに変わる。次はよくなるかも',
  keep: '育て方はこのままで。次は勝てるかも',
  accident: 'ハプニングは、どのカモにもときどき起きる。育て方はこのままで',
  slept: '寝ぼけるのは、性格かも。晴れの日は、とくに多い',
  forgot: '「自在」なら、作戦を忘れることがない',
  pace: '次は、予想ペースを見て作戦を選ぼう',
  crowd: '次は、前へ行く相手の数を見て、走るところを選ぼう',
  suitFront: '前を走らせると、よさが出そう',
  suitBack: '後ろから行かせると、よさが出そう',
  back: '前で飛ばすと、ばてやすい。次は、後ろから行く作戦も',
  front: '後ろから行くと、届かないことがある。次は「先行」も',
  rest: '疲れは今日だけ。次は「勝ちにいく」',
  recover: '疲れがたまっている。「勝ちにいく」と、全部抜ける',
  rested: '疲れは、このレースで抜けた。次は元気に走れる',
  cheer: 'やる気は、好物と勝ちで上がる',
  stamina: 'スタミナは、「きたえる」か、格上や G1 に挑むとつく',
} as const;
export type TipKey = keyof typeof TIP;
/** 選び方の採点（3枚の札の日。D450。決めるのは src/core/duckchoice.ts）。札とボタンの名前で言う。 */
export const CHOICE = {
  suitFront: '「前へ」のほうが、性格に合いそう',
  suitBack: '「後ろから」のほうが、性格に合いそう',
  probe: '「前へ」か「後ろから」を走らせると、性格に合うところが分かる',
  slowFront: '前へ行くカモが少なかった。こういう日は「前へ」が残りやすい',
  highBack: '前へ行くカモが多かった。こういう日は「後ろから」が届きやすい',
  slip: '前へ行くカモの数のわりに、流れが変わった日。これは運',
  wall: '「前へ」なら、前がふさがりにくい',
  wallSeen: '前がふさがる場面もあった。「前へ」なら、ふさがりにくい',
  wallLuck: '前がふさがったのは、運。選び方のせいではない',
  drill: 'きたえた疲れの分、遅かった。勝ちたい日は「勝ちにいく」',
  up: '格上の相手だった。勝ちたい日は「勝ちにいく」',
  g1: 'G1 は強い相手ばかり。「きたえる」で仕上げてから挑もう',
  right: '走るところは、これでいい。この調子で、次へ',
  rightLuck: '走るところは、これでいい。今日は運が足りなかった',
  rightWeak: '走るところは、これでいい。あとは、力をつけるだけ',
} as const;
/** 引退したレースでも言う採点（次の卵でも使えること。性格の話は、そのカモだけのものなので言わない）。 */
export const LESSONS: ReadonlySet<string> = new Set([CHOICE.slowFront, CHOICE.highBack, CHOICE.wall, CHOICE.wallSeen, CHOICE.drill, CHOICE.up]);
/** 3枚の札の日（版19。D397）の言いかえ（調教と6つの作戦は選ばないので、札とボタンの名前で言う）。 */
export const PLAN_TIPS: Readonly<Record<string, string>> = {
  [TIP.train]: '遅かったのは{s}（{n}位）。力をつけるなら「きたえる」',
  [TIP.avoid]: '遅かったのは{s}（{n}位）。もう一度「きたえる」か、得意なコースへ',
  [TIP.keep]: 'いい走りはできている。この調子で、次のレースへ',
  [TIP.accident]: 'これは運。選び方のせいではない',
  [TIP.suitFront]: CHOICE.suitFront,
  [TIP.suitBack]: CHOICE.suitBack,
  [TIP.forgot]: '「まんなか」なら、作戦を忘れることがない',
  [TIP.back]: '前で飛ばすと、ばてやすい。次は「後ろから」も',
  [TIP.front]: '後ろから行くと、届かないことがある。次は「前へ」も',
};

/** 言いかえ（もとの文 → ほかの言い方）。意味は変えない。 */
const VARIANTS: Readonly<Record<string, readonly string[]>> = {
  [FACT.winBoth]: ['力も今日の出来もそろった、文句なしの勝ち'],
  [FACT.winPower]: ['力の差を見せて勝った'],
  [FACT.winForm]: ['今日の勢いに乗って勝てた'],
  [FACT.winClose]: ['わずかの差の接戦を、勝ちきった'],
  [FACT.winLuck]: ['いろいろかみ合って勝った'],
  [FACT.upForm]: ['今日の出来のよさで、力の差をうめた'],
  [FACT.upFlow]: ['力の差があっても、よくねばった'],
  [FACT.lackBoth]: ['力も今日の出来も、まわりに届かなかった'],
  [FACT.lackPower]: ['まわりのカモのほうが、力が上だった', '力の差を、うめきれなかった'],
  [FACT.lackForm]: ['力はあるのに、今日は運が向かなかった', '実力を出しきれない日だった'],
  [FACT.badForm]: ['今日は運が向かなかった', '今日は、かみ合わない日だった'],
  [FACT.lackLuck]: ['勝っていてもおかしくない力だった', '力は負けていない。次こそ'],
  [FACT.lackFar]: ['力のわりに、差がついた'],
  [FACT.middle]: ['大きな弱みはないが、決め手もなかった'],
  [FACT.formOnly]: ['今日の出来のよさだけでは、勝ちきれなかった'],
  [FACT.tired]: ['練習の疲れで、いつもの足が出なかった'],
  [FACT.gloomy]: ['やる気が出ない日だった'],
  [FACT.unlucky]: ['やる気はあったのに、運が向かなかった'],
  [FACT.winSuited]: ['のびのびと、自分らしい走りで勝てた'],
  [CAUSE.unsuited]: ['走りにくそうで、力を出しきれなかった'],
  [CAUSE.trip]: ['転んで、遅れを取りもどせなかった'],
  [CAUSE.late]: ['スタートで置いていかれた'],
  [CAUSE.faded]: ['最後は、足が残っていなかった'],
  [CAUSE.walled]: ['前がふさがって、力を出しきれなかった'],
  [CAUSE.unspent]: ['まだ走れるうちに、ゴールが来た'],
  [OUTCLASSED]: ['{name}が強かった'],
  [STORY.lostBest]: ['{s}では、いちばん速かった。ほかで、とどかなかった'],
  [STORY.wonBest]: ['{s}の速さで、ほかのカモをつきはなした'],
  [STORY.gap]: ['{s}で{name}についていけず、{n}秒差がついた'],
  [STORY.chased]: ['最後の{s}で前のカモをかわしたが、もう1歩だった'],
  [TIP.luck]: ['こういう日もある。運は、レースごとに変わる'],
  [TIP.accident]: ['運が悪かっただけ。育て方は合っている'],
  [TIP.slept]: ['晴れの日ほど、寝ぼけて出遅れやすい性格かも'],
  [CAUSE.slept]: ['スタートのとき、まだ寝ぼけていた'],
  [TIP.drill]: ['{s}が足を引っぱった（{n}位）。次は「きたえる」で、{s}を'],
  [TIP.rest]: ['きたえた分は残っている。次は「勝ちにいく」'],
  [PLAN_TIPS[TIP.train]!]: ['{s}が足を引っぱった（{n}位）。「きたえる」で力をつけよう'],
  [PLAN_TIPS[TIP.accident]!]: ['どのカモにも起きる不運。選び方は変えなくていい'],
  [CHOICE.suitFront]: ['この性格なら、次は「前へ」', '次は「前へ」で、のびのび走らせたい'],
  [CHOICE.suitBack]: ['この性格なら、次は「後ろから」', '次は「後ろから」で、のびのび走らせたい'],
  [CHOICE.right]: ['走るところは合っていた。次は勝てるかも'],
  [CHOICE.rightLuck]: ['走るところは合っていた。あとは運'],
  [CHOICE.rightWeak]: ['走るところは合っていた。もっと力をつければ、届く'],
  [CHOICE.wall]: ['まんなかや後ろは、前がふさがりやすい。次は「前へ」も'],
  [PLAN_TIPS[TIP.keep]!]: ['育て方は合っている。次は勝てるかも'],
};

/** 言いかえを1つ選ぶ（同じ文と種なら、いつも同じ）。画面を開き直しても、文が変わらない。 */
export function vary(text: string, seed: number): string {
  const all = [text, ...(VARIANTS[text] ?? [])];
  // わけを選ぶ種（duckreason.ts の pick）と同じ進み方だと、いつも同じ組み合わせになるので、別の種にする
  return all[seed ? hashSeed(`vary:${String(seed)}`) % all.length : 0]!;
}

/** 引退する日の言い方（D460。次のレースがあるような「まだ」「もう少しほしい」「次こそ」を言わない）。 */
const LAST_DAY: Readonly<Record<string, string>> = {
  [FACT.lackPower]: '相手のほうが、力が上だった',
  [FACT.lackBoth]: '相手のほうが、力も今日の出来も上だった',
  [FACT.lackLuck]: '勝っていてもおかしくない力だった',
  [FACT.formOnly]: '今日の出来はよかった。相手が、その上をいった',
  [FACT.upForm]: '強い相手の中で、今日の出来のよさで上位に入った',
  [FACT.upPolish]: '強い相手の中で、G1 の仕上げが効いて上位に入った',
  [FACT.upFlow]: '強い相手の中で、上位に入った',
};
/** 引退する日の言い方を選ぶ（決まった文がなければ、いつもの言いかえ）。 */
export const varyLast = (text: string, seed: number): string => LAST_DAY[text] ?? vary(text, seed);

/** わけと次の一手の、すべての文（英語があるかを確かめるため）。 */
export const REASON_WORDS: readonly string[] = [
  ...Object.values(LAST_DAY),
  ...[FACT, CAUSE, SLOWED_BY, PACE_MISS, STORY, TIP, CHOICE, PLAN_TIPS].flatMap((x) => Object.values(x)),
  OUTCLASSED,
  ...Object.values(VARIANTS).flat(),
];
