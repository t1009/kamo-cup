/** X の投稿の画面を、文とリンクを入れて開くアドレス。 */
export const postUrl = (text: string, url: string): string => `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
