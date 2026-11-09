/**
 * コミット・リビール（結果が最初から決まっていたことを、誰でも確かめられるようにする）。
 * 出題時に commitHash を公開し、結果発表のあとに seed と outcome を公開する。
 */

/** 文字列の SHA-256 を16進で返す（ブラウザ・Node・Workers で同じ）。 */
export async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** 公開するハッシュの元になる文字列。 */
export function commitPayload(seed: string, odaiId: number, outcome: number): string {
  return `${seed}:${odaiId}:${outcome}`;
}

/** 公開するハッシュを作る。 */
export function makeCommit(seed: string, odaiId: number, outcome: number): Promise<string> {
  return sha256Hex(commitPayload(seed, odaiId, outcome));
}

/** 公開済みのハッシュと、発表された種・結果が合っているかを確かめる。 */
export async function verifyCommit(hash: string, seed: string, odaiId: number, outcome: number): Promise<boolean> {
  return (await makeCommit(seed, odaiId, outcome)) === hash;
}

/** 乱数の種（32バイトの16進）を作る。 */
export function newSeed(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
}
