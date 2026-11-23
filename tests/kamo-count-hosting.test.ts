/**
 * データセンターからのアクセスを数えない（D283）のテスト。
 * Workers Logs（D280）で、フランスのデータセンター（Contabo）から、ブラウザのふりをした自動のプログラムが画面を動かし、
 * 「開いた・卵の画面・直接」を人として数えていたのが分かった。回線の持ち主（AS の名前）がデータセンターなら数えない。
 */
import { describe, expect, it } from 'vitest';
import { countEvent, countReport, fromHosting } from '../src/server/kamocount.ts';
import { makeCtx } from './helpers.ts';

const A = 'a'.repeat(32);
const B = 'b'.repeat(32);

describe('データセンターからのアクセスを数えない（D283）', () => {
  it('データセンターの回線を見分ける（家や携帯の回線・iPhone のプライベートリレー・WARP は人）', () => {
    for (const org of [
      'Contabo GmbH',
      'Hetzner Online GmbH',
      'OVH US LLC',
      'Microsoft Corporation',
      'Amazon.com, Inc.',
      'Google LLC',
      'DigitalOcean, LLC',
      'Akamai Connected Cloud',
      'Linode',
      'Vultr Holdings LLC',
      'Oracle Corporation',
      'Alibaba (US) Technology Co., Ltd.',
      'Tencent Building, Kejizhongyi Avenue',
      'Scaleway S.a.s.',
      'Leaseweb Netherlands B.V.',
      'M247 Europe SRL',
      'Choopa, LLC',
      'HostPapa',
      'EGIHosting',
      'TECHOFF SRV LIMITED',
    ])
      expect(fromHosting(org), org).toBe(true);
    for (const org of [
      'INTERNET MULTIFEED CO.',
      'NTT DOCOMO, INC.',
      'KDDI CORPORATION',
      'SoftBank Corp.',
      'Rakuten Mobile, Inc.',
      'Sony Network Communications Inc.',
      'Comcast Cable Communications, LLC',
      'Akamai Technologies, Inc.',
      'Cloudflare, Inc.',
      'Fastly, Inc.',
      'Google Fiber Inc.',
      '',
    ])
      expect(fromHosting(org), org).toBe(false);
  });

  it('データセンターからの出来事は数えない（人の分は数える）', async () => {
    const { ctx } = makeCtx('2026-11-23T10:00:00+09:00');
    await countEvent(ctx, A, '2026-11-23', { name: 'open' }, 'Contabo GmbH');
    await countEvent(ctx, A, '2026-11-23', { name: 'egg_view' }, 'Contabo GmbH');
    await countEvent(ctx, B, '2026-11-23', { name: 'open' }, 'KDDI CORPORATION');
    const [today] = await countReport(ctx, '2026-11-23', 1);
    expect(today!.counts.open).toBe(1);
    expect(today!.counts.egg_view).toBe(0);
  });
});
