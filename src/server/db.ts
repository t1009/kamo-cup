/**
 * DB を触る部分の共通の形。ローカルは node:sqlite、本番は Cloudflare D1。
 * SQL は SQLite の方言で書く（D1 も SQLite）。
 */

export type Param = string | number | null;

export interface Db {
  all<T = Record<string, unknown>>(sql: string, ...params: Param[]): Promise<T[]>;
  get<T = Record<string, unknown>>(sql: string, ...params: Param[]): Promise<T | undefined>;
  run(sql: string, ...params: Param[]): Promise<{ changes: number; lastId: number }>;
  /** まとめて実行する（どれかが失敗したら全部取り消す）。 */
  batch(stmts: { sql: string; params: Param[] }[]): Promise<void>;
}

/** Cloudflare D1 の型（必要な分だけ）。 */
export interface D1Like {
  prepare(sql: string): {
    bind(...v: Param[]): {
      all(): Promise<{ results: unknown[] }>;
      first<T>(): Promise<T | null>;
      run(): Promise<{ meta: { changes: number; last_row_id: number } }>;
    };
  };
  batch(stmts: unknown[]): Promise<unknown>;
}

/** D1 を Db の形にする。 */
export function d1Db(d1: D1Like): Db {
  return {
    async all<T>(sql: string, ...params: Param[]) {
      return (
        await d1
          .prepare(sql)
          .bind(...params)
          .all()
      ).results as T[];
    },
    async get<T>(sql: string, ...params: Param[]) {
      return (
        (await d1
          .prepare(sql)
          .bind(...params)
          .first<T>()) ?? undefined
      );
    },
    async run(sql: string, ...params: Param[]) {
      const r = await d1
        .prepare(sql)
        .bind(...params)
        .run();
      return { changes: r.meta.changes, lastId: r.meta.last_row_id };
    },
    async batch(stmts) {
      if (stmts.length === 0) return;
      await d1.batch(stmts.map((s) => d1.prepare(s.sql).bind(...s.params)));
    },
  };
}
