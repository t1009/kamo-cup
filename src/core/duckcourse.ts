/**
 * コース（陸・水・空の区間の並びと長さ）と、その日に出るコースの決まり（duckrace.ts から分けた。D374）。
 * 版3でコースが増え（D216）、版5で長さが変わり（D293）、版11で区間の並びの偏りを直すコースを足す（D374）。
 */
import { CLASS_COURSES_RULES, rulesFor, SIDE_RULES, YOUNG_RULES } from './duckrules.ts';
import { WAZA50_RULES } from './duckwaza.ts';

export type Section = 'run' | 'swim' | 'fly';
export const SECTIONS: readonly Section[] = ['run', 'swim', 'fly'];

/** コースの区間。 */
export interface Segment {
  kind: Section;
  len: number;
}

export interface Course {
  id: string;
  name: string;
  /** ひとことの説明（出走表に出す）。 */
  note: string;
  segments: Segment[];
  /** ペースの計算で、この長さ（m）のコースとして扱う（版14の短いコースだけ。paceLength。D390）。 */
  paceLen?: number;
  /** カモどうしの速さの差をひらく倍率（版14の短いコースだけ。D390）。 */
  gapUp?: number;
}

export const COURSES: readonly Course[] = [
  {
    id: 'ike',
    name: '公園の池コース',
    note: '陸・水・空が同じ長さ',
    segments: [
      { kind: 'run', len: 100 },
      { kind: 'swim', len: 100 },
      { kind: 'fly', len: 100 },
    ],
  },
  {
    id: 'yosui',
    name: '田んぼの用水路コース',
    note: '水が長い',
    segments: [
      { kind: 'run', len: 60 },
      { kind: 'swim', len: 180 },
      { kind: 'fly', len: 60 },
    ],
  },
  {
    id: 'kawa',
    name: '川下りコース',
    note: '水から始まる',
    segments: [
      { kind: 'swim', len: 150 },
      { kind: 'run', len: 70 },
      { kind: 'fly', len: 80 },
    ],
  },
  {
    id: 'okujo',
    name: '屋上から飛び立つコース',
    note: '空から始まる',
    segments: [
      { kind: 'fly', len: 140 },
      { kind: 'swim', len: 90 },
      { kind: 'run', len: 70 },
    ],
  },
  {
    id: 'saka',
    name: '坂の町コース',
    note: '陸が長い',
    segments: [
      { kind: 'run', len: 170 },
      { kind: 'fly', len: 70 },
      { kind: 'swim', len: 60 },
    ],
  },
];

/**
 * 版3（2026-11-23 の卵）から増えるコース（D216。持ち主の「空がないコースがあってもいい。オール水とかも」）。
 * 区間が1つだけのコース・2つだけのコース・交互のコース。全長はどれも RACE_LEN。
 */
export const EXTRA_COURSES: readonly Course[] = [
  { id: 'oike', name: '大池わたりコース', note: '水だけ', segments: [{ kind: 'swim', len: 300 }] },
  { id: 'harappa', name: '原っぱかけっこコース', note: '陸だけ', segments: [{ kind: 'run', len: 300 }] },
  { id: 'oozora', name: '大空わたりコース', note: '空だけ', segments: [{ kind: 'fly', len: 300 }] },
  {
    id: 'kawabe',
    name: '川べりコース',
    note: '空がない（陸と水）',
    segments: [
      { kind: 'run', len: 150 },
      { kind: 'swim', len: 150 },
    ],
  },
  {
    id: 'numa',
    name: '沼地コース',
    note: '陸と水が交互',
    segments: [
      { kind: 'run', len: 75 },
      { kind: 'swim', len: 75 },
      { kind: 'run', len: 75 },
      { kind: 'swim', len: 75 },
    ],
  },
  {
    id: 'oka',
    name: '丘の上コース',
    note: '水がない（陸と空）',
    segments: [
      { kind: 'run', len: 160 },
      { kind: 'fly', len: 140 },
    ],
  },
  {
    id: 'mizuumi',
    name: '湖と空コース',
    note: '陸がない（水と空）',
    segments: [
      { kind: 'swim', len: 140 },
      { kind: 'fly', len: 160 },
    ],
  },
];
/** ぜんぶのコース（id から探すとき。古い記録も新しい記録も）。 */
export const ALL_COURSES: readonly Course[] = [...COURSES, ...EXTRA_COURSES];

