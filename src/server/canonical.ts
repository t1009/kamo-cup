/**
 * 正式なアドレスへの案内（D249）。kamocup.app を買った（AdSense に出すには、自分のドメインが要る）。
 * 古いアドレス（〇〇.workers.dev）でページを開いた人は、正式なアドレスの同じページへ 301 で案内する。
 * API・ログインの戻り先・OGP の画像・作ったファイルは案内しない（古いアドレスで開いたままの画面や、前にシェアした画像がそのまま動くように）。
 */

/** 案内しない道（先頭がこれで始まるもの）。 */
const KEEP_PREFIXES = ['/api/', '/auth/', '/og/', '/assets/'] as const;
/** 案内しない、ひとつだけのファイル（Service Worker とその道具。古いアドレスに入れたアプリが、自分を新しくできるように）。 */
const KEEP_FILES = ['/sw.js', '/manifest.webmanifest', '/robots.txt'] as const;
/** 恒久的な移動（検索や広告の会社にも、正式なアドレスはこちらと伝える）。 */
const MOVED_PERMANENTLY = 301;

/** 古いアドレスのページなら、案内先（301 と行き先）。案内しないなら null。publicOrigin は正式なアドレス（https://kamocup.app）。 */
export function canonicalRedirect(url: URL, method: string, publicOrigin: string): { status: number; location: string } | null {
  if (method !== 'GET' && method !== 'HEAD') return null;
  if (url.origin === publicOrigin || !url.hostname.endsWith('.workers.dev')) return null;
  if (KEEP_PREFIXES.some((p) => url.pathname.startsWith(p)) || (KEEP_FILES as readonly string[]).includes(url.pathname)) return null;
  return { status: MOVED_PERMANENTLY, location: `${publicOrigin}${url.pathname}${url.search}` };
}
