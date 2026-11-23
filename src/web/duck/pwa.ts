/**
 * PWA（D148）: Service Worker の登録・ホーム画面に置く案内・毎時の予想レースの発走の通知（D261）。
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
/** Service Worker の準備を待つ時間（ミリ秒）。過ぎたら通知は使えないものとする。 */
const SW_READY_WAIT_MS = 3000;
/** Base64 の文字の区切り（4文字ずつ。足りない分を = で埋める）。 */
const B64_BLOCK = 4;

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
    .then((r) => r.active?.postMessage({ type: 'lang', lang }))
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

/**
 * 通知の状態。unsupported: 使えない（鍵がない・ブラウザが対応していない）／need-install: iPhone でホーム画面に置けば使える／
 * denied: ブラウザの設定で止められている／off: 受け取っていない／on: 受け取っている。
 */
export type PushState = 'unsupported' | 'need-install' | 'denied' | 'off' | 'on';

let keyCache: Promise<string | null> | null = null;
/** サーバーの公開鍵（通知を使わない設定なら null）。 */
function serverKey(): Promise<string | null> {
  keyCache ??= fetch('/api/kamo/push', { credentials: 'same-origin' })
    .then(async (r) => {
      const k = r.ok ? ((await r.json()) as { key?: unknown }).key : null;
      return typeof k === 'string' && k ? k : null;
    })
    .catch(() => {
      // 通信の失敗は覚えない（D275。前は一度つながらないと、開き直すまで「使えない」のままだった）
      keyCache = null;
      return null;
    });
  return keyCache;
}

/** 登録済みの Service Worker（3秒待っても準備ができなければ null）。 */
async function registration(): Promise<ServiceWorkerRegistration | null> {
  if (!('serviceWorker' in navigator)) return null;
  return Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(() => r(null), SW_READY_WAIT_MS))]);
}

let synced = false;
/** 通知のいまの状態を返す。受け取っているなら、開いたときに1回だけ送り先をサーバーに送り直す。 */
export async function pushState(lang: 'ja' | 'en'): Promise<PushState> {
  if (!(await serverKey())) return 'unsupported';
  if (!('PushManager' in window) || typeof Notification === 'undefined') return isIos() && !isStandalone() ? 'need-install' : 'unsupported';
  if (Notification.permission === 'denied') return 'denied';
  const reg = await registration();
  if (!reg) return 'unsupported';
  const sub = await reg.pushManager.getSubscription();
  if (!sub) return 'off';
  // 受け取っているなら、開いたときに1回、送り先と言葉をサーバーに送り直す（消えていたら戻る）
  if (!synced) {
    synced = true;
    void postSub('/api/kamo/push/subscribe', { endpoint: sub.endpoint, lang });
  }
  return 'on';
}

/** 通知を受け取る（ブラウザの許可を聞く）。終わったあとの状態を返す。 */
export async function pushOn(lang: 'ja' | 'en'): Promise<PushState> {
  const key = await serverKey();
  const reg = await registration();
  if (!key || !reg) return 'unsupported';
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') return perm === 'denied' ? 'denied' : 'off';
  const sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: fromB64url(key) });
  if (!(await postSub('/api/kamo/push/subscribe', { endpoint: sub.endpoint, lang }))) {
    await sub.unsubscribe().catch(() => undefined);
    throw new Error('subscribe');
  }
  synced = true;
  return 'on';
}

/** 通知をやめる。 */
export async function pushOff(): Promise<PushState> {
  const reg = await registration();
  const sub = await reg?.pushManager.getSubscription();
  if (sub) {
    await postSub('/api/kamo/push/unsubscribe', { endpoint: sub.endpoint });
    await sub.unsubscribe().catch(() => undefined);
  }
  return 'off';
}

/** 通知の送り先をサーバーに送る。届かなければ false。 */
async function postSub(path: string, body: unknown): Promise<boolean> {
  try {
    const r = await fetch(path, { method: 'POST', credentials: 'same-origin', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
    return r.ok;
  } catch {
    return false;
  }
}

/** サーバーの通知の鍵（URL 向けの Base64）をバイト列に戻す。subscribe にはこの形で渡す。 */
function fromB64url(s: string): Uint8Array<ArrayBuffer> {
  const b = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((B64_BLOCK - (s.length % B64_BLOCK)) % B64_BLOCK));
  const out = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) out[i] = b.charCodeAt(i);
  return out;
}
