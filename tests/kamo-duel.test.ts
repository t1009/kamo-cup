/**
 * 人と人の対戦（D107）のテスト: 挑戦状と、いっせいレース。
 */
import { describe, expect, it, vi } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx, type Reply } from './helpers.ts';
import { COURSES, newCareer, simulateRace, type Entrant } from '../src/core/duckrace.ts';
import { DEFAULT_PREP, HANDICAP_BACK, handicapStep, versusCourse, versusEntrant, versusField } from '../src/core/duckversus.ts';
import { LIVE_LOBBY_MS, LIVE_PREP_MS } from '../src/server/kamoduel.ts';
import { toEnglish } from '../src/web/duck/trx.ts';

vi.setConfig({ testTimeout: 30_000 });

/** テスト用のサーバー（時計を動かせる）。 */
function setup() {
  const { ctx, clock } = makeCtx('2026-11-13T10:00:00+09:00');
  const app = createApp({
    ctx,
    adminToken: 'x',
    salt: 'salt',
    publicOrigin: 'https://kamo.example',
    deflate: (raw) => Promise.resolve(new Uint8Array(deflateSync(raw))),
    duckHtml: () => Promise.resolve('<!doctype html><html><head><title>KAMO CUP</title><!--OGP--></head><body></body></html>'),
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
  });
  return { app, ctx, clock };
}

/** 1つのブラウザのふり（ip ごと）。cookie を引き継いで送り、状態と JSON を返す。 */
function browser(app: ReturnType<typeof setup>['app'], ip: string) {
  let cookie = '';
  return async <T = Record<string, unknown>>(path: string, body?: unknown): Promise<Reply<T>> => {
    const res = await app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-test-ip': ip },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    const text = await res.text();
    return { status: res.status, json: (text.startsWith('{') || text.startsWith('[') ? JSON.parse(text) : {}) as T };
  };
}

interface Duel {
  code: string;
  ready: boolean;
  mine: boolean;
  wins: number;
  losses: number;
  tries: { won: boolean }[];
  myTry: { place: number; ownerPlace: number; tries: number; left: number } | null;
  duck: { name: string };
}
interface Race {
  field: Entrant[];
  seed: number;
  course: string;
  weather: 'hare' | 'ame' | 'kaze';
  order: number[];
  me: number;
  place: number;
}
interface Live {
  id: number;
  status: string;
  code: string | null;
  host: boolean;
  nextId: number | null;
  members: { me: boolean; ready: boolean }[];
  race: (Race & { pt: number; heats: number; overall: { me: boolean; time: number; heat: number }[]; overallPlace: number }) | null;
}

const PREP = { training: 'run', food: 'sakana', tactic: 'sashi' } as const;

/** 画面と同じように、返った出走表と種でレースを作りなおし、サーバーの着順と同じになるか。 */
function sameRace(r: Race): boolean {
  const course = COURSES.find((c) => c.id === r.course)!;
  return JSON.stringify(simulateRace(r.field, r.seed, course, r.weather).order) === JSON.stringify(r.order);
}

describe('対戦のコア（D107）', () => {
  it('出走表は人のカモだけ（CPU なし）。枠は種で決まり、同じ種なら同じ出走表', () => {
    const a = versusEntrant({ ...newCareer('2026-11-09', 'k1'), name: 'ガー子' }, 'k1', DEFAULT_PREP, 'たぬき');
    const b = versusEntrant({ ...newCareer('2026-11-09', 'k2'), name: 'ポチャ丸' }, 'k2', { training: 'swim', food: 'aona', tactic: 'senko' }, 'きつね');
    expect(b.tactic).toBe('senko');
    expect(a.isPlayer).toBeUndefined();
    const x = versusField([a, b], 42);
    expect(x.field).toHaveLength(2);
    expect(x.field[0]!.lane).toBeLessThan(x.field[1]!.lane);
    expect(x.field[x.at[0]!]!.name).toBe('ガー子');
    expect(x.field[x.at[1]!]!.name).toBe('ポチャ丸');
    expect(x.field.filter((e) => e.owner).length).toBe(2);
    expect(versusField([a, b], 42)).toEqual(x);
  });
});

