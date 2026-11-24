/**
 * 運営（持ち主）の端末を数えから外す印をつける・外す・一覧を見る（運営用。D321）。
 * 使い方（PowerShell）:
 *   $env:KAMO_URL = 'https://kamocup.app'; $env:ADMIN_TOKEN = '（.env.production の ADMIN_TOKEN）'
 *   npx tsx scripts/kamo-staff.ts list
 *   npx tsx scripts/kamo-staff.ts add 4cb021 持ち主のスマホ
 *   npx tsx scripts/kamo-staff.ts remove 4cb021
 * 端末の番号の頭（6文字以上）は、管理の記録（kamo_run の player_id）で調べる。トークンはコードに書かず、環境変数で渡す。
 */
import { log } from '../src/server/log.ts';

const base = process.env.KAMO_URL ?? 'http://localhost:8787';
const token = process.env.ADMIN_TOKEN;
const [cmd = 'list', prefix = '', ...noteParts] = process.argv.slice(2);
if (!token) {
  log.error('ADMIN_TOKEN を環境変数で渡してください');
  process.exit(1);
}
const url = `${base}/api/admin/kamo/staff`;
const headers = { authorization: `Bearer ${token}`, 'content-type': 'application/json' };
const res =
  cmd === 'add'
    ? await fetch(url, { method: 'POST', headers, body: JSON.stringify({ prefix, note: noteParts.join(' ') }) })
    : cmd === 'remove'
      ? await fetch(`${url}?prefix=${encodeURIComponent(prefix)}`, { method: 'DELETE', headers })
      : await fetch(url, { headers });
const body: unknown = await res.json().catch(() => null);
if (!res.ok) {
  log.error(`できませんでした（${res.status}）`, body);
  process.exit(1);
}
process.stdout.write(`${JSON.stringify(body, null, 2)}\n`);