/** コースの全長（m。区間の長さの合計。D293）。 */
export function courseLength(course: Course): number {
  return course.segments.reduce((a, s) => a + s.len, 0);
}

/** 同じ形（区間の順と割合）のまま、全長を length m にしたコース（名前の番号は「元の番号-長さ」。D293）。 */
function scaleCourse(c: Course, length: number): Course {
  const base = courseLength(c);
  let used = 0;
  const segments = c.segments.map((s, k) => {
    const l = k === c.segments.length - 1 ? length - used : Math.round((s.len * length) / base);
    used += l;
    return { ...s, len: l };
  });
  return { ...c, id: `${c.id}-${String(length)}`, segments };
}

/** コースによって距離が変わる決まりの版（D293。持ち主の「コースによって距離が変わるようにするべき。距離を書いててもいい」）。 */
const VARIED_LEN_RULES = 5;
/** 版5のコースの全長（m）。短い・ふつう・やや長い・長い。 */
const VARIED_LEN = { short: 240, base: 300, mid: 360, long: 420 } as const;
/** コースの並びの順に、この順でくり返す。 */
const VARIED_LENS = [VARIED_LEN.base, VARIED_LEN.mid, VARIED_LEN.long, VARIED_LEN.short];

/** 版5のコース（いまのコースと同じ形で、全長が 240〜420m）。 */
export const VARIED_COURSES: readonly Course[] = ALL_COURSES.map((c, k) => scaleCourse(c, VARIED_LENS[k % VARIED_LENS.length]!));

/**
 * 版11で足すコースの形（D374。持ち主の「コースづくりに問題あるかもね」）。版10までの12コースは、陸から始まるのが7つ・空で終わるのが6つで、
 * 空から始まるのは2つ・陸で終わるのは2つ、空から陸へ降りる境目は1つもなかった（わざの着地上手が効かなかった）。
 * 空から陸へ降りるコース・空から始まるコース・水から陸へ上がって終わるコースを足し、どの区間から始まるコースも、どの区間で終わるコースも4つ以上にする。
 */
const BALANCE_SHAPES: readonly Course[] = [
  {
    id: 'watari',
    name: '渡り鳥コース',
    note: '空から陸へ降りる',
    segments: [
      { kind: 'fly', len: 160 },
      { kind: 'run', len: 140 },
    ],
  },
  {
    id: 'gake',
    name: 'がけの上コース',
    note: '空から始まり、陸から水へ',
    segments: [
      { kind: 'fly', len: 100 },
      { kind: 'run', len: 100 },
      { kind: 'swim', len: 100 },
    ],
  },
  {
    id: 'umibe',
    name: '海辺コース',
    note: '空と水が交互',
    segments: [
      { kind: 'fly', len: 75 },
      { kind: 'swim', len: 75 },
      { kind: 'fly', len: 75 },
      { kind: 'swim', len: 75 },
    ],
  },
  {
    id: 'hasuda',
    name: 'はす田コース',
    note: '水から上がって陸',
    segments: [
      { kind: 'swim', len: 150 },
      { kind: 'run', len: 150 },
    ],
  },
];

/** 版11のコース（版5のコースに、偏りを直すコースを足す。長さは版5の並びの続きで、300・360・420・240m）。 */
const BALANCED_COURSES: readonly Course[] = [
  ...VARIED_COURSES,
  ...BALANCE_SHAPES.map((c, k) => scaleCourse(c, VARIED_LENS[(ALL_COURSES.length + k) % VARIED_LENS.length]!)),
];

/**
 * 版14のいつものレースの距離（m。D390。持ち主の「未勝利を60mと120mを中心に、L重賞で120m～180m中心に」）と、
 * ペースの計算で何 m のコースとして扱うか（前のコースの 240〜420m に合わせたペースの決まりのままだと、60m の95%がハイペースになる）。
 */
