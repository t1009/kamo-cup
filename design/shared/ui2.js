/*
 * 第2回デザイン案の共通処理（ui.js のあとに読む classic script）。
 * <div data-scene2="interview" data-scale="6" data-text="いやー" data-fuse></div>
 *   → 場面の SVG を描き、答えを書く枠に文字（伏せ札なら「？」）を重ねる。
 */
(function () {
  const theme = document.body.dataset.theme;
  const C = ART.PALETTES[theme].colors;
  document.querySelectorAll('[data-scene2]').forEach((el) => {
    const scale = Number(el.dataset.scale || 6);
    const fuse = el.dataset.fuse !== undefined;
    const sc = ART.buildScene({ kind: el.dataset.scene2, fuse }, ART.SPRITES);
    const svg = ART.sceneToSvg(sc.w, sc.h, sc.layers, C, scale, el.dataset.title || '結果の場面');
    const t = sc.textBox;
    const text = fuse ? '？' : el.dataset.text || '';
    const size = Math.max(10, Math.floor(Math.min(t.h * scale * 0.55, (t.w * scale) / Math.max(2, text.length) * 0.95)));
    el.style.position = 'relative';
    el.style.display = 'inline-block';
    el.style.lineHeight = '0';
    el.innerHTML =
      svg +
      `<div style="position:absolute;left:${t.x * scale}px;top:${t.y * scale}px;width:${t.w * scale}px;height:${t.h * scale}px;` +
      `display:flex;align-items:center;justify-content:center;font-family:'DotGothic16',monospace;line-height:1;` +
      `font-size:${size}px;color:${C[t.ink]};white-space:nowrap">${text.replace(/</g, '&lt;')}</div>`;
  });
})();
