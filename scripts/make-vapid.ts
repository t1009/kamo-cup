/**
 * 毎時の予想レースの発走の通知（D261。D148 の鍵のまま）の VAPID の鍵を作って表示する。外とは通信しない。
 * 使い方: npx tsx scripts/make-vapid.ts
 * 表示された VAPID_PUBLIC_KEY を .env（本番は wrangler.toml の vars）に、VAPID_PRIVATE_KEY を .env（本番は wrangler secret）に入れる。
 * 鍵を作り直すと、それまでの送り先には送れなくなる（通知を受け取る人は、もう一度ボタンを押す）。
 */
import { encodeBase64urlNoPadding as toB64url } from '@oslojs/encoding';

const pair = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify']);
const pub = toB64url(new Uint8Array(await crypto.subtle.exportKey('raw', pair.publicKey)));
const jwk = await crypto.subtle.exportKey('jwk', pair.privateKey);
process.stdout.write(`VAPID_PUBLIC_KEY=${pub}\nVAPID_PRIVATE_KEY=${jwk.d ?? ''}\n`);
