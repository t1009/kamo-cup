/**
 * 今週のイベントと、明日の卵の予告のテスト。
 */
import { describe, expect, it } from 'vitest';
import { EVENTS, weekEvent, weekStart, nextDate } from '../src/core/duckevent.ts';
import { eggTeaser, newCareer, raceOptions, type Career } from '../src/core/duckrace.ts';
import { EN } from '../src/web/duck/strings-en.ts';

describe('今週のイベント', () => {
  it('週（月曜はじまり）の中は同じイベントで、次の週は次のイベント', () => {
    expect(weekStart('2026-11-14')).toBe('2026-11-09');
    expect(weekStart('2026-11-16')).toBe('2026-11-16');
    expect(weekEvent('2026-11-09').id).toBe(weekEvent('2026-11-15').id);
    const i = EVENTS.findIndex((e) => e.id === weekEvent('2026-11-15').id);
    expect(weekEvent('2026-11-16').id).toBe(EVENTS[(i + 1) % EVENTS.length]!.id);
    expect(nextDate('2026-11-30')).toBe('2026-12-01');
  });

  it('イベントの天気・コースが、ほかより出やすい', () => {
    // 雨の週（2026-11-09 の週）と、空まつり（その次の週）。寄せるのは3つのうち1つ目だけ（ふだんは雨 1/3、1つのコース 1/5）
    const count = (date: string, hit: (o: ReturnType<typeof raceOptions>[number]) => boolean) => {
      let n = 0;
      let all = 0;
      for (let i = 0; i < 300; i++) {
        // 今週の卵のレース表は全員おなじ（D116）なので、その人だけの表になるおかわりの卵で数える
        const c: Career = { ...newCareer(date, `p${i}`, 1), races: [{ stage: 'maiden', place: 3, training: 'run', splits: [1, 1, 1] }] };
        for (const o of raceOptions(c, `p${i}`)) {
          all++;
          if (hit(o)) n++;
        }
      }
      return n / all;
    };
    expect(weekEvent('2026-11-12').weather).toBe('ame');
    expect(count('2026-11-12', (o) => o.weather === 'ame')).toBeGreaterThan(0.4);
    expect(weekEvent('2026-11-19').courses).toEqual(['okujo']);
    expect(count('2026-11-19', (o) => o.course.id === 'okujo')).toBeGreaterThan(0.26);
  });

  it('どの週・どの鍵でも、選べるレースは3つとも別のコースで、欠けない（イベントのコース寄せで落ちない）', () => {
    // 6週分のイベントを1周、各週 200 の鍵で
    for (let w = 0; w < EVENTS.length; w++) {
      const d = new Date(Date.parse('2026-11-10T00:00:00Z') + w * 7 * 86400e3).toISOString().slice(0, 10);
      for (let i = 0; i < 200; i++) {
        const c: Career = { ...newCareer(d, `q${i}`), races: [{ stage: 'maiden', place: 3, training: 'run', splits: [1, 1, 1] }] };
        const opts = raceOptions(c, `q${i}`);
        expect(opts).toHaveLength(3);
        expect(opts.every((o) => !!o.course?.id)).toBe(true);
        expect(new Set(opts.map((o) => o.course.id)).size).toBe(3);
      }
    }
  });

  it('イベントと予告の文は、すべて英語の辞書にある', () => {
    const words = [...EVENTS.flatMap((e) => [e.name, e.note])];
    for (let d = 0; d < 60; d++) words.push(eggTeaser(nextDate(`2026-11-${String(10 + (d % 20)).padStart(2, '0')}`), `p${d}`));
    expect(words.filter((w) => !(w in EN))).toEqual([]);
  });
});
