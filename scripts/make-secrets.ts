/**
 * 本番の秘密の値をまとめて作る（公開の手順。D188）。管理用のトークン・秘密の塩・毎晩の通知の鍵を、外と通信せずに作り、
 * 画面には出さずに .env.production（git に入らない）へ書く。すでにあれば作り直さない（作り直すと鍵が変わってしまう）。
 * 使い方: npx tsx scripts/make-secrets.ts
 * そのあと Cloudflare に送る: npx tsx scripts/make-secrets.ts --json | npx wrangler secret bulk
 * 公開鍵（VAPID_PUBLIC_KEY）は秘密ではないので、wrangler.toml の vars に書く（このスクリプトが表示する）。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { toB64url } from '../src/server/kamopush.ts';
import { log } from '../src/server/log.ts';

const FILE = '.env.production';
/** Cloudflare の Secrets に送る名前（公開鍵は vars なので入れない）。 */
const SECRET_KEYS = ['ADMIN_TOKEN', 'HASH_SALT', 'VAPID_PRIVATE_KEY'] as const;

/** .env の形（名前=値）を読む。 */
function readEnv(path: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!existsSync(path)) return out;
  for (const line of readFileSync(path, 'utf8').split(/\r?\n/)) {
    const m = /^([A-Z_]+)=(.*)$/.exec(line.trim());
    if (m) out[m[1]!] = m[2]!;
  }
  return out;
}

/** 長いランダムな文字列（16進）。 */
function randomHex(bytes: number): string {
  const b = new Uint8Array(bytes);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}

const env = readEnv(FILE);
if (process.argv.includes('--json')) {
  // Cloudflare に送る形（JSON）。標準出力に出すので、パイプで wrangler secret bulk に渡す
  if (!SECRET_KEYS.every((k) => env[k])) {
    log.error(`${FILE} がありません。先に npx tsx scripts/make-secrets.ts を実行してください`);
    process.exit(1);
  }
  process.stdout.write(JSON.stringify(Object.fromEntries(SECRET_KEYS.map((k) => [k, env[k]!]))));
} else {
  let made = false;
  if (!env.ADMIN_TOKEN) {
    env.ADMIN_TOKEN = randomHex(32);
    made = true;
  }
  if (!env.HASH_SALT) {
    env.HASH_SALT = randomHex(32);
    made = true;
  }
  if (!env.VAPID_PRIVATE_KEY || !env.VAPID_PUBLIC_KEY) {
    const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
    env.VAPID_PUBLIC_KEY = toB64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
    env.VAPID_PRIVATE_KEY = (await crypto.subtle.exportKey('jwk', pair.privateKey)).d ?? '';
    made = true;
  }
  if (made) {
    writeFileSync(
      FILE,
      `# 本番の秘密の値（D188）。git に入れない・人に見せない。作り直すと鍵が変わる\n${Object.entries(env)
        .map(([k, v]) => `${k}=${v}`)
        .join('\n')}\n`,
    );
    log.info(`${FILE} に本番の秘密の値を書きました（表示はしません）`);
  } else {
    log.info(`${FILE} はもうあります（作り直しません）`);
  }
  process.stdout.write(`VAPID_PUBLIC_KEY（wrangler.toml の vars に書く。秘密ではない）: ${env.VAPID_PUBLIC_KEY}\n`);
}
