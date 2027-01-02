/**
 * 画面を開いたまま、日本の日付が変わったときの見分け（D464）。
 * 夜に開いた画面を次の朝にそのまま使うと、前の日の卵を割ってしまい、出走のときにサーバーに断られていた。
 */
import { ISO_DATE_LEN, JST_OFFSET_MS, NEW_DAY_CHECK_MS, STALE_AFTER_MS } from './timing.ts';

/** この端末の時計での、日本の日付（YYYY-MM-DD）。ago ミリ秒前の日付も見られる。 */
export function jstToday(ago = 0): string {
  return new Date(Date.now() - ago + JST_OFFSET_MS).toISOString().slice(0, ISO_DATE_LEN);
}

/** 画面の日付 day が、もう前の日か。kind は、卵の画面か、カモがいるか（カモは、サーバーが前の日の1戦を受け付けるあいだは、続けて走れる。D117）。 */
export function staleDay(day: string, kind: keyof typeof STALE_AFTER_MS): boolean {
  return jstToday(STALE_AFTER_MS[kind]) > day;
}

/** 前の日のままで、手があいているとき（due）に、renew を呼ぶ。見えているあいだは間をおいて見て、隠れていたら戻ってきたときに見る。1日に1回だけ。 */
export function watchNewDay(due: () => boolean, renew: () => void): void {
  let renewedOn = '';
  const check = (): void => {
    if (document.visibilityState !== 'visible' || renewedOn === jstToday() || !due()) return;
    renewedOn = jstToday();
    renew();
  };
  document.addEventListener('visibilitychange', check);
  globalThis.addEventListener('pageshow', check);
  globalThis.setInterval(check, NEW_DAY_CHECK_MS);
}
