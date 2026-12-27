/**
 * どこでやめているかを数える出来事を、サーバーに送る（D391 で main.ts から分けた）。
 */
import type { LifeKind, SourceKind, ViaKind } from '../../core/duckcount.ts';

/** 自動の見回り（検索エンジン・広告の審査・SNS のリンクの下見など）の名前。 */
// 語の切れ目で見る（D275。「Cubot」のような端末の名前を外さないように。「preview」は人のブラウザにも入るので外した）
const BOT_UA = /bot\/|bot;|\bbot\b|crawl|spider|slurp|mediapartners|lighthouse|facebookexternalhit|embedly|inspectiontool|googleother/i;

/** 画面から送れる出来事の名前（サーバーの COUNT_EVENTS と同じ。src/server/kamocount.ts）。 */
type CountName =
  | 'open'
  | 'land'
  | 'land_play'
  | 'hatch'
  | 'race1'
  | 'race2'
  | 'retire'
  | 'share'
  | 'final_pick'
  | 'duel_run'
  | 'egg_view'
  | 'child_egg'
  | 'egg_tap'
  | 'touch'
  | LifeKind
  | SourceKind
  | ViaKind;

/** 数える出来事を送り、返事が来たら（送れなくても）終わる約束を返す。続けて送るものの順番をそろえるときに使う。 */
export async function sendCount(name: CountName): Promise<void> {
  // 検索エンジンなどの自動の見回りは数えない（D270。人の数を見たいので）
  if (BOT_UA.test(navigator.userAgent)) return;
  // 自動操作のブラウザ（navigator.webdriver）も数えない（D303。画面の見えない自動のブラウザが、ブラウザのふりをして画面を動かし、人として数えに入っていた）
  if (navigator.webdriver) return;
  try {
    await fetch('/api/kamo/ev', {
      method: 'POST',
      credentials: 'same-origin',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ name }),
      keepalive: true,
    });
  } catch {
    /* 数えられなくても遊びは続ける */
  }
}

/**
 * どこでやめているかを数える出来事を送る（D099。返事は待たない。送れなくても遊びは止めない）。
 * 1人1日1回だけ数えるので、何度呼んでもよい。
 */
export function count(name: CountName): void {
  void sendCount(name);
}