const SPRINT = { len: 60, paceLen: 265, gapUp: 3 } as const;
const MIDDLE = { len: 120, paceLen: 330, gapUp: 1.6 } as const;
const LONG = { len: 180, paceLen: 395, gapUp: 1 } as const;
/** 版14の KAMO CUP の、区間の長さ（m。3区間で 240m）と、ペースの計算での長さ（長さでは押さず、前に行くカモの数だけで決まる）。 */
const CUP_LEG = { len: 80, paceLen: 330, gapUp: 1.5 } as const;
/** 版14のいつものレースのコースの形: 陸・水・空のうち2つを、同じ長さでつなぐ6通り（D390。持ち主の「コース形態は重賞までは2種類」）。 */
const PAIR_SHAPES: readonly (Pick<Course, 'id' | 'name' | 'note'> & { kinds: readonly [Section, Section] })[] = [
  { id: 'kawabe', name: '川べりコース', note: '陸から水へ', kinds: ['run', 'swim'] },
  { id: 'oka', name: '丘の上コース', note: '陸から空へ', kinds: ['run', 'fly'] },
  { id: 'hasuda', name: 'はす田コース', note: '水から陸へ', kinds: ['swim', 'run'] },
  { id: 'mizuumi', name: '湖と空コース', note: '水から空へ', kinds: ['swim', 'fly'] },
  { id: 'watari', name: '渡り鳥コース', note: '空から陸へ', kinds: ['fly', 'run'] },
  { id: 'umibe', name: '海辺コース', note: '空から水へ', kinds: ['fly', 'swim'] },
];
/** 2区間のコースを、その距離で6通り。 */
const pairCourses = ({ len, paceLen, gapUp }: { len: number; paceLen: number; gapUp: number }): Course[] =>
  PAIR_SHAPES.map(({ id, name, note, kinds }) => ({
    id: `${id}-${String(len)}`,
    name,
    note,
    paceLen,
    gapUp,
    segments: kinds.map((kind) => ({ kind, len: len / kinds.length })),
  }));
const MIDDLE_COURSES = pairCourses(MIDDLE);
/** 未勝利戦のコース（60m・120m）。 */
const MAIDEN_COURSES: readonly Course[] = [...pairCourses(SPRINT), ...MIDDLE_COURSES];
/** L・重賞・G1 と、毎時の予想レースのコース（120m・180m）。 */
const GRADED_COURSES: readonly Course[] = [...MIDDLE_COURSES, ...pairCourses(LONG)];
/** 版22の、1区間だけのコースの形（D402。持ち主の「G1までは、1色のレースがあってもいい」）。 */
const SOLO_SHAPES: readonly (Pick<Course, 'id' | 'name' | 'note'> & { kind: Section })[] = [
  { id: 'harappa', name: '原っぱかけっこコース', note: '陸だけ', kind: 'run' },
  { id: 'oike', name: '大池わたりコース', note: '水だけ', kind: 'swim' },
  { id: 'oozora', name: '大空わたりコース', note: '空だけ', kind: 'fly' },
];
/** 1区間だけのコースを、その距離で3通り。 */
const soloCourses = ({ len, paceLen, gapUp }: { len: number; paceLen: number; gapUp: number }): Course[] =>
  SOLO_SHAPES.map(({ id, name, note, kind }) => ({ id: `${id}-${String(len)}`, name, note, paceLen, gapUp, segments: [{ kind, len }] }));
/** 版22の未勝利戦のコース（2区間の12通りに、60m の1区間を3通り。5つに1つほど）。 */
const MAIDEN_COURSES_V22: readonly Course[] = [...MAIDEN_COURSES, ...soloCourses(SPRINT)];
/** 版22の L・重賞・G1 と、毎時の予想レースのコース（2区間の12通りに、120m の1区間を3通り）。 */
const GRADED_COURSES_V22: readonly Course[] = [...GRADED_COURSES, ...soloCourses(MIDDLE)];
/**
 * KAMO CUP だけのコース（D389・D390。持ち主の「KAMOCUPは80mずつの3区間で」）。朝・昼・夕の3つで、始まりと終わりの区間が3つともちがう。
 * それまで2区間のレースで苦手を避けてきたカモも、ここで陸・水・空のぜんぶをためされる。
 */