describe('挑戦状（D107）', () => {
  it('作って手順を決めると、ほかの人が挑め（負けたら3回まで）、挑戦した人に結果が届く', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    await a('/api/kamo/me');
    await b('/api/kamo/me');
    // 名前のないカモでは作れない（シーズンをまだ走っていない人は、名前を送る）
    expect((await a('/api/kamo/duel', {})).status).toBe(400);
    const made = await a<Duel>('/api/kamo/duel', { name: 'ガー子' });
    expect(made.status).toBe(200);
    const code = made.json.code;
    expect(made.json.ready).toBe(false);
    // 手順を決める前は、ほかの人には見えない
    expect((await b(`/api/kamo/duel/${code}`)).status).toBe(404);
    expect((await a<Duel>(`/api/kamo/duel/${code}/set`, { prep: PREP })).json.ready).toBe(true);
    expect((await a(`/api/kamo/duel/${code}/set`, { prep: PREP })).status).toBe(400);
    // 着地ページの OGP に、だれのどのカモからの挑戦状かが出る
    const html = await (await s.app.request(`/c/${code}`)).text();
    expect(html).toContain('」からの挑戦状');
    expect(html).toContain('ガー子');
    // 絵は挑戦状カード（D172）。1200×630 の PNG
    expect(html).toContain(`/og/c/${code}.png`);
    expect(html).toContain('summary_large_image');
    const png = await s.app.request(`/og/c/${code}.png`);
    expect(png.status).toBe(200);
    expect(png.headers.get('content-type')).toBe('image/png');
    const head = new Uint8Array(await png.arrayBuffer());
    expect(new DataView(head.buffer).getUint32(16)).toBe(1200);
    expect(new DataView(head.buffer).getUint32(20)).toBe(630);
    expect((await s.app.request('/og/c/ZZZZZZ.png')).status).toBe(404);
    // 自分の挑戦状には挑めない
    expect((await a(`/api/kamo/duel/${code}/run`, { prep: PREP })).status).toBe(400);
    const view = await b<Duel>(`/api/kamo/duel/${code}`);
    expect(view.json.mine).toBe(false);
    expect(view.json.duck.name).toBe('ガー子');
    const r = await b<Race & { ownerPlace: number }>(`/api/kamo/duel/${code}/run`, {
      prep: { training: 'swim', food: 'pan', tactic: 'senko' },
      name: 'ポチャ丸',
    });
    expect(r.status).toBe(200);
    expect(r.json.field[r.json.me]!.isPlayer).toBe(true);
    expect(r.json.field.filter((e) => e.owner).length).toBe(2);
    expect(r.json.place).not.toBe(r.json.ownerPlace);
    expect(sameRace(r.json)).toBe(true);
    // 勝ったら終わり。負けたら、手順を変えて3回まで（D108）。結果は、挑んだ人にも挑戦した人にも見える
    const preps = [
      { training: 'run', food: 'pan', tactic: 'senko' },
      { training: 'fly', food: 'aona', tactic: 'jizai' },
    ] as const;
    let last = r.json;
    let tries = 1;
    for (const p of preps) {
      const again = await b<Race & { ownerPlace: number; left: number }>(`/api/kamo/duel/${code}/run`, { prep: p, name: 'ポチャ丸' });
      if (last.place < last.ownerPlace || tries >= 3) {
        expect(again.status).toBe(400);
        break;
      }
      expect(again.status).toBe(200);
      tries++;
      last = again.json;
    }
    expect((await b(`/api/kamo/duel/${code}/run`, { prep: PREP, name: 'ポチャ丸' })).status).toBe(last.place < last.ownerPlace || tries >= 3 ? 400 : 200);
    const my = (await b<Duel>(`/api/kamo/duel/${code}`)).json.myTry!;
    expect(my.place).toBeGreaterThan(0);
    expect(my.tries).toBeLessThanOrEqual(3);
    const mine = await a<Duel[]>('/api/kamo/duels');
    expect(mine.json).toHaveLength(1);
    expect(mine.json[0]!.wins + mine.json[0]!.losses).toBe(1);
    expect(mine.json[0]!.tries[0]!.won).toBe(my.ownerPlace < my.place);
    // 7日たつと挑めない
    const c = browser(s.app, '192.0.2.9');
    await c('/api/kamo/me');
    s.clock.t += 8 * 86400e3;
    expect((await c(`/api/kamo/duel/${code}/run`, { prep: PREP, name: 'ハネ太' })).status).toBe(400);
  });
});

