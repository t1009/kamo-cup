/*
 * デザイン案の共通処理（静的HTML用、file:// で動く classic script）。
 * - <i data-sprite="mochiko" data-scale="4" data-on="dark"></i> をドット絵の SVG に置き換える
 *   data-on="dark" のときは線（ink）を白に替える。data-flip で左右反転。
 * - <div data-scene="burnt" data-scale="5" data-fuse></div> を場面の SVG に置き換える（data-fuse で答えを伏せ札で隠す）
 * - ?only=<id> で、その id の画面だけを表示する（スマホ幅のスクリーンショット用）
 */
(function () {
  const theme = document.body.dataset.theme;
  const C = ART.PALETTES[theme].colors;
  const S = ART.SPRITES;
  const keys = Object.keys(C);
  // パレットを CSS 変数として流し込む（色の定義は assets/palettes.json の1か所だけ）
  for (const k of keys) document.documentElement.style.setProperty('--' + k, C[k]);

  // 背景の模様にドット絵をしきつめる: data-bg-sprite="maku" data-bg-scale="4"
  document.querySelectorAll('[data-bg-sprite]').forEach((el) => {
    const s = S[el.dataset.bgSprite];
    const sc = Number(el.dataset.bgScale || 4);
    const svg = ART.spriteToSvg(s, C, sc);
    el.style.backgroundImage = 'url("data:image/svg+xml,' + encodeURIComponent(svg) + '")';
    const size = ART.spriteSize(s);
    el.style.backgroundSize = size.w * sc + 'px ' + size.h * sc + 'px';
  });

  document.querySelectorAll('[data-sprite]').forEach((el) => {
    const s = S[el.dataset.sprite];
    if (!s) { el.textContent = '?' + el.dataset.sprite; return; }
    const override = {};
    if (el.dataset.on === 'dark') override.ink = 'white';
    if (el.dataset.on === 'cream') override.ink = 'cream';
    if (el.dataset.ink) override.ink = el.dataset.ink;
    if (el.dataset.burnt !== undefined) { override.yellow = 'bark'; override.wood = 'ink'; override.white = 'orange'; }
    el.innerHTML = ART.spriteToSvg(s, C, Number(el.dataset.scale || 3), { flip: el.dataset.flip !== undefined, override });
    el.classList.add('px');
  });

  // 場面の定義（デザイン案用。本番ではお題の結果から組み立てる）
  const burnt = { yellow: 'bark', wood: 'ink', white: 'orange' };
  const SCENES = {
    // モチ子がかまどからメロンパンを出したら焦げていた場面 48x32
    // fuse が true のとき、答えにあたる部分（パンと煙）を伏せ札で隠す
    burnt: (wall, fuse) => {
      const layers = [
        { rect: [0, 0, 48, 27], key: wall },
        { rect: [0, 19, 48, 1], key: 'stone' },
        { rect: [3, 3, 10, 8], key: 'night' },
        { rect: [3, 3, 10, 1], key: 'ink' }, { rect: [3, 10, 10, 1], key: 'ink' },
        { rect: [3, 3, 1, 8], key: 'ink' }, { rect: [12, 3, 1, 8], key: 'ink' }, { rect: [8, 3, 1, 8], key: 'ink' },
        { rect: [5, 5, 1, 1], key: 'yellow' }, { rect: [10, 7, 1, 1], key: 'white' },
        { rect: [0, 27, 48, 5], key: 'wood' },
        { rect: [0, 27, 48, 1], key: 'ink' },
        { sprite: S.kamado, x: 31, y: 11 },
        { sprite: S.mochiko, x: 4, y: 11 },
        { rect: [18, 21, 9, 1], key: 'bark' },
      ];
      if (fuse) {
        layers.push({ sprite: S.fuseda, x: 23, y: 5 });
      } else {
        layers.push(
          { rect: [24, 20, 9, 2], key: 'bark' },
          { rect: [24, 22, 9, 1], key: 'ink' },
          { sprite: S.melonpan, x: 24, y: 14, override: burnt },
          { sprite: S.kemuri, x: 24, y: 6 },
          { sprite: S.kemuri, x: 29, y: 0 },
        );
      }
      return { w: 48, h: 32, layers };
    },
    // 村の全景 98x44（ヘッダー用）
    village: (sky) => ({
      w: 98, h: 44,
      layers: [
        { rect: [0, 0, 98, 44], key: sky },
        { rect: [8, 6, 10, 2], key: 'white' }, { rect: [6, 8, 16, 2], key: 'white' },
        { rect: [62, 4, 12, 2], key: 'white' }, { rect: [59, 6, 18, 2], key: 'white' },
        { sprite: S.tsuki, x: 86, y: 3 },
        { rect: [0, 24, 30, 20], key: 'leaf' }, { rect: [4, 22, 22, 2], key: 'leaf' }, { rect: [10, 20, 10, 2], key: 'leaf' },
        { rect: [60, 26, 38, 18], key: 'leaf' }, { rect: [66, 23, 28, 3], key: 'leaf' },
        { sprite: S.ki, x: 2, y: 18 },
        { sprite: S.ie, x: 14, y: 17 },
        { sprite: S.ie, x: 70, y: 16 },
        { rect: [0, 34, 98, 10], key: 'moss' },
        { rect: [0, 34, 98, 1], key: 'ink' },
        { rect: [0, 38, 98, 2], key: 'wood' },
        { sprite: S.hatopon, x: 33, y: 22 },
        { sprite: S.genji, x: 50, y: 21, flip: true },
        { sprite: S.mikezo, x: 88, y: 24 },
      ],
    }),
  };

  document.querySelectorAll('[data-scene]').forEach((el) => {
    const def = SCENES[el.dataset.scene];
    const fuse = el.dataset.fuse !== undefined;
    const sc = def(el.dataset.wall || 'cream', fuse);
    el.innerHTML = ART.sceneToSvg(sc.w, sc.h, sc.layers, C, Number(el.dataset.scale || 4), el.dataset.title || '場面');
    el.classList.add('px');
  });

  const only = new URLSearchParams(location.search).get('only');
  if (only) {
    document.body.classList.add('only');
    document.querySelectorAll('[data-screen]').forEach((el) => {
      if (el.id !== only) el.style.display = 'none';
    });
  }
})();
