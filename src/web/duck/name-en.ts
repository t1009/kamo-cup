/**
 * 英語の画面で、相手のカモの日本語の名前をローマ字にする（D460。辛口レビューの「実況の主役の名前が読めない」）。
 * かなは wanakana で変え（英語の画面だけが読み込む）、名前に使っている漢字だけ、読みの表を持つ。表にない漢字の名前（人がつけた名前）は、そのままにする。
 */
import { lang } from './i18n.ts';

/** 名前に使っている漢字の読み（長いものから先に置きかえる）。 */
const READINGS: readonly (readonly [string, string])[] = [
  ...Object.entries({
    小春: 'コハル',
    若葉: 'ワカバ',
    夕凪: 'ユウナギ',
    朝凪: 'アサナギ',
    水玉: 'ミズタマ',
    雪見: 'ユキミ',
    星見: 'ホシミ',
    月見: 'ツキミ',
    花火: 'ハナビ',
    風車: 'カザグルマ',
    浮雲: 'ウキグモ',
    青空: 'アオゾラ',
    小川: 'オガワ',
    春雨: 'ハルサメ',
    夏雲: 'ナツグモ',
    秋空: 'アキゾラ',
    冬晴: 'フユバレ',
    大一番: 'オオイチバン',
    一番星: 'イチバンボシ',
    早足: 'ハヤアシ',
    快速: 'カイソク',
    特急: 'トッキュウ',
    流星: 'リュウセイ',
    疾風: 'ハヤテ',
    迅雷: 'ジンライ',
    大波: 'オオナミ',
    大空: 'オオゾラ',
    兵衛: 'ベエ',
    之丞: 'ノジョウ',
    丸: 'マル',
    太: 'タ',
    助: 'スケ',
    蔵: 'ゾウ',
    子: 'コ',
    介: 'スケ',
    坊: 'ボウ',
    吉: 'キチ',
    平: 'ヘイ',
    郎: 'ロウ',
    美: 'ミ',
    号: 'ゴウ',
  }),
].toSorted((a, b) => b[0].length - a[0].length);

/** かな（ひらがな・カタカナ・のばす棒）だけか。 */
const KANA_ONLY = /^[ぁ-ゖァ-ヺー]+$/;

/** かなをローマ字にする関数（読み込むまでは、そのまま返す）。 */
let toRomaji = (kana: string): string => kana;
/** ローマ字にする道具を読み込む（つながらなければ、日本語の名前のまま）。 */
export async function loadRomaji(): Promise<void> {
  try {
    const tool = await import('wanakana');
    toRomaji = (kana) => {
      const word = tool.toRomaji(kana);
      return word.charAt(0).toUpperCase() + word.slice(1);
    };
  } catch {
    // 名前が日本語のままになるだけなので、遊びは止めない
  }
}

/** 名前をローマ字に（読み方の分からない名前・英語の名前は、そのまま）。 */
export function inRomaji(name: string): string {
  let kana = name;
  for (const [kanji, reading] of READINGS) kana = kana.replaceAll(kanji, reading);
  if (!KANA_ONLY.test(kana)) return name;
  const word = toRomaji(kana);
  return word === kana ? name : word;
}

/** 画面に出す名前（英語の画面だけローマ字）。 */
export const shownName = (name: string): string => (lang === 'en' ? inRomaji(name) : name);

/** 名前を変えるのに要る、出走表の1羽と、レースの結果。 */
interface Named {
  lane: number;
  name: string;
  isPlayer?: boolean;
}
interface Told {
  events: readonly { text: string }[];
}

/** 出走表の相手の名前と、実況の中のその名前を、ローマ字にそろえる（自分のカモの名前は、つけたとおり）。 */
export function romajiRace<F extends Named, R extends Told>(field: readonly F[], result: R): { field: F[]; result: R } {
  const names = new Map(field.filter((duck) => !duck.isPlayer).map((duck) => [String(duck.lane), duck.name]));
  // 実況は、かならず「〇番 名前」と呼ぶ。そこだけを変える（相手の名前が「カモ」だと、「前のカモの背中」まで変わっていた）
  const say = (text: string): string => {
    let name: string | undefined;
    let said = '';
    for (const part of text.split(/(?<=\d番 )/u)) {
      said += name && part.startsWith(name) ? inRomaji(name) + part.slice(name.length) : part;
      name = names.get(/(\d{1,2})番 $/u.exec(part)?.[1] ?? '');
    }
    return said;
  };
  return {
    field: field.map((duck) => (duck.isPlayer ? duck : { ...duck, name: inRomaji(duck.name) })),
    result: { ...result, events: result.events.map((event) => ({ ...event, text: say(event.text) })) },
  };
}