describe('いっせいレース（D107）', () => {
  it('同じ時間に入った人は同じ部屋。全員が手順を決めると走り、全員に同じレース。1着・2着に pt', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '198.51.100.7');
    await a('/api/kamo/me');
    await b('/api/kamo/me');
    const ja = await a<Live>('/api/kamo/live/join', { name: 'ガー子' });
    expect(ja.json.status).toBe('lobby');
    const jb = await b<Live>('/api/kamo/live/join', { name: 'ポチャ丸' });
    expect(jb.json.id).toBe(ja.json.id);
    expect(jb.json.members).toHaveLength(2);
    // 待っている人数
    expect((await a<{ waiting: number }>('/api/kamo/live/waiting')).json.waiting).toBe(2);
    // ほかの人の部屋は読めない
    const c = browser(s.app, '192.0.2.9');
    await c('/api/kamo/me');
    expect((await c(`/api/kamo/live/${ja.json.id}`)).status).toBe(404);
    // 人を待つ時間が過ぎると、手順を選ぶ時間に
    s.clock.t += LIVE_LOBBY_MS + 1;
    expect((await a<Live>(`/api/kamo/live/${ja.json.id}`)).json.status).toBe('prep');
    await a(`/api/kamo/live/${ja.json.id}/prep`, { prep: PREP });
    const mid = await b<Live>(`/api/kamo/live/${ja.json.id}`);
    expect(mid.json.status).toBe('prep');
    expect(mid.json.members.filter((m) => m.ready)).toHaveLength(1);
    const done = await b<Live>(`/api/kamo/live/${ja.json.id}/prep`, { prep: { training: 'fly', food: 'aona', tactic: 'senko' } });
    expect(done.json.status).toBe('done');
    const ra = (await a<Live>(`/api/kamo/live/${ja.json.id}`)).json.race!;
    const rb = done.json.race!;
    expect(ra.order).toEqual(rb.order);
    expect(ra.me).not.toBe(rb.me);
    expect(sameRace(ra) && sameRace(rb)).toBe(true);
    // 出走表は2人のカモだけ。2つの回線の人がいたので、1着の人に pt（2着に入るのは4羽以上のとき）
    expect(ra.field).toHaveLength(2);
    expect([ra.place, rb.place].sort()).toEqual([1, 2]);
    for (const r of [ra, rb]) expect(r.pt).toBe(r.place === 1 ? 30 : 0);
    // 走り終わったら、次に入ると新しい部屋
    expect((await a<Live>('/api/kamo/live/join', { name: 'ガー子' })).json.id).not.toBe(ja.json.id);
  });

  it('相手が来なければ「相手なし」。手順を選ぶ時間が過ぎたら、選ばなかった人は休ませて走る', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    await a('/api/kamo/me');
    const solo = await a<Live>('/api/kamo/live/join', { name: 'ガー子' });
    s.clock.t += LIVE_LOBBY_MS + 1;
    expect((await a<Live>(`/api/kamo/live/${solo.json.id}`)).json.status).toBe('solo');
    // 2人入って、どちらも選ばないまま時間切れ
    const b = browser(s.app, '198.51.100.7');
    await b('/api/kamo/me');
    const r1 = await a<Live>('/api/kamo/live/join', { name: 'ガー子' });
    await b<Live>('/api/kamo/live/join', { name: 'ポチャ丸' });
    s.clock.t += LIVE_LOBBY_MS + LIVE_PREP_MS + 2;
    const v = await b<Live>(`/api/kamo/live/${r1.json.id}`);
    expect(v.json.status).toBe('done');
    expect(v.json.race!.field.filter((e) => e.owner)).toHaveLength(2);
    // 締切のあとは手順を変えられない
    expect((await a(`/api/kamo/live/${r1.json.id}/prep`, { prep: PREP })).status).toBe(400);
  });

  it('同じ回線だけの部屋では pt は入らない（自分で2つ開いて pt を集めるずるを防ぐ）', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const b = browser(s.app, '203.0.113.5');
    await a('/api/kamo/me');
    await b('/api/kamo/me');
    const r = await a<Live>('/api/kamo/live/join', { name: 'ガー子' });
    await b('/api/kamo/live/join', { name: 'ポチャ丸' });
    s.clock.t += LIVE_LOBBY_MS + 1;
    await a(`/api/kamo/live/${r.json.id}/prep`, { prep: PREP });
    await b(`/api/kamo/live/${r.json.id}/prep`, { prep: PREP });
    const v = await a<Live>(`/api/kamo/live/${r.json.id}`);
    expect(v.json.status).toBe('done');
    expect(v.json.race!.pt).toBe(0);
  });
});

