/**
 * 録画の道具（scripts/duck-video.ts・remotion-rec.ts。D347）が共通に使う、撮影のサーバーとブラウザの手伝い。
 * 空のサーバー（DB はメモリ・時計を進められる）を起こす・起きるのを待つ・時計を進める・押した場所の印・ゆっくり押す・広告につながないブラウザ。
 */
import { chromium, type Browser, type Page } from 'playwright';
import { spawn, type ChildProcess } from 'node:child_process';
import { PALETTES, SPRITES } from '../src/generated/art.ts';
import { spriteToSvg } from '../src/pixel/svg.ts';
import { say } from './shorts-kit.ts';

/** 撮影のサーバーの管理用の合言葉（メモリの DB の、撮影のときだけのサーバー）。 */
const ADMIN = 'x';
/** サーバーが起きるのを待つ回数と間（ミリ秒）。 */
const READY_TRIES = 60;
const READY_WAIT_MS = 300;
/** 録画の倍率（CSS の1画素を、録画の何画素で撮るか）。 */
const REC_SCALE = 3;
/** 押した場所の指を出しておく時間（ミリ秒。見ている人が「押した」と分かる長さ）。 */
const TAP_MARK_MS = 700;
/** 押した場所の指（assets/sprites/tap-yubi.json）の、ドット1つの CSS の大きさと、指先（黄色のふちの内の、上の2ドットのまん中）の場所（ドット）。 */
const FINGER_DOT_PX = 3;
const FINGER_TIP = { x: 6, y: 1 };

/** 押した場所の指の絵（ゲームと同じパレット。整数倍の SVG を、画像の data URL に）。 */
function fingerImage(): { url: string; w: number; h: number } {
  const sprite = SPRITES['tap-yubi'];
  const colors = PALETTES.jikkyo?.colors;
  if (!sprite || !colors) throw new Error('押した場所の指の絵（tap-yubi）か、パレットがありません（npm run sprites）');
  const svg = spriteToSvg(sprite, colors, FINGER_DOT_PX, { title: '押した場所' });
  const rows = sprite.rows.length;
  const cols = Math.max(...sprite.rows.map((r) => r.length));
  return { url: `data:image/svg+xml;base64,${Buffer.from(svg).toString('base64')}`, w: cols * FINGER_DOT_PX, h: rows * FINGER_DOT_PX };
}
const FINGER = fingerImage();

/** 撮影のサーバーを起こす（DB は空。時計は at（ISO の時刻）にそろえ、あとから進められる。サーバーのエラーは画面に出す）。 */
export function startServer(options: { port: number; at: string | number; salt: string }): ChildProcess {
  const child = spawn(process.execPath, ['--import', 'tsx', 'src/server/node.ts'], {
    env: {
      ...process.env,
      PORT: String(options.port),
      DB_PATH: ':memory:',
      ADMIN_TOKEN: ADMIN,
      HASH_SALT: options.salt,
      RATE_LIMIT_PER_MIN: '10000',
      ALLOW_CLOCK: '1',
      CLOCK_OFFSET_MS: String((typeof options.at === 'number' ? options.at : Date.parse(options.at)) - Date.now()),
      KAMO_ADS: 'off',
      VAPID_PUBLIC_KEY: '',
      VAPID_PRIVATE_KEY: '',
    },
    stdio: ['ignore', 'ignore', 'pipe'],
  });
  child.stderr.on('data', (chunk: Buffer) => say(`サーバー: ${chunk.toString().trim()}`));
  return child;
}

/** サーバーが画面を返すまで待つ（サーバーが落ちたら止める。同じ番号のほかのサーバーに答えられて、ちがうサーバーで撮るのを防ぐ）。 */
export async function ready(base: string, child: ChildProcess): Promise<void> {
  for (let i = 0; i < READY_TRIES; i++) {
    if (child.exitCode !== null) throw new Error(`撮影のサーバーが落ちました（${base}。番号がほかと重なっていないか）`);
    try {
      if ((await fetch(`${base}/duck.html`)).ok) return;
    } catch {
      // 起動中
    }
    await new Promise((r) => setTimeout(r, READY_WAIT_MS));
  }
  throw new Error('サーバーが起きません');
}

/** サーバーの時計を ms ミリ秒進めて、いまの時刻（ミリ秒）を返す。 */
export async function addClock(base: string, ms: number): Promise<number> {
  const r = await fetch(`${base}/api/admin/clock`, {
    method: 'POST',
    headers: { authorization: `Bearer ${ADMIN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ addMs: Math.max(0, ms) }),
  });
  return Date.parse(((await r.json()) as { now: string }).now);
}

/**
 * 押した場所の指（ドット絵。D352。前は黄色い四角だった）。指先が押した場所に来るように置く。録画のときだけ、ページを開くたびに差し込む（画面のコードは変えない）。
 */
export const TAP_MARK = `(() => {
  const css = document.createElement('style');
  css.textContent = '.ktap{position:fixed;inset:auto;width:${String(FINGER.w)}px;height:${String(FINGER.h)}px;margin:-${String(FINGER_TIP.y * FINGER_DOT_PX)}px 0 0 -${String(FINGER_TIP.x * FINGER_DOT_PX)}px;padding:0;border:0;background:url(${FINGER.url}) no-repeat 0 0/100% 100%;image-rendering:pixelated;z-index:99999;pointer-events:none;overflow:visible}';
  const add = () => document.head.appendChild(css);
  if (document.head) add(); else document.addEventListener('DOMContentLoaded', add);
  document.addEventListener('pointerdown', (e) => {
    const d = document.createElement('div');
    d.className = 'ktap';
    d.popover = 'manual';
    d.style.left = e.clientX + 'px';
    d.style.top = e.clientY + 'px';
    document.body.appendChild(d);
    d.showPopover();
    setTimeout(() => d.remove(), ${String(TAP_MARK_MS)});
  }, true);
})();`;

/** 見えるところまで寄せて、少し待ってから押す（見ている人が追えるように。待ちはミリ秒）。 */
export async function tap(p: Page, sel: string, before: number, after: number): Promise<void> {
  const element = p.locator(sel).first();
  await element.scrollIntoViewIfNeeded();
  await p.waitForTimeout(before);
  await element.click();
  await p.waitForTimeout(after);
}

/**
 * 録画のブラウザ（Edge）を開く。広告のサーバーにはつながない（tests/e2e と同じ。読み込みの完了が遅れる）。
 * 画面の配信（CDP の Page.startScreencast）は、ふつうは CSS の大きさ（360×640）で届き、字や細い線が1倍の拡大で荒く見えた。
 * ブラウザごと3倍にすると、本当の 1080×1920 で届く（D351）。
 */
export function launchRecBrowser(): Promise<Browser> {
  return chromium.launch({
    channel: 'msedge',
    args: [
      `--force-device-scale-factor=${String(REC_SCALE)}`,
      '--host-resolver-rules=MAP pagead2.googlesyndication.com 127.0.0.1, MAP *.googlesyndication.com 127.0.0.1',
    ],
  });
}
