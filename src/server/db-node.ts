/**
 * ローカル用: Node 内蔵の SQLite（node:sqlite）を Db の形にする。
 */
import { DatabaseSync } from 'node:sqlite';
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { Db, Param } from './db.ts';

/** DB を開き、migrations/ の SQL を順に流す（流したものは記録して2回流さない）。 */
export function openNodeDb(path: string, migrationsDir: string): Db {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  db.exec('CREATE TABLE IF NOT EXISTS _migrations (name TEXT PRIMARY KEY, applied_at TEXT NOT NULL)');
  const done = new Set((db.prepare('SELECT name FROM _migrations').all() as { name: string }[]).map((r) => r.name));
  for (const f of readdirSync(migrationsDir)
    .filter((x) => x.endsWith('.sql'))
    .sort()) {
    if (done.has(f)) continue;
    db.exec('BEGIN');
    try {
      db.exec(readFileSync(join(migrationsDir, f), 'utf8'));
      db.prepare('INSERT INTO _migrations VALUES (?, ?)').run(f, new Date().toISOString());
      db.exec('COMMIT');
    } catch (e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
  return wrap(db);
}

/** Node の SQLite を、D1 と同じ形の Db（非同期の all・get・run）に包む。行は素のオブジェクトにして返す。 */
function wrap(db: DatabaseSync): Db {
  const norm = (rows: unknown[]) => rows.map((r) => ({ ...(r as object) }));
  // 同期で動く処理を Promise に包む（D1 と同じく、失敗は投げずに reject で返す）
  const later = <T>(f: () => T): Promise<T> =>
    new Promise((resolve) => {
      resolve(f());
    });
  return {
    all<T>(sql: string, ...params: Param[]) {
      return later(() => norm(db.prepare(sql).all(...params)) as T[]);
    },
    get<T>(sql: string, ...params: Param[]) {
      return later(() => {
        const r = db.prepare(sql).get(...params);
        return (r ? { ...(r as object) } : undefined) as T | undefined;
      });
    },
    run(sql: string, ...params: Param[]) {
      return later(() => {
        const r = db.prepare(sql).run(...params);
        return { changes: Number(r.changes), lastId: Number(r.lastInsertRowid) };
      });
    },
    batch(stmts) {
      return later(() => {
        db.exec('BEGIN');
        try {
          for (const s of stmts) db.prepare(s.sql).run(...s.params);
          db.exec('COMMIT');
        } catch (e) {
          db.exec('ROLLBACK');
          throw e;
        }
      });
    },
  };
}
