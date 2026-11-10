/**
 * ニュースの見出しを RSS（2.0）または Atom から取り出し、お題の種にする（D047）。
 * 生成AIは使わない。見出しとリンクだけを扱い、本文は取り込まない。
 */

export interface NewsItem {
  title: string;
  url: string;
  publishedAt: string | null;
}

function decode(s: string): string {
  return s
    .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
    .replace(/<[^>]+>/g, '')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&amp;/g, '&')
    .trim();
}

function tag(block: string, name: string): string | null {
  const m = new RegExp(`<${name}(?:\\s[^>]*)?>([\\s\\S]*?)</${name}>`, 'i').exec(block);
  return m ? decode(m[1]!) : null;
}

/** RSS 2.0 / Atom の文字列から見出しを取り出す（壊れた項目は飛ばす）。 */
export function parseFeed(xml: string): NewsItem[] {
  const items: NewsItem[] = [];
  const blocks = xml.match(/<item[\s>][\s\S]*?<\/item>|<entry[\s>][\s\S]*?<\/entry>/gi) ?? [];
  for (const b of blocks) {
    const title = tag(b, 'title');
    let url = tag(b, 'link');
    if (!url) {
      const m = /<link[^>]*href="([^"]+)"/i.exec(b);
      url = m ? m[1]! : null;
    }
    const date = tag(b, 'pubDate') ?? tag(b, 'published') ?? tag(b, 'updated');
    if (!title || !url || !/^https?:\/\//.test(url)) continue;
    const t = Date.parse(date ?? '');
    items.push({ title: title.slice(0, 120), url, publishedAt: Number.isFinite(t) ? new Date(t).toISOString() : null });
  }
  return items;
}

/**
 * 見出しを、お題の種として使えるかで分ける。
 * @returns 'drop'（禁止カテゴリ）／ 'politics'（第一声・話した時間だけ）／ 'ok'
 */
export function classifyHeadline(title: string, banned: Record<string, string[] | string>): 'drop' | 'politics' | 'ok' {
  let politics = false;
  for (const [cat, list] of Object.entries(banned)) {
    if (!Array.isArray(list)) continue;
    if (!list.some((w) => title.includes(w))) continue;
    if (cat.startsWith('政治')) {
      politics = true;
      continue;
    }
    return 'drop';
  }
  return politics ? 'politics' : 'ok';
}