describe('仲間の部屋（D111）', () => {
  it('主が部屋を作り、合言葉で仲間が入る。主がスタートし、全員が決めると走る。pt はない。主は同じ部屋の次のレースを作れる', async () => {
    const s = setup();
    const host = browser(s.app, '203.0.113.5');
    const guest = browser(s.app, '198.51.100.7');
    await host('/api/kamo/me');
    await guest('/api/kamo/me');
    const room = await host<Live>('/api/kamo/live/room', { name: 'ガー子' });
    expect(room.json.code).toMatch(/^[0-9A-Z]{6}$/);
    expect(room.json.host).toBe(true);
    // だれでも入れる部屋の待ち人数には入らない
    expect((await host<{ waiting: number }>('/api/kamo/live/waiting')).json.waiting).toBe(0);
    // 1人ではスタートできない。主でない人もスタートできない
    expect((await host(`/api/kamo/live/${room.json.id}/start`, { prepSec: 90 })).status).toBe(400);
    const joined = await guest<Live>('/api/kamo/live/join', { name: 'ポチャ丸', code: room.json.code!.toLowerCase() });
    expect(joined.json.id).toBe(room.json.id);
    expect(joined.json.host).toBe(false);
    expect((await guest(`/api/kamo/live/${room.json.id}/start`, {})).status).toBe(403);
    // 主が決めないかぎり、時間がたっても始まらない（だれでも入れる部屋とちがう）
    s.clock.t += LIVE_LOBBY_MS + 1;
    expect((await guest<Live>(`/api/kamo/live/${room.json.id}`)).json.status).toBe('lobby');
    const started = await host<Live>(`/api/kamo/live/${room.json.id}/start`, { prepSec: 90 });
    expect(started.json.status).toBe('prep');
    // スタートしたあとは、新しい人は入れない
    const late = browser(s.app, '192.0.2.9');
    await late('/api/kamo/me');
    expect((await late('/api/kamo/live/join', { name: 'ハネ太', code: room.json.code })).status).toBe(400);
    await host(`/api/kamo/live/${room.json.id}/prep`, { prep: PREP });
    const done = await guest<Live>(`/api/kamo/live/${room.json.id}/prep`, { prep: PREP });
    expect(done.json.status).toBe('done');
    expect(done.json.race!.pt).toBe(0);
    expect(done.json.race!.overall).toHaveLength(2);
    // 次のレース: 主だけが作れ、前のレースから見える。仲間は合言葉で入りなおす
    expect((await guest('/api/kamo/live/room', { code: room.json.code })).status).toBe(403);
    const next = await host<Live>('/api/kamo/live/room', { code: room.json.code });
    expect(next.json.id).not.toBe(room.json.id);
    expect(next.json.code).toBe(room.json.code);
    expect((await guest<Live>(`/api/kamo/live/${room.json.id}`)).json.nextId).toBe(next.json.id);
    expect((await guest<Live>('/api/kamo/live/join', { code: room.json.code })).json.id).toBe(next.json.id);
  });

  it('8人なら4羽ずつの2組に分けて走り、全体の順位は同じコースのタイムの順', async () => {
    const s = setup();
    const bs = Array.from({ length: 8 }, (_, i) => browser(s.app, `198.51.100.${i + 1}`));
    for (const b of bs) await b('/api/kamo/me');
    const room = await bs[0]!<Live>('/api/kamo/live/room', { name: 'カモゼロ' });
    for (const [i, b] of bs.slice(1).entries())
      expect((await b<Live>('/api/kamo/live/join', { name: `カモ${'イニサンシゴロクナナ'.slice(i, i + 1)}`, code: room.json.code })).status).toBe(200);
    await bs[0]!(`/api/kamo/live/${room.json.id}/start`, { prepSec: 40 });
    s.clock.t += 41_000;
    const v = await bs[3]!<Live>(`/api/kamo/live/${room.json.id}`);
    expect(v.json.status).toBe('done');
    const r = v.json.race!;
    expect(r.heats).toBe(2);
    expect(r.field).toHaveLength(4);
    expect(sameRace(r)).toBe(true);
    expect(r.overall).toHaveLength(8);
    expect(r.overall.filter((x) => x.me)).toHaveLength(1);
    const times = r.overall.map((x) => x.time);
    expect([...times].sort((a, b) => a - b)).toEqual(times);
    expect(new Set(r.overall.map((x) => x.heat))).toEqual(new Set([1, 2]));
  });
});

