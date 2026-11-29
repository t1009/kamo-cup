/**
 * 断ったリクエスト（GameError。400 など）の理由を、ログに1行残す（D343。Workers Logs で、あとから「なぜ断ったか」を見られるように）。
 * 残すのは道すじ・番号・断った理由の文だけ（送られた中身・クエリ・クッキー・プレイヤーの番号は残さない。名前に使えない文字を断ったときは、その文字が理由の文に入る）。
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { browser, setup } from './kamo-kit.ts';

afterEach(() => {
  vi.restoreAllMocks();
});

describe('断った理由のログ（D343）', () => {
  it('400 で断ったら、道すじと番号と理由を warn で1行', async () => {
    const warn = vi.spyOn(console, 'warn').mockReturnValue();
    const s = setup();
    const response = await browser(s.app)('/api/kamo/season/turn', undefined, '{こわれた');
    expect(response.status).toBe(400);
    const { error } = (await response.json()) as { error: string };
    const lines = warn.mock.calls.map((a) => String(a[0]));
    expect(lines.some((l) => l.includes('POST /api/kamo/season/turn') && l.includes('400') && l.includes(error))).toBe(true);
    expect(lines.join('\n')).not.toContain('こわれた');
  });
});
