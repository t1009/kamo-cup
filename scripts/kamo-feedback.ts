/**
 * 遊んだ人のひとことを読む（運営用。D185）。新しい順に、日付・画面・送った人の印の頭・文を出す。
 * 使い方（PowerShell）:
 *   $env:KAMO_URL = 'https://（公開した URL）'; $env:ADMIN_TOKEN = '（.env の ADMIN_TOKEN）'; npx tsx scripts/kamo-feedback.ts 7
 * 引数は日数（既定 7）。トークンはコードに書かず、環境変数で渡す。
 */
import { log } from '../src/server/log.ts';

const base = process.env.KAMO_URL ?? 'http://localhost:8787';
const token = process.env.ADMIN_TOKEN;
const days = Number(process.argv[2] ?? 7);
if (!token) {
  log.error('ADMIN_TOKEN を環境変数で渡してください');
  process.exit(1);
}
const res = await fetch(`${base}/api/admin/kamo/feedback?days=${days}`, { headers: { authorization: `Bearer ${token}` } });
if (!res.ok) {
  log.error(`読めませんでした（${res.status}）`);
  process.exit(1);
}
const rows = (await res.json()) as Array<{ date: string; screen: string; who: string; text: string }>;
if (!rows.length) process.stdout.write(`この${days}日のひとことは、まだありません\n`);
for (const r of rows) process.stdout.write(`${r.date}  [${r.screen || '画面の名前なし'}]  ${r.who}\n  ${r.text.replace(/\n/g, '\n  ')}\n\n`);
