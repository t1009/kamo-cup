/**
 * 毎日の投稿の下書きを取ってくる（運営用。P2・D180）。文（.txt）と予告カードの絵（.png）をフォルダに書き出す。
 * 自動では投稿しない。運営は中身を見て、公式アカウントに貼るだけ。
 * 使い方（PowerShell）:
 *   $env:KAMO_URL = 'https://（公開した URL）'; $env:ADMIN_TOKEN = '（.env の ADMIN_TOKEN）'; npm run daily-post -- [YYYY-MM-DD] [出力のフォルダ]
 * 日付を省くと今日（日本時間）。出力のフォルダの既定は daily-post（git には入れない）。トークンはコードに書かず、環境変数で渡す。
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { log } from '../src/server/log.ts';

const base = process.env.KAMO_URL ?? 'http://localhost:8787';
const token = process.env.ADMIN_TOKEN;
const args = process.argv.slice(2);
const date = args.find((a) => /^\d{4}-\d{2}-\d{2}$/.test(a));
const out = args.find((a) => a !== date) ?? 'daily-post';
if (!token) {
  log.error('ADMIN_TOKEN を環境変数で渡してください');
  process.exit(1);
}

const res = await fetch(`${base}/api/admin/kamo/daily-post${date ? `?date=${date}` : ''}`, { headers: { authorization: `Bearer ${token}` } });
if (!res.ok) {
  log.error(`下書きを読めませんでした（${res.status}）: ${await res.text().catch(() => '')}`);
  process.exit(1);
}
const post = (await res.json()) as { date: string; text: string; image: string };
// 絵は公開の URL から取る（手元のサーバーで試すときは、KAMO_URL の側から取る）
const img = await fetch(post.image.replace(/^https?:\/\/[^/]+/, base));
if (!img.ok) {
  log.error(`予告カードの絵を読めませんでした（${img.status}）`);
  process.exit(1);
}
mkdirSync(out, { recursive: true });
const txt = join(out, `${post.date}.txt`);
const png = join(out, `${post.date}.png`);
writeFileSync(txt, `${post.text}\n`);
writeFileSync(png, new Uint8Array(await img.arrayBuffer()));
process.stdout.write(`${post.text}\n\n`);
log.info(`下書きを書き出しました: ${resolve(txt)} と ${resolve(png)}`);