describe('シェアのリンクから来た人のお礼（D152）', () => {
  interface Inv {
    invite?: { status: string; amount: number };
  }
  interface Wal {
    pt: number;
  }
  /** 挑戦状を作って手順まで決める（シェアする人）。 */
  async function makeDuel(a: ReturnType<typeof browser>): Promise<string> {
    await a('/api/kamo/me');
    const code = (await a<Duel>('/api/kamo/duel', { name: 'ガー子' })).json.code;
    await a(`/api/kamo/duel/${code}/set`, { prep: PREP });
    return code;
  }
  /** リンクから来て、挑戦状に挑む（来た人）。 */
  async function visit(s: ReturnType<typeof setup>, ip: string, code: string, land = true) {
    const v = browser(s.app, ip);
    await v('/api/kamo/me');
    if (land) expect((await v<{ invited: boolean }>('/api/kamo/invite/land', { from: `c:${code.toLowerCase()}` })).json.invited).toBe(true);
    const r = await v<Inv>(`/api/kamo/duel/${code}/run`, { prep: PREP, name: 'ポチャ丸' });
    expect(r.status).toBe(200);
    return { v, invite: r.json.invite };
  }

  it('同じ回線の人は数えない。シェアした人に入るのは1日3人分まで（来た人にはいつも入る）。次の日はまた入る', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const code = await makeDuel(a);
    // 同じ回線（IP の頭が同じ）から別のブラウザで開いても、シェアした人には入らない（来た人には入る）
    const same = await visit(s, '203.0.113.99', code);
    expect(same.invite).toEqual({ status: 'same', amount: 100 });
    expect((await same.v<Wal>('/api/kamo/wallet')).json.pt).toBe(100);
    expect((await a<Wal>('/api/kamo/wallet')).json.pt).toBe(0);
    // ちがう回線の3人は、両方に 100pt
    for (const ip of ['198.51.100.7', '192.0.2.9', '198.51.101.3']) expect((await visit(s, ip, code)).invite).toEqual({ status: 'paid', amount: 100 });
    expect((await a<Wal>('/api/kamo/wallet')).json.pt).toBe(300);
    // 4人目は上限（来た人数には数える。来た人には入る）
    const fourth = await visit(s, '192.0.3.4', code);
    expect(fourth.invite).toEqual({ status: 'capped', amount: 100 });
    expect((await a<Wal>('/api/kamo/wallet')).json.pt).toBe(300);
    expect((await a<{ invite: { total: number; paid: number } }>('/api/kamo/news')).json.invite).toMatchObject({ total: 4, paid: 3 });
    // 着地を送っていない人（SNS の機械や、リンクを使わずに来た人）は数えない
    expect((await visit(s, '192.0.4.5', code, false)).invite).toBeUndefined();
    // 次の日は、また入る
    s.clock.set('2026-11-14T10:00:00+09:00');
    expect((await visit(s, '192.0.5.6', code)).invite).toEqual({ status: 'paid', amount: 100 });
    expect((await a<Wal>('/api/kamo/wallet')).json.pt).toBe(400);
  });

  it('来てから7日をこえて走ったときは数えない', async () => {
    const s = setup();
    const a = browser(s.app, '203.0.113.5');
    const code = await makeDuel(a);
    const v = browser(s.app, '198.51.100.7');
    await v('/api/kamo/me');
    expect((await v<{ invited: boolean }>('/api/kamo/invite/land', { from: `c:${code}` })).json.invited).toBe(true);
    // もう一度開いても同じ（1人1行）
    expect((await v<{ invited: boolean }>('/api/kamo/invite/land', { from: `c:${code}` })).json.invited).toBe(true);
    s.clock.t += 8 * 86_400_000;
    const code2 = await makeDuel(browser(s.app, '192.0.2.9'));
    const r = await v<Inv>(`/api/kamo/duel/${code2}/run`, { prep: PREP, name: 'ポチャ丸' });
    expect(r.json.invite).toEqual({ status: 'late', amount: 0 });
    expect((await v<Wal>('/api/kamo/wallet')).json.pt).toBe(0);
  });
});

