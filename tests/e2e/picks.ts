/**
 * e2e で、勝ち上がるカモを探すときの手順の選び方（本当の能力を知っている人。kamo-flow.ts から分けた。D389）。
 */
import { raceOptions, type Career, type RaceOption, type Section } from '../../src/core/duckrace.ts';
import type { TurnChoice } from '../../src/core/duckturn.ts';

/** そのレースの、いちばん長い区間（同じ長さなら先の区間）。 */
function longestKind(option: RaceOption): Section {
  let longest = option.course.segments[0]!;
  for (const segment of option.course.segments) if (segment.len > longest.len) longest = segment;
  return longest.kind;
}

/** 読みきった選び方（本当の能力から）。KAMO CUP の試験で、その日のうちに G1 へ上がるカモを探すのに使う。 */
export function oraclePick(c: Career, key: string): TurnChoice {
  const options = raceOptions(c, key);
  const fit = (k: number) =>
    options[k]!.course.segments.reduce((a, g) => a + c.ability[g.kind] * g.len, 0) / 100 + (options[k]!.weather === c.ability.weather ? 1.5 : 0);
  let best = 0;
  for (let k = 1; k < options.length; k++) if (fit(k) > fit(best)) best = k;
  const base = { option: best, training: longestKind(options[best]!), food: c.ability.fav ?? 'aona' } as const;
  return c.stage === 'maiden' ? base : { ...base, tactic: 'senko' };
}

/** G1 クラスでは G1 の札を選ぶ、読みきった選び方（KAMO CUP（SG）に出られる、G1 を勝つカモを探す。D215）。 */
export function g1Pick(c: Career, key: string): TurnChoice {
  if (c.stage !== 'kessho') return oraclePick(c, key);
  const options = raceOptions(c, key);
  const k = Math.max(
    0,
    options.findIndex((o) => o.grade === 'kessho'),
  );
  return { option: k, training: longestKind(options[k]!), food: c.ability.fav ?? 'aona', tactic: 'senko' };
}
