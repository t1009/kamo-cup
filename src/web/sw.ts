/**
 * KAMO CUP の Service Worker（PWA。D148）。scripts/build-sw.ts が esbuild で dist/sw.js にする。
 * - 画面の本体（ビルドで名前に印のついた /assets/*）は入れたときにしまい、2回目からはすぐ開く。
 * - ページ（ナビゲーション）はネットを先に。つながらなければ、しまっておいた画面（/duck.html）を出す（端末だけで遊べる）。
 * - 絵・音・字（Google Fonts）は、しまったものを先に出し、裏で新しくする。
 * - /api・/og・/auth は触らない（結果はいつもサーバーから）。
 * - 毎晩の通知（中身なし）が来たら、決まった文を出す。言葉は画面から教わったもの（ja / en）。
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
interface WindowClientLike {
  url: string;
  focus(): Promise<unknown>;
  navigate(url: string): Promise<unknown>;
}
interface SwScope {
  location: Location;
  registration: {
    pushManager?: { getSubscription(): Promise<{ unsubscribe(): Promise<boolean> } | null> };
  };
  clients: {
    claim(): Promise<void>;
    matchAll(o: { type: 'window'; includeUncontrolled: boolean }): Promise<WindowClientLike[]>;
    openWindow(url: string): Promise<unknown>;
  };
  skipWaiting(): Promise<void>;
  addEventListener(t: 'install' | 'activate', f: (e: ExtendableEvt) => void): void;
  addEventListener(t: 'fetch', f: (e: FetchEvt) => void): void;
}
const sw = self as unknown as SwScope;

const SHELL = `kamo-shell-${__VERSION__}`;
const RUNTIME = 'kamo-runtime';
const FONT_HOSTS = new Set(['fonts.googleapis.com', 'fonts.gstatic.com']);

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
      .then(() => sw.clients.claim())
      // 毎晩の通知（D148）は D227 で外した。前に受け取る設定にした端末は、送り先を消す
      .then(() => sw.registration.pushManager?.getSubscription())
      .then((sub) => sub?.unsubscribe())
      .catch(() => undefined),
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
