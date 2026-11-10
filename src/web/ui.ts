/** 画面の共通部品（ドット絵、エスケープ、API、時刻）。 */
import { PALETTES, SPRITES } from '../generated/art.ts';
import { spriteToSvg, sceneToSvg } from '../pixel/svg.ts';
import { buildScene, type SceneKind } from '../pixel/scenes.ts';

/** 画面のパレット（第2回 案A「深夜の実況席」、D049）。 */
export const COLORS = PALETTES.jikkyo!.colors;

/** パレットを CSS 変数にする（色の定義は assets/palettes.json の1か所だけ）。 */
export function applyPalette(): void {
  for (const [k, v] of Object.entries(COLORS)) document.documentElement.style.setProperty(`--${k}`, v);
}

/** HTML に入れる文字のエスケープ。 */
export function esc(s: unknown): string {
  return String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

/**
 * ドット絵の SVG。
 * @param on 'dark' のとき線を白に（暗い背景の上の線だけのアイコン用）
 */
export function px(id: string, scale = 3, opts: { on?: 'dark' | 'cream'; flip?: boolean; title?: string; gray?: boolean } = {}): string {
  const s = SPRITES[id];
  if (!s) return '';
  const override: Record<string, string> = {};
  if (opts.on === 'dark') override.ink = 'white';
  if (opts.on === 'cream') override.ink = 'cream';
  if (opts.gray) Object.assign(override, { bark: 'dusk', wood: 'dusk', orange: 'stone', yellow: 'stone', red: 'stone', ink: 'night' });
  return `<span class="px">${spriteToSvg(s, COLORS, scale, { flip: opts.flip, override, title: opts.title ?? s.name })}</span>`;
}

/**
 * お題の場面の SVG と、答えを書く枠に重ねた文字（伏せ札なら「？」）。
 * @param answer 開いた札に書く答え
 */
export function scene(kind: string | null, fuse: boolean, answer: string, scale = 6): string {
  const sc = buildScene({ kind: (kind ?? 'tv') as SceneKind, fuse }, SPRITES);
  const t = sc.textBox;
  const text = fuse ? '？' : answer;
  const size = Math.max(10, Math.floor(Math.min(t.h * scale * 0.55, ((t.w * scale) / Math.max(2, [...text].length)) * 0.95)));
  return `<span class="scene-px" style="width:${sc.w * scale}px;height:${sc.h * scale}px"><span class="px">${sceneToSvg(sc.w, sc.h, sc.layers, COLORS, scale, fuse ? '答えを伏せた場面' : `答え「${text}」の場面`)}</span>
    <span class="scene-text dot" style="left:${t.x * scale}px;top:${t.y * scale}px;width:${t.w * scale}px;height:${t.h * scale}px;font-size:${size}px;color:var(--${t.ink})">${esc(text)}</span></span>`;
}

/** 端末ID（複数アカウント対策の手がかり。個人は特定しない）。 */
function deviceId(): string {
  try {
    let d = localStorage.getItem('mm_dev');
    if (!d) {
      d = crypto.randomUUID();
      localStorage.setItem('mm_dev', d);
    }
    return d;
  } catch {
    return '';
  }
}

/**
 * ブラウザの特徴（画面の大きさ・倍率・時間帯・CPU の数）。個人は特定しない。
 * 同じ回線の無関係な人どうしを見分けるための手がかりにだけ使う（サーバーではハッシュにして保存）。
 */
function clientHint(): string {
  try {
    return [screen.width, screen.height, devicePixelRatio, Intl.DateTimeFormat().resolvedOptions().timeZone, navigator.hardwareConcurrency ?? 0].join('x');
  } catch {
    return '';
  }
}

/** API を呼ぶ。失敗したら、サーバーの文言でエラーにする。 */
export async function api<T>(path: string, body?: unknown, headers: Record<string, string> = {}): Promise<T> {
  const res = await fetch(path, {
    method: body === undefined ? 'GET' : 'POST',
    headers: { 'content-type': 'application/json', 'x-device': deviceId(), 'x-client': clientHint(), ...headers },
    body: body === undefined ? undefined : JSON.stringify(body),
    credentials: 'same-origin',
  });
  const data = (await res.json().catch(() => ({}))) as T & { error?: string };
  if (!res.ok) throw new Error(data.error ?? 'うまくいきませんでした');
  return data;
}

/** お試し運用の数字のための記録（失敗しても遊ぶ邪魔をしない）。 */
export function track(kind: string, odaiId: number | null): void {
  void api('/api/event', { kind, odaiId }).catch(() => undefined);
}

/** サーバーの時計とのずれ（ミリ秒）。 */
let skew = 0;
export function syncClock(serverNowIso: string | undefined): void {
  if (serverNowIso) skew = Date.parse(serverNowIso) - Date.now();
}
export const now = () => Date.now() + skew;

export function remain(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  return `${Math.floor(s / 3600)}:${String(Math.floor((s % 3600) / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
}

/** 日本時間の「11月10日(火)」。 */
export function jpDate(dateJst: string): string {
  return `${Number(dateJst.slice(5, 7))}月${Number(dateJst.slice(8, 10))}日(${'日月火水木金土'[new Date(`${dateJst}T12:00:00Z`).getUTCDay()]})`;
}

/** 日本時間の「11/12 18:00」。 */
export function jpTime(isoStr: string): string {
  const d = new Date(Date.parse(isoStr) + 9 * 3600_000);
  return `${d.getUTCMonth() + 1}/${d.getUTCDate()} ${String(d.getUTCHours()).padStart(2, '0')}:${String(d.getUTCMinutes()).padStart(2, '0')}`;
}

/** 画面の下に一瞬出すお知らせ。 */
export function toast(msg: string): void {
  const t = document.createElement('div');
  t.className = 'toast';
  t.textContent = msg;
  document.body.appendChild(t);
  setTimeout(() => t.remove(), 2600);
}

/** 画面の差し替え。 */
export function mount(html: string): HTMLElement {
  const app = document.getElementById('app')!;
  app.innerHTML = html;
  window.scrollTo(0, 0);
  return app;
}

export const RESULT_LABEL: Record<string, string> = {
  hitori: 'ひとり当て', masaka: 'まさか当て', atari: '的中', hazure: 'はずれ', zenmetsu: '全員はずれ',
};

/** 分類ごとのアイコン。 */
export function categoryIcon(category: string | null): string {
  const id = category === '回数' ? 'icon-sei' : category === '秒数' ? 'icon-byou' : category === '第一声' ? 'icon-fukidashi' : 'icon-tokei';
  return px(id, 2, { on: 'dark' });
}
