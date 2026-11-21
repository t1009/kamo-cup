/**
 * PWA（D148）: Service Worker の登録・ホーム画面に置く案内・毎晩20時20分ごろの通知。
 * 画面の文と置き場所は main.ts。ここは仕組みだけ（どのブラウザでも、使えなければ静かに何もしない）。
 */

/** Chrome・Edge（Android・パソコン）が出す「ホーム画面に置ける」の合図。標準の型にないので、使う分だけ書く。 */
interface InstallPromptEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

let deferred: InstallPromptEvent | null = null;
let onInstallable: (() => void) | null = null;
const LATER_KEY = 'kamo_install_later';

/**
 * 起動のときに1回: 合図を受け取る用意と、Service Worker の登録。言葉は通知の文に使う。
 * @param onUpdate 開いたままのあいだに新しい版に替わったときに呼ぶ（画面が古いことを知らせる。R9）
 */
export function initPwa(lang: 'ja' | 'en', onUpdate?: () => void): void {
  window.addEventListener('beforeinstallprompt', (e) => {
    // ブラウザの小さな案内は出さず、引退のあとの欄で案内する
    e.preventDefault();
    deferred = e as InstallPromptEvent;
    onInstallable?.();
  });
  window.addEventListener('appinstalled', () => {
    deferred = null;
  });
  if (!('serviceWorker' in navigator)) return;
  // 開発用の画面（vite の 5173）には sw.js がない
  if (location.port === '5173') return;
  // 古い版の画面（R9）: 開いたままの画面のあいだに新しい版が出て、新しい Service Worker に替わったら知らせる（はじめて入ったときは知らせない）
  const had = !!navigator.serviceWorker.controller;
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (had) onUpdate?.();
  });
  navigator.serviceWorker
    .register('/sw.js')
    .then((reg) => {
      // 画面に戻ってきたとき（ホーム画面のアプリを開き直したときなど）に、新しい版がないか見る
      document.addEventListener('visibilitychange', () => {
        if (document.visibilityState === 'visible') reg.update().catch(() => undefined);
      });
      return navigator.serviceWorker.ready;
    })
    .catch(() => undefined);
}

/** ホーム画面から開いている（アプリのように開いている）。 */
export function isStandalone(): boolean {
  return matchMedia('(display-mode: standalone)').matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
}

/** iPhone・iPad（iPad はパソコンの顔をするので、触れる画面で見分ける）。 */
export function isIos(): boolean {
  return /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.userAgent.includes('Macintosh') && navigator.maxTouchPoints > 1);
}

/** ホーム画面に置く方法（prompt: ボタンで置ける／ios: 共有ボタンから／null: 置けない・もう置いた・あとでにした）。 */
export type InstallWay = 'prompt' | 'ios' | null;
/** いまホーム画面に置けるかと、その方法を返す。 */
export function installWay(): InstallWay {
  if (isStandalone() || laterChosen()) return null;
  if (deferred) return 'prompt';
  if (isIos()) return 'ios';
  return null;
}

/** あとで置けるようになったら（合図が遅れて来たら）呼ぶ。 */
export function whenInstallable(cb: (() => void) | null): void {
  onInstallable = cb;
}

/** ブラウザの「ホーム画面に置く」を出す。置いたら true。 */
export async function promptInstall(): Promise<boolean> {
  const d = deferred;
  if (!d) return false;
  deferred = null;
  await d.prompt();
  return (await d.userChoice).outcome === 'accepted';
}

/** 「あとで」を選んだ（この端末では、もう案内しない）。 */
export function chooseLater(): void {
  try {
    localStorage.setItem(LATER_KEY, '1');
  } catch {
    /* その場だけ */
  }
}
/** 前に「あとで」を選んだか（保存できない端末では選んでいないことにする）。 */
function laterChosen(): boolean {
  try {
    return localStorage.getItem(LATER_KEY) === '1';
  } catch {
    return false;
  }
}
