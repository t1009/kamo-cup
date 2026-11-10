import { describe, expect, it } from 'vitest';
import { deflateSync } from 'node:zlib';
import { createApp } from '../src/server/app.ts';
import { makeCtx, scheduleHero } from './helpers.ts';
import { tick } from '../src/server/game.ts';

const START = '2026-11-11T12:00:00+09:00';
const ADMIN = { authorization: 'Bearer secret-token', 'content-type': 'application/json' };

function setup(over: { shift?: boolean } = {}) {
  const { ctx, clock } = makeCtx(START);
  const app = createApp({
    ctx,
    adminToken: 'secret-token',
    salt: 'salt',
    publicOrigin: 'https://masaka-chukei.example',
    deflate: async (raw) => new Uint8Array(deflateSync(raw)),
    indexHtml: async () => '<!doctype html><html><head><title>まさか中継</title><!--OGP--></head><body></body></html>',
    getIp: (c) => c.req.header('x-test-ip') ?? '203.0.113.5',
    shiftClock: over.shift ? (ms) => clock.add(ms) : undefined,
  });
  return { app, ctx, clock };
}

/** 11/12 18:00 締切のヒーローインタビューを予約し、公開（11/11 21:30）まで時計を進める。 */
async function openHero(s: ReturnType<typeof setup>): Promise<number> {
  const id = await scheduleHero(s.ctx);
  s.clock.set('2026-11-11T21:30:00+09:00');
  await tick(s.ctx);
  return id;
}

/** クッキーを覚えて送り直す、ブラウザ代わりの小さな関数。 */
function browser(app: ReturnType<typeof setup>['app'], ip = '203.0.113.5', device = 'dev-1') {
  let cookie = '';
  return async (path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(path, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', cookie, 'x-device': device, 'x-test-ip': ip, ...headers },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const set = res.headers.get('set-cookie');
    if (set) cookie = set.split(';')[0]!;
    return res;
  };
}

describe('API', () => {
  it('初めてのアクセスでクッキーを発行し、賭けると自分の札が返る', async () => {
    const s = setup();
    const id = await openHero(s);
    const b = browser(s.app);
    const t1 = await b('/api/today');
    expect(t1.status).toBe(200);
    expect(t1.headers.get('set-cookie')).toMatch(/mm_pid=[0-9a-f]{32}; .*HttpOnly/);
    const r = await b('/api/bet', { odaiId: id, option: 2, stake: 70, reason: 'ただの勘' });
    expect(r.status).toBe(200);
    const after = (await r.json()) as { open: Array<{ id: number; mine: { option: number; stake: number } }> };
    expect(after.open.find((o) => o.id === id)?.mine).toEqual({ option: 2, stake: 70, reason: 'ただの勘' });
    const again = await b('/api/bet', { odaiId: id, option: 1, stake: 10 });
    expect(again.status).toBe(409);
    expect(((await again.json()) as { error: string }).error).toContain('もう賭けています');
  });

  it('管理APIはトークンがないと断る。時計は開発時だけ動かせる', async () => {
    const { app } = setup();
    expect((await app.request('/api/admin')).status).toBe(401);
    const ok = await app.request('/api/admin', { headers: { authorization: 'Bearer secret-token' } });
    expect(ok.status).toBe(200);
    const clock = await app.request('/api/admin/clock', { method: 'POST', headers: { authorization: 'Bearer secret-token', 'content-type': 'application/json' }, body: '{"addMs":1000}' });
    expect(clock.status).toBe(403);
  });

  it('締切後の結果・シェア画像・着地ページ（OGP）', async () => {
    const s = setup({ shift: true });
    const { app } = s;
    const id = await openHero(s);
    const today = { odai: { id } };
    const players = Array.from({ length: 12 }, (_, i) => browser(app, `198.51.${i}.7`, `dev-${i}`));
    for (let i = 0; i < players.length; i++) await players[i]!('/api/bet', { odaiId: id, option: i % 3, stake: 100 });
    // 締切（11/12 18:00）を過ぎるまで時計を進める
    const adv = await app.request('/api/admin/clock', { method: 'POST', headers: ADMIN, body: JSON.stringify({ addMs: 20.5 * 3600e3 + 1000 }) });
    expect(((await adv.json()) as { closed: number[] }).closed).toEqual([id]);
    // 確定前の結果は、答えを含めない
    expect(JSON.stringify(await (await players[0]!(`/api/result/${id}`)).json())).not.toContain('answer');
    // 名札のある人が報告し、運営が確定する
    await players[0]!('/api/nameplate', { prefix: 0, core: 0 });
    expect((await players[0]!('/api/report', { odaiId: id, option: 0, evidence: '公式動画 0:05「最高です」' })).status).toBe(200);
    expect((await app.request(`/api/admin/confirm/${id}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"outcome":0,"note":"x"}' })).status).toBe(401);
    const conf = await app.request(`/api/admin/confirm/${id}`, { method: 'POST', headers: ADMIN, body: JSON.stringify({ outcome: 0, note: '公式動画 0:05「最高です」' }) });
    expect(conf.status).toBe(200);

    const res = (await (await players[0]!(`/api/result/${today.odai.id}`)).json()) as { humanCount: number; mine: { headline: string; kind: string } };
    expect(res.humanCount).toBe(12);
    expect(res.mine.headline).toBe('当てたのは 12人中 4人');

    // 12人が3択に4人ずつ: 名乗れるのは「的中」「はずれ」だけ（レビュー指摘7）
    for (const kind of ['hitori', 'masaka', 'zenmetsu']) expect((await app.request(`/og/${today.odai.id}/${kind}.png`)).status).toBe(404);
    for (const kind of ['atari', 'hazure']) {
      const png = await app.request(`/og/${today.odai.id}/${kind}.png`);
      expect(png.status).toBe(200);
      expect(png.headers.get('content-type')).toBe('image/png');
      const bytes = new Uint8Array(await png.arrayBuffer());
      expect([...bytes.slice(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
      const dv = new DataView(bytes.buffer);
      expect(dv.getUint32(16)).toBe(1200);
      expect(dv.getUint32(20)).toBe(630);
    }
    expect((await app.request(`/og/${today.odai.id}/evil.png`)).status).toBe(404);

    const html = await (await app.request(`/s/${today.odai.id}/atari`)).text();
    expect(html).toContain(`<meta property="og:image" content="https://masaka-chukei.example/og/${today.odai.id}/atari.png">`);
    expect(html).toContain('summary_large_image');
    expect(html).toContain('当てたのは12人中 4人');
  });

  it('受付中のお題のシェア画像は「あなたなら？」の招待カード', async () => {
    const s = setup();
    const id = await openHero(s);
    const png = await s.app.request(`/og/${id}/masaka.png`);
    expect(png.status).toBe(200);
    expect(png.headers.get('cache-control')).toContain('max-age=600');
  });

  it('お題箱の投稿の文字は、そのまま保存してエスケープは画面側で行う（API は JSON）', async () => {
    const { app } = setup();
    const b = browser(app);
    await b('/api/nameplate', { prefix: 0, core: 0 });
    const res = await b('/api/box', { title: '<script>月曜の正午の福岡の気温は？</script>', options: ['A', 'B', 'C'], judgeMethod: '気象庁のアメダス福岡の正午の値を見る', resultAt: '2026-11-14T03:00:00Z', genre: '天気' });
    expect(res.headers.get('content-type')).toContain('application/json');
  });
});
