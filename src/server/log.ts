/**
 * ロガー。サーバーの記録はすべてここを通して出す（console を直接使わない）。
 * 時刻と重さ（info・warn・error）を付けて1行で出す。Workers でも Node でも動く。
 */
type Level = 'info' | 'warn' | 'error';

/** エラーでない添えもの（{ date, error } など）は JSON で出す（String だと [object Object] になる）。 */
function plain(x: unknown): string {
  if (typeof x !== 'object' || x === null) return String(x);
  try {
    return JSON.stringify(x);
  } catch {
    // 輪になっているなどで JSON にできないものは、型の名前だけ（[object Object] など）
    return Object.prototype.toString.call(x);
  }
}

/** 時刻と重さをつけて1行で書き出す（エラーなら stack も添える）。 */
function write(level: Level, msg: string, err?: unknown): void {
  const line = `${new Date().toISOString()} [${level}] ${msg}`;
  const detail = err instanceof Error ? ` ${err.stack ?? err.message}` : err !== undefined ? ` ${plain(err)}` : '';
  // ここだけが console を使う場所（出力先の差し替えはこの関数で行う）
  if (level === 'error') console.error(line + detail);
  else if (level === 'warn') console.warn(line + detail);
  else console.info(line + detail);
}

export const log = {
  info: (msg: string) => write('info', msg),
  warn: (msg: string, err?: unknown) => write('warn', msg, err),
  error: (msg: string, err?: unknown) => write('error', msg, err),
};