const KAMO_CUP_COURSES: readonly Course[] = [
  { id: 'cup-akatsuki', name: 'あかつきコース', note: '最後は空', kinds: ['run', 'swim', 'fly'] as const },
  { id: 'cup-hinata', name: 'ひなたコース', note: '最後は陸', kinds: ['swim', 'fly', 'run'] as const },
  { id: 'cup-yunagi', name: 'ゆうなぎコース', note: '最後は水', kinds: ['fly', 'run', 'swim'] as const },
].map(({ kinds, ...c }) => ({ ...c, paceLen: CUP_LEG.paceLen, gapUp: CUP_LEG.gapUp, segments: kinds.map((kind) => ({ kind, len: CUP_LEG.len })) }));

/** 版31の、ペースの計算での長さ（m。版31のペースは前にいるカモの数だけで決まるので、どの距離も同じ）と、速さの差をひらく倍率（距離が変わっても、ゴールでの力の差が同じ m になるように、長さに反比例させる）。cupGap は、KAMO CUP（320m）の倍率（240m で 1.5 倍だった前の KAMO CUP と、同じ m の差になるように）。 */
const STEP = { paceLen: 330, gapMeters: 192, cupGap: 1.1 } as const;
/** 版31の、その距離のコースを作るときの数。 */
const stepOf = (total: number): { len: number; paceLen: number; gapUp: number } => ({ len: total, paceLen: STEP.paceLen, gapUp: STEP.gapMeters / total });
/** 版31のコースの番号（「元の番号-長さm」。前の版の同じ長さのコースは、区間の割合や倍率がちがうので、番号を分ける）。 */
const renamed = (list: readonly Course[]): Course[] => list.map((c) => ({ ...c, id: `${c.id}m` }));
/** 版31の距離（m。40m きざみ。D435。持ち主の「40m間隔」「G1は120-240まで」）。 */
const STEPS = { shortest: 80, short: 120, middle: 160, long: 200, longest: 240 } as const;
/** 未勝利戦の距離と、L・重賞・G1 の距離。 */
const STEP_LENS = { maiden: [STEPS.shortest, STEPS.short], graded: [STEPS.short, STEPS.middle, STEPS.long, STEPS.longest] } as const;
/** 版31の未勝利戦のコース（2区間を12通りと、80m の1区間を3通り）。 */
const MAIDEN_COURSES_V31: readonly Course[] = renamed([
  ...STEP_LENS.maiden.flatMap((total) => pairCourses(stepOf(total))),
  ...soloCourses(stepOf(STEPS.shortest)),
]);
/** 版31の L・重賞・G1 と、毎時の予想レースのコース（2区間を24通りと、120m の1区間を3通り）。 */
const GRADED_COURSES_V31: readonly Course[] = renamed([
  ...STEP_LENS.graded.flatMap((total) => pairCourses(stepOf(total))),
  ...soloCourses(stepOf(STEPS.short)),
]);
/** 最後の区間の説明。 */
const LAST_NOTE: Record<Section, string> = { run: '最後は陸', swim: '最後は水', fly: '最後は空' };
/** 版31の KAMO CUP のコース（80m を4つで 320m。3つの区間を走ったあと、はじめの区間にもう一度もどる。D435）。 */
const KAMO_CUP_COURSES_V31: readonly Course[] = KAMO_CUP_COURSES.map((c) => {
  const first = c.segments[0]!;
  return { ...c, id: `${c.id}-long`, note: LAST_NOTE[first.kind], gapUp: STEP.cupGap, segments: [...c.segments, first] };
});