describe('ハンデ戦（D154）', () => {
  it('段は、いちばん上まで行ったクラスと G1 の優勝で決まる。出走表では、いちばん下の段を 0 m にして、段ごとの距離の差だけ後ろから', () => {
    const base = { ...newCareer('2026-11-13', 'k1'), name: 'ガー子' };
    expect(handicapStep(base)).toBe(0);
    expect(handicapStep({ ...base, peak: 2 })).toBe(2);
    expect(handicapStep({ ...base, peak: 3, races: [{ ...base.races[0]!, stage: 'kessho', place: 1 } as never] })).toBe(4);
    const lo = { ...versusEntrant(base, 'k1', DEFAULT_PREP, 'たぬき'), hcap: 1 };
    const hi = { ...versusEntrant({ ...base, name: 'ポチャ丸' }, 'k1', DEFAULT_PREP, 'きつね'), hcap: 4 };
    const { field, at } = versusField([lo, hi], 7);
    expect(field[at[0]!]!.back).toBeUndefined();
    expect(field[at[1]!]!.back).toBe(HANDICAP_BACK[4]! - HANDICAP_BACK[1]!);
    // 同じ段どうしはハンデなし
    expect(versusField([lo, { ...hi, hcap: 1 }], 7).field.every((e) => e.back === undefined)).toBe(true);
  });

  it('同じカモでも、後ろからスタートすると、ほとんど負ける（スタートの位置が効いている）', () => {
    const c = { ...newCareer('2026-11-13', 'k1'), name: 'ガー子' };
    const e = versusEntrant(c, 'k1', DEFAULT_PREP, 'たぬき');
    let backWins = 0;
    for (let s = 1; s <= 40; s++) {
      const field: Entrant[] = [
        { ...e, lane: 1 },
        { ...e, lane: 2, name: 'うしろ', back: 36 },
      ];
      const { course, weather } = versusCourse(s);
      if (simulateRace(field, s, course, weather).order[0] === 1) backWins++;
    }
    expect(backWins).toBeLessThan(6);
    // 実況: いちばん後ろからスタートするカモを言う（英語にもなる）
    const { course, weather } = versusCourse(1);
    const ev = simulateRace(
      [
        { ...e, lane: 1 },
        { ...e, lane: 2, name: 'うしろ', back: 36 },
      ],
      1,
      course,
      weather,
    ).events.find((x) => x.text.startsWith('ハンデ戦'));
    expect(ev?.text).toBe('ハンデ戦。いちばん後ろは 2番 うしろ（36m 後ろから）');
    expect(toEnglish(ev!.text)).toBe('Handicap race: #2 うしろ starts furthest back (36m)');
    expect(
      simulateRace(
        [
          { ...e, lane: 1 },
          { ...e, lane: 2 },
        ],
        1,
        course,
        weather,
      ).events.some((x) => x.text.startsWith('ハンデ戦')),
    ).toBe(false);
  });
});
