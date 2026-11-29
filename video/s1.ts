/**
 * 説明のショート S1「どこが得意？」（約25秒。docs/sample/video-plan.pdf の S1。D347）の台本。
 * 陸・水・空のレースで「このカモ、どこが得意？」と問いかけ、読みメモの「？」→ 調教の手ごたえ → 引退の読み当て → 3/3 で答える → 答えが載った引退カード。
 * 材料は scripts/remotion-rec.ts の録画（s1。字幕を重ねていないので、上のほうも切り出せる）。
 */
import type { Short } from './kit.ts';

/** 録画のレースの絵（コースの名前・区間の帯・レース）の切り出し。 */
const RACE = { x: 0, y: 100, w: 360, h: 330 };

/** S1 の台本（字幕は2行まで。1行10字ほど）。 */
export const S1: Short = {
  id: 's1',
  top: 0,
  end: '遊び方の全部は\n関連動画で',
  scenes: [
    { id: 'race', caption: 'このカモ、\nどこが得意？', mark: 'race2', plus: 0.5, sec: 3, crop: RACE, zoom: 1, se: [{ file: 'start', at: 0 }] },
    { id: 'water', caption: '陸・水・空\n得意は隠れている', mark: 'race2', plus: 5.5, sec: 2.5, crop: RACE, zoom: 1 },
    { id: 'memo', caption: 'はじめは\n陸？ 水？ 空？', mark: 'memo', plus: 0.2, sec: 2.5, crop: { x: 0, y: 100, w: 360, h: 280 }, zoom: 1 },
    { id: 'train', caption: '得意そうな区間を\n調教して', mark: 'train', plus: 0.2, sec: 2.5, crop: { x: 0, y: 10, w: 360, h: 160 }, zoom: 1 },
    { id: 'feel', caption: '手ごたえで読む', mark: 'feel', plus: 0, sec: 2.5, crop: { x: 0, y: 60, w: 360, h: 150 }, zoom: 1 },
    { id: 'quiz', caption: '引退したら\n読み当て', mark: 'quiz', plus: 2.4, sec: 3, crop: { x: 0, y: 100, w: 360, h: 215 }, zoom: 1 },
    {
      id: 'hits',
      caption: '読み当て 3/3！',
      mark: 'hits',
      plus: 0.2,
      sec: 3,
      crop: { x: 0, y: 100, w: 360, h: 400 },
      zoom: 1,
      freeze: true,
      se: [{ file: 'reward', at: 0 }],
    },
    // 答えは引退カードにも載る（D355）
    {
      id: 'card',
      caption: '当てた答えは\n引退カードに',
      mark: 'card',
      plus: 1.5,
      sec: 3,
      crop: { x: 0, y: 90, w: 360, h: 190 },
      zoom: 1,
      se: [{ file: 'card', at: 0 }],
    },
  ],
};