/** ペースの計算での、コースの長さ（m。版14の短いコースは、前のコースの長さに読みかえる。ほかは全長のまま。D390）。 */
export const paceLength = (course: Course): number => course.paceLen ?? courseLength(course);
/** コースを名前の番号で引く（前のコース・版5の距離のちがうコース・版11で足したコース・版14のクラスごとのコースと KAMO CUP のコース。D293・D374・D390）。 */
export function courseById(id: string): Course | undefined {
  return [ALL_COURSES, BALANCED_COURSES, MAIDEN_COURSES_V22, GRADED_COURSES_V22, KAMO_CUP_COURSES, MAIDEN_COURSES_V31, GRADED_COURSES_V31, KAMO_CUP_COURSES_V31]
    .flat()
    .find((c) => c.id === id);
}
/** 増えたコースが出る決まりの版（D216）。 */
const MORE_COURSES_RULES = 3;
/** 偏りを直すコースが出る決まりの版（わざ50種類と同じ版11。D374）。 */
const BALANCED_COURSES_RULES = WAZA50_RULES;
/**
 * その日（卵の日）のレース表に出るコース（版3・版5・版11・版14・版22・版31で変わる。前の版の日は前のコースのまま、今日までの記録の再現が変わらない）。
 * @param stage カモのクラス（版14は、未勝利戦だけ短い。省くと、L・重賞・G1 と毎時の予想レースのコース）
 */
export function coursesFor(date: string, stage?: string): readonly Course[] {
  if (rulesFor(date) >= SIDE_RULES) return stage === 'maiden' ? MAIDEN_COURSES_V31 : GRADED_COURSES_V31;
  if (rulesFor(date) >= YOUNG_RULES) return stage === 'maiden' ? MAIDEN_COURSES_V22 : GRADED_COURSES_V22;
  if (rulesFor(date) >= CLASS_COURSES_RULES) return stage === 'maiden' ? MAIDEN_COURSES : GRADED_COURSES;
  if (rulesFor(date) >= BALANCED_COURSES_RULES) return BALANCED_COURSES;
  if (rulesFor(date) >= VARIED_LEN_RULES) return VARIED_COURSES;
  return rulesFor(date) >= MORE_COURSES_RULES ? ALL_COURSES : COURSES;
}

/** その日（卵の日）の最後の1戦（G1 を勝ったカモの KAMO CUP か KAMO DERBY）に出るコース。版12までは、その日のいつものコース。版31からは、KAMO CUP だけ長い。 */
export function kamoCupCoursesFor(date: string, derby = false): readonly Course[] {
  if (rulesFor(date) >= SIDE_RULES && !derby) return KAMO_CUP_COURSES_V31;
  return rulesFor(date) >= CLASS_COURSES_RULES ? KAMO_CUP_COURSES : coursesFor(date);
}

/** イベントの週に寄せるコース（ev のコースの元の番号）か。版11からは、版5の「元の番号-長さ」でも当てる（版10までは元の番号だけで、版5から寄っていなかった。D374）。 */
function isEventCourse(course: Course, id: string, rules: number): boolean {
  return course.id === id || (rules >= BALANCED_COURSES_RULES && course.id.startsWith(`${id}-`));
}

/**
 * イベントの週に寄せるコース（なければ undefined）。同じ形で長さのちがうコースが2つあれば（版14）、x の小数のところでどちらかに決める（ほかの版は1つだけ。D390）。
 * @param x 0 以上の数（寄せるコースを選んだ乱数の残り）
 */
export function eventCourse(pool: readonly Course[], id: string, rules: number, x: number): Course | undefined {
  const same = pool.filter((c) => isEventCourse(c, id, rules));
  return same[Math.floor((x % 1) * same.length)];
}

/** コースの区間の順（D255。初めて出てくる順。同じ区間が何度出ても1つ）。着順と区間タイムの表の列に使う。 */
export function sectionOrder(course: Course): Section[] {
  const out: Section[] = [];
  for (const g of course.segments) if (!out.includes(g.kind)) out.push(g.kind);
  return out;
}

/** コースの、ある位置の区間。 */
export function kindAt(course: Course, pos: number): Section {
  let x = 0;
  for (const s of course.segments) {
    x += s.len;
    if (pos < x) return s.kind;
  }
  return course.segments.at(-1)!.kind;
}

/** 区間の境目の位置（スタートからの距離）。 */
export function boundaries(course: Course): number[] {
  const out: number[] = [];
  let x = 0;
  for (const s of course.segments) {
    x += s.len;
    out.push(x);
  }
  return out;
}
