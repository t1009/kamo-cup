/**
 * KAMO CUP の Service Worker（PWA。D148）。scripts/build-sw.ts が esbuild で dist/sw.js にする。
 * - 画面の本体（ビルドで名前に印のついた /assets/*）は入れたときにしまい、2回目からはすぐ開く。
 * - ページ（ナビゲーション）はネットを先に。つながらなければ、しまっておいた画面（/duck.html）を出す（端末だけで遊べる）。
 * - 絵・音・字（Google Fonts）は、しまったものを先に出し、裏で新しくする。
 * - /api・/og・/auth は触らない（結果はいつもサーバーから）。
 * - 毎時の予想レースの発走の通知（中身なし。D261）が来たら、決まった文を出す。言葉は画面から教わったもの（ja / en）。押すと予想の画面を開く。
 */

/** ビルドのときに差し込む: しまうファイルの一覧と版。 */
declare const __PRECACHE__: string[];
declare const __VERSION__: string;

// Service Worker の型（画面の型 DOM と混ざらないよう、使う分だけここで書く）
interface ExtendableEvt extends Event {
  waitUntil(p: Promise<unknown>): void;
}
interface FetchEvt extends ExtendableEvt {
  request: Request;
  respondWith(r: Response | Promise<Response>): void;
}
interface MessageEvt extends ExtendableEvt {
  data: unknown;
}
interface NotificationEvt extends ExtendableEvt {
  notification: { close(): void; data: unknown };
}
interface WindowClientLike {
  url: string;
  focus(): Promise<unknown>;
  navigate(url: string): Promise<WindowClientLike | null>;
}
interface SwScope {
  location: Location;
  registration: {
    showNotification(
      title: string,
      opts: { body: string; icon: string; badge?: string; tag: string; renotify?: boolean; data: unknown; lang: string },
    ): Promise<void>;
  };
  clients: {
    claim(): Promise<void>;
    matchAll(o: { type: 'window'; includeUncontrolled: boolean }): Promise<WindowClientLike[]>;
    openWindow(url: string): Promise<unknown>;
  };
  skipWaiting(): Promise<void>;
  addEventListener(t: 'install' | 'activate' | 'push', f: (e: ExtendableEvt) => void): void;
  addEventListener(t: 'fetch', f: (e: FetchEvt) => void): void;
  addEventListener(t: 'message', f: (e: MessageEvt) => void): void;
  addEventListener(t: 'notificationclick', f: (e: NotificationEvt) => void): void;
}
const sw = self as unknown as SwScope;

const SHELL = `kamo-shell-${__VERSION__}`;
const RUNTIME = 'kamo-runtime';
const META = 'kamo-meta';
const LANG_KEY = '/__kamo_lang';
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);
/** 通知の文（いつも同じ。中身のない通知なので、ここで出す。D261）。 */
const NOTE = {
  ja: { title: 'KAMO CUP 発走！', body: '予想したレースが発走しました。押すと、レースと結果を見られます' },
  en: { title: 'KAMO CUP: they are off!', body: 'The race you picked has started. Tap to watch it and see the result.' },
};
/** 通知を押したときに開く画面（予想の画面）。 */
const OPEN_URL = '/duck.html?from=push';

sw.addEventListener('install', (e) => {
  e.waitUntil(
    caches
      .open(SHELL)
      .then((c) => c.addAll(__PRECACHE__))
      .then(() => sw.skipWaiting()),
  );
});

sw.addEventListener('activate', (e) => {
  // 古い版の画面のしまい場所を消す（絵・音のしまい場所と言葉は残す）
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith('kamo-shell-') && k !== SHELL).map((k) => caches.delete(k))))
      .then(() => sw.clients.claim()),
  );
});

/** ネットを先に。つながらなければ、しまっておいた画面。 */
async function page(req: Request): Promise<Response> {
  try {
    return await fetch(req);
  } catch {
    const hit = (await caches.match('/duck.html')) ?? (await caches.match('/'));
    if (!hit) return Response.error();
    // 転送のあとの応答は、ページにそのまま使えないので作り直す
    return new Response(hit.body, { status: 200, headers: hit.headers });
  }
}

/** しまったものを先に（なければネットから取って、しまう）。 */
async function cacheFirst(req: Request): Promise<Response> {
  const hit = await caches.match(req);
  if (hit) return hit;
  const res = await fetch(req);
  if (res.ok) {
    const copy = res.clone();
    void caches.open(RUNTIME).then((c) => c.put(req, copy));
  }
  return res;
}

/** しまったものを先に出し、裏で新しくする。 */
async function staleWhileRevalidate(req: Request, wait: (p: Promise<unknown>) => void): Promise<Response> {
  const cache = await caches.open(RUNTIME);
  const hit = await cache.match(req);
  const fresh = fetch(req).then((res) => {
    if (res.ok || res.type === 'opaque') void cache.put(req, res.clone());
    return res;
  });
  if (hit) {
    wait(fresh.catch(() => undefined));
    return hit;
  }
  return fresh;
}

sw.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin === sw.location.origin) {
    if (req.mode === 'navigate') {
      e.respondWith(page(req));
      return;
    }
    // プレスキット（D181）は記事を書く人のためのもので大きいので、しまわない
    if (/^\/(api|og|auth|press)\//.test(url.pathname) || url.pathname === '/sw.js') return;
    if (url.pathname.startsWith('/assets/')) {
      e.respondWith(cacheFirst(req));
      return;
    }
    // 音は途中から読む（Range）ことがあるので、しまわない
    if (req.headers.has('range')) return;
    e.respondWith(staleWhileRevalidate(req, (p) => e.waitUntil(p)));
    return;
  }
  if (FONT_HOSTS.has(url.hostname)) e.respondWith(staleWhileRevalidate(req, (p) => e.waitUntil(p)));
});

// 画面から言葉を教わる（通知の文に使う）
sw.addEventListener('message', (e) => {
  const d = e.data as { type?: unknown; lang?: unknown } | null;
  if (d?.type === 'lang' && (d.lang === 'ja' || d.lang === 'en')) {
    const lang = d.lang;
    e.waitUntil(caches.open(META).then((c) => c.put(LANG_KEY, new Response(lang))));
  }
});

// 同じ tag の通知が残っていても、新しいレースのたびに鳴らす（renotify。D275。前は2回目から音もふるえもなかった）
sw.addEventListener('push', (e) => {
  e.waitUntil(
    (async () => {
      const hit = await (await caches.open(META)).match(LANG_KEY);
      const lang = (await hit?.text()) === 'en' ? 'en' : 'ja';
      const t = NOTE[lang];
      await sw.registration.showNotification(t.title, {
        body: t.body,
        icon: '/kamo-icon-192.png',
        tag: 'kamo-race',
        renotify: true,
        data: { url: OPEN_URL },
        lang,
      });
    })(),
  );
});

sw.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil(
    (async () => {
      const list = await sw.clients.matchAll({ type: 'window', includeUncontrolled: true });
      const open = list.find((c) => new URL(c.url).origin === sw.location.origin);
      // 先に予想の画面へ移してから前に出す（D275。先に前に出すと、押した手ごたえを使い切って、新しく開けないことがある）
      // この Service Worker の管理下にないタブは navigate できない。そのときは新しく開く
      const moved = open ? await open.navigate(OPEN_URL).catch(() => null) : null;
      if (moved) return moved.focus().catch(() => null);
      return sw.clients.openWindow(OPEN_URL);
    })(),
  );
});
