"use strict";
(() => {
  // src/pixel/svg.ts
  function spriteSize(s) {
    return { w: s.rows[0]?.length ?? 0, h: s.rows.length };
  }
  function spriteRects(s, colors, flip = false, override = {}) {
    const { w } = spriteSize(s);
    const parts = [];
    s.rows.forEach((rowStr, y) => {
      const row = flip ? [...rowStr].reverse() : [...rowStr];
      let x = 0;
      while (x < w) {
        const ch = row[x] ?? ".";
        let key = s.legend[ch] ?? null;
        if (key && override[key]) key = override[key] ?? key;
        let run = 1;
        while (x + run < w && row[x + run] === ch) run++;
        if (key) {
          const fill = colors[key];
          if (fill) parts.push(`<rect x="${x}" y="${y}" width="${run}" height="1" fill="${fill}"/>`);
        }
        x += run;
      }
    });
    return parts.join("");
  }
  function spriteToSvg(s, colors, scale = 4, opts = {}) {
    if (!Number.isInteger(scale) || scale < 1) throw new Error("scale \u306F1\u4EE5\u4E0A\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044");
    const { w, h } = spriteSize(s);
    const title = opts.title ?? s.name;
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" role="img" aria-label="${escapeAttr(title)}">` + spriteRects(s, colors, opts.flip, opts.override) + `</svg>`;
  }
  function escapeAttr(s) {
    return s.replace(/&/g, "&amp;").replace(/"/g, "&quot;").replace(/</g, "&lt;");
  }
  function sceneToSvg(w, h, layers, colors, scale = 4, title = "\u5834\u9762") {
    if (!Number.isInteger(scale) || scale < 1) throw new Error("scale \u306F1\u4EE5\u4E0A\u306E\u6574\u6570\u306B\u3057\u3066\u304F\u3060\u3055\u3044");
    const body = layers.map((l) => {
      if ("rect" in l) {
        const [x, y, rw, rh] = l.rect;
        return `<rect x="${x}" y="${y}" width="${rw}" height="${rh}" fill="${colors[l.key] ?? "#000"}"/>`;
      }
      return `<g transform="translate(${l.x} ${l.y})">${spriteRects(l.sprite, colors, l.flip, l.override)}</g>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w * scale}" height="${h * scale}" shape-rendering="crispEdges" role="img" aria-label="${escapeAttr(title)}">${body}</svg>`;
  }
  function silhouette(keys, to) {
    return Object.fromEntries(keys.map((k) => [k, to]));
  }

  // src/pixel/scenes.ts
  var SCENE_W = 48;
  var SCENE_H = 32;
  function bubble(x, y, w, h) {
    return [
      { rect: [x + 1, y, w - 2, h], key: "ink" },
      { rect: [x, y + 1, w, h - 2], key: "ink" },
      { rect: [x + 1, y + 1, w - 2, h - 2], key: "white" },
      { rect: [x + 2, y + h - 1, 3, 2], key: "ink" },
      { rect: [x + 3, y + h - 1, 1, 1], key: "white" },
      { rect: [x + 1, y + h + 1, 2, 1], key: "ink" }
    ];
  }
  function buildScene(spec, sprites) {
    const S = (id) => {
      const s = sprites[id];
      if (!s) throw new Error(`\u30C9\u30C3\u30C8\u7D75\u304C\u3042\u308A\u307E\u305B\u3093: ${id}`);
      return s;
    };
    const L = [];
    let textBox;
    switch (spec.kind) {
      case "interview": {
        L.push({ rect: [0, 0, 48, 32], key: "night" });
        for (const x of [3, 9, 15]) L.push({ rect: [x, 2, 3, 1], key: "yellow" }, { rect: [x, 3, 3, 1], key: "cream" });
        L.push({ rect: [0, 12, 48, 12], key: "white" });
        for (let x = 1; x < 48; x += 6) {
          const a = x % 12 === 1;
          L.push({ rect: [x, 14, 4, 3], key: a ? "sea" : "red" }, { rect: [x + 2, 19, 4, 3], key: a ? "moss" : "orange" });
        }
        L.push({ rect: [0, 24, 48, 8], key: "moss" }, { rect: [0, 24, 48, 1], key: "ink" });
        L.push({ sprite: S("senshu"), x: 4, y: 13 });
        L.push({ rect: [20, 19, 8, 1], key: "ink" }, { rect: [18, 18, 3, 3], key: "stone" }, { rect: [18, 18, 3, 1], key: "ink" });
        L.push(...bubble(23, 2, 24, 12));
        textBox = { x: 24, y: 3, w: 22, h: 10, ink: "ink" };
        break;
      }
      case "kaiken": {
        L.push({ rect: [0, 0, 48, 32], key: "sea" });
        for (let x = 2; x < 48; x += 6) L.push({ rect: [x, 0, 1, 24], key: "dusk" });
        L.push({ rect: [0, 24, 48, 8], key: "bark" }, { rect: [0, 24, 48, 1], key: "ink" });
        L.push({ sprite: S("kaikensha"), x: 4, y: 8 });
        L.push({ rect: [2, 20, 20, 12], key: "wood" }, { rect: [2, 20, 20, 1], key: "ink" }, { rect: [2, 20, 1, 12], key: "ink" }, { rect: [21, 20, 1, 12], key: "ink" });
        L.push({ rect: [8, 17, 1, 3], key: "ink" }, { rect: [12, 16, 1, 4], key: "ink" }, { rect: [15, 17, 1, 3], key: "ink" });
        L.push({ rect: [7, 16, 3, 2], key: "stone" }, { rect: [11, 15, 3, 2], key: "red" }, { rect: [14, 16, 3, 2], key: "stone" });
        L.push(...bubble(23, 2, 24, 12));
        textBox = { x: 24, y: 3, w: 22, h: 10, ink: "ink" };
        break;
      }
      case "ekiden": {
        L.push({ rect: [0, 0, 48, 32], key: "sky" });
        L.push({ sprite: S("kumo"), x: 30, y: 1 });
        L.push({ rect: [0, 14, 48, 6], key: "leaf" });
        for (let x = 1; x < 48; x += 4) L.push({ rect: [x, 12, 2, 4], key: x % 8 === 1 ? "dusk" : "night" }, { rect: [x, 10, 2, 2], key: "cream" });
        for (let x = 2; x < 48; x += 8) L.push({ rect: [x + 1, 7, 3, 2], key: "red" }, { rect: [x, 7, 1, 5], key: "ink" });
        L.push({ rect: [0, 20, 48, 12], key: "stone" }, { rect: [0, 20, 48, 1], key: "ink" }, { rect: [0, 26, 48, 1], key: "white" });
        L.push({ sprite: S("runner"), x: 6, y: 18 });
        L.push(...bubble(20, 21, 26, 9));
        textBox = { x: 21, y: 22, w: 24, h: 7, ink: "ink" };
        break;
      }
      case "tenki": {
        L.push({ rect: [0, 0, 48, 32], key: "sky" });
        L.push({ sprite: S("taiyou"), x: 3, y: 2 }, { sprite: S("kumo"), x: 12, y: 8 });
        for (const [x, h] of [[0, 8], [5, 12], [10, 6], [15, 10], [21, 14], [27, 7]]) L.push({ rect: [x, 32 - h, 5, h], key: "dusk" });
        L.push({ rect: [32, 3, 15, 26], key: "ink" }, { rect: [33, 4, 13, 24], key: "night" });
        textBox = { x: 33, y: 6, w: 13, h: 20, ink: "yellow" };
        break;
      }
      case "board": {
        L.push({ rect: [0, 0, 48, 32], key: "ink" });
        L.push({ rect: [2, 2, 44, 28], key: "night" });
        for (let y = 4; y < 30; y += 3) L.push({ rect: [3, y, 42, 1], key: "ink" });
        L.push({ rect: [2, 2, 44, 1], key: "dusk" }, { rect: [2, 29, 44, 1], key: "dusk" });
        textBox = { x: 4, y: 6, w: 40, h: 20, ink: "yellow" };
        break;
      }
      default: {
        L.push({ rect: [0, 0, 48, 32], key: "bark" }, { rect: [0, 26, 48, 6], key: "wood" }, { rect: [0, 26, 48, 1], key: "ink" });
        L.push({ sprite: S("terebi"), x: 2, y: 8 });
        L.push(...bubble(24, 3, 23, 14));
        textBox = { x: 25, y: 4, w: 21, h: 12, ink: "ink" };
        break;
      }
    }
    if (spec.fuse) {
      L.push({ rect: [textBox.x, textBox.y, textBox.w, textBox.h], key: "red" });
      textBox = { ...textBox, ink: "white" };
    }
    return { w: SCENE_W, h: SCENE_H, layers: L, textBox };
  }

  // src/generated/art.ts
  var PALETTES = { "yoru": { "name": "\u6848A \u591C\u306E\u5BC4\u5E2D", "colors": { "ink": "#1b1626", "night": "#2c2448", "dusk": "#4b3f72", "stone": "#8c86a8", "cream": "#f5e9c9", "white": "#fffaf0", "red": "#d9434b", "rose": "#f29aa5", "orange": "#ef8a3b", "yellow": "#ffd45e", "leaf": "#72c05b", "moss": "#3b7b4b", "sky": "#70a9dd", "sea": "#35568c", "bark": "#6c4231", "wood": "#b17b50" } }, "kawaraban": { "name": "\u6848B \u663C\u306E\u304B\u308F\u3089\u7248", "colors": { "ink": "#2b221d", "night": "#4c3c34", "dusk": "#7b6757", "stone": "#b6a58f", "cream": "#efe2c6", "white": "#fbf6e9", "red": "#c9412f", "rose": "#e9a194", "orange": "#da832c", "yellow": "#e9c25b", "leaf": "#80a45b", "moss": "#4f6f3e", "sky": "#90b4c5", "sea": "#4d7087", "bark": "#6e4b34", "wood": "#a97b53" } }, "ehon": { "name": "\u6848C \u30D1\u30B9\u30C6\u30EB\u306E\u7D75\u672C", "colors": { "ink": "#3e3456", "night": "#6c5d8f", "dusk": "#9d90c1", "stone": "#cac2de", "cream": "#fff3e2", "white": "#ffffff", "red": "#ff6f7e", "rose": "#ffb9c7", "orange": "#ffaa6c", "yellow": "#ffe08b", "leaf": "#90d795", "moss": "#50a17b", "sky": "#a0d4f6", "sea": "#5c90d2", "bark": "#9b6b53", "wood": "#d9a87d" } }, "jikkyo": { "name": "\u7B2C2\u56DE \u6848A \u6DF1\u591C\u306E\u5B9F\u6CC1\u5E2D", "colors": { "ink": "#14141f", "night": "#1e2140", "dusk": "#363b6b", "stone": "#8a8fae", "cream": "#f3ead2", "white": "#fbfaf4", "red": "#e0453a", "rose": "#f39a8f", "orange": "#f08c2e", "yellow": "#ffc94a", "leaf": "#62b85a", "moss": "#2f7d55", "sky": "#6fb2e6", "sea": "#2f5596", "bark": "#6b3f2a", "wood": "#b8794a" } }, "chanoma": { "name": "\u7B2C2\u56DE \u6848B \u304A\u8336\u306E\u9593", "colors": { "ink": "#2a1d18", "night": "#4a3328", "dusk": "#7a5b48", "stone": "#bfa98f", "cream": "#f6e7cc", "white": "#fffaf0", "red": "#c8432f", "rose": "#eba08a", "orange": "#e08a35", "yellow": "#f2c14e", "leaf": "#8bb05a", "moss": "#4d7a3e", "sky": "#8fc3cf", "sea": "#3f6f8a", "bark": "#6a4128", "wood": "#b3794a" } }, "telop": { "name": "\u7B2C2\u56DE \u6848C \u901F\u5831\u30C6\u30ED\u30C3\u30D7", "colors": { "ink": "#111111", "night": "#1b2a5c", "dusk": "#3a4f9a", "stone": "#9aa3b5", "cream": "#f2f2ea", "white": "#ffffff", "red": "#e8262d", "rose": "#ff9aa0", "orange": "#ff8a1e", "yellow": "#ffe11a", "leaf": "#3fbf4f", "moss": "#1e7f3a", "sky": "#4fb6ff", "sea": "#1f5fd1", "bark": "#5a3a22", "wood": "#a8743f" } } };
  var SPRITES = { "chochin": { "name": "\u3061\u3087\u3046\u3061\u3093", "note": "\u591C\u306E\u7D50\u679C\u767A\u8868\u306E\u98FE\u308A\u3002", "legend": { ".": null, "k": "ink", "r": "red", "y": "yellow", "o": "orange" }, "rows": ["..kk..", ".kkkk.", "krrrrk", "kryyrk", "kroork", "krrrrk", "kryyrk", ".kkkk.", "..kk.."] }, "donguri": { "name": "\u3069\u3093\u3050\u308A", "note": "\u6301\u3061\u70B9\u306E\u30A2\u30A4\u30B3\u30F3\u3002", "legend": { ".": null, "k": "ink", "b": "bark", "B": "wood", "o": "orange", "y": "yellow" }, "rows": ["...kk...", ".kkbbkk.", "kbBbbbbk", "kkkkkkkk", ".kyoook.", ".kooook.", "..kook..", "...kk..."] }, "fune": { "name": "\u30B2\u30F3\u723A\u306E\u821F", "legend": { ".": null, "k": "ink", "b": "wood", "B": "bark", "s": "sky", "w": "white" }, "rows": ["....k.....", "....kw....", "....kww...", "....kwww..", "kkkkkkkkkk", "kbbbbbbbbk", ".kBBBBBBk.", "ssssssssss"] }, "fuseda": { "name": "\u4F0F\u305B\u672D", "note": "\u30B7\u30A7\u30A2\u30AB\u30FC\u30C9\u3067\u7B54\u3048\u3092\u96A0\u3059\u672D\u3002", "legend": { ".": null, "k": "ink", "w": "white", "r": "red" }, "rows": ["kkkkkkkkkkkkkk", "kwwwwwwwwwwwwk", "kwrrrrrrrrrrwk", "kwrrrwwwwrrrwk", "kwrrwwrrwwrrwk", "kwrrrrrrwwrrwk", "kwrrrrrwwrrrwk", "kwrrrrwwrrrrwk", "kwrrrrwwrrrrwk", "kwrrrrrrrrrrwk", "kwrrrrwwrrrrwk", "kwrrrrwwrrrrwk", "kwrrrrrrrrrrwk", "kwrrrrrrrrrrwk", "kwwwwwwwwwwwwk", "kkkkkkkkkkkkkk"] }, "genji": { "name": "\u30B2\u30F3\u723A", "note": "\u91E3\u308A\u597D\u304D\u306E\u304B\u3081\u3002\u9EA6\u308F\u3089\u5E3D\u5B50\u3068\u767D\u3044\u3072\u3052\u3002", "legend": { ".": null, "k": "ink", "y": "yellow", "B": "wood", "g": "leaf", "d": "moss", "w": "white", "b": "bark", "c": "cream", "r": "red" }, "rows": ["......kkkk......", "....kkyyyykk....", "...kyyyyyyyyk...", "...krrrrrrrrk...", ".kyyyyyyyyyyyyk.", "..kkkkkkkkkkkk..", "...kggggggggk...", "...kgkggggkgk...", "...kggggggggk...", "...kgwwwwwwgk...", "..kbkwwwwwwkbk..", ".kbBbkwwwwkbBbk.", "kbBbkcccccckbBbk", "kbbbkcccccckbbbk", ".kbbbkkkkkkbbbk.", "..kgk......kgk.."] }, "hatopon": { "name": "\u30CF\u30C8\u30DD\u30F3", "note": "\u90F5\u4FBF\u5C4B\u306E\u306F\u3068\u3002\u9752\u3044\u5E3D\u5B50\u3068\u90F5\u4FBF\u304B\u3070\u3093\u3002\u3088\u304F\u8EE2\u3076\u3002", "legend": { ".": null, "k": "ink", "s": "sea", "y": "yellow", "h": "stone", "n": "dusk", "e": "leaf", "m": "moss", "o": "orange", "b": "wood", "w": "white" }, "rows": ["................", "....kkkkkkkk....", "...kssssssssk...", "...ksssyysssk...", "..kkkkkkkkkkkk..", "...khhhhhhhhk...", "..khhkhhhhkhhk..", "..khhhhoohhhhk..", "..keeehoohheek..", ".kmeeeeeeeeeemk.", ".khhhhhhhhhhhhk.", "khnhhhhhhhhhhnhk", "khnnhhhhhhbbbbhk", ".khnhhhhhhbyybk.", "..kkhhhhhhkbbk..", "...kook..kook..."] }, "hoshi": { "name": "\u661F\u7A7A", "note": "\u591C\u7A7A\u306E\u3057\u304D\u3064\u3081\u30BF\u30A4\u30EB\u3002", "legend": { ".": "night", "y": "yellow", "w": "white", "d": "dusk" }, "rows": ["................", "..........w.....", "................", "...y............", "................", "................", ".............d..", "........w.......", "................", ".d..............", "................", "..........y.....", "................", "....w...........", "................", "................"] }, "hoshi1": { "name": "\u76EE\u304C\u56DE\u308B\u661F\uFF081\u3064\uFF09", "note": "\u8EE2\u3093\u3060\u56DE\u6570\u306E\u7D75\u3002", "legend": { ".": null, "k": "ink", "y": "yellow", "o": "orange" }, "rows": ["....k.....", "...kyk....", "kkkyyykkk.", ".kyyyyyk..", "..kyoyk...", ".kyk.kyk..", ".kk...kk..", ".........."] }, "hoshi3": { "name": "\u76EE\u304C\u56DE\u308B\u661F\uFF08\u305F\u304F\u3055\u3093\uFF09", "legend": { ".": null, "k": "ink", "y": "yellow" }, "rows": ["..k.....k.", ".kyk...kyk", "..k.....k.", "....k.....", "...kyk....", "....k.....", ".k.....k..", "kyk...kyk.", ".k.....k..", ".........."] }, "icon-byou": { "name": "\u30B9\u30C8\u30C3\u30D7\u30A6\u30A9\u30C3\u30C1", "note": "\u79D2\u6570\u306E\u304A\u984C\u306E\u30A2\u30A4\u30B3\u30F3\u3002", "legend": { ".": null, "k": "ink", "w": "white", "r": "red" }, "rows": ["...kkk....", "....k..k..", "..kkkkk...", ".kwwkwwk..", "kwwwkwwwk.", "kwwwkkrwk.", "kwwwwwwwk.", ".kwwwwwk..", "..kkkkk...", ".........."] }, "icon-fukidashi": { "name": "\u5439\u304D\u51FA\u3057", "note": "\u7B2C\u4E00\u58F0\u306E\u304A\u984C\u306E\u30A2\u30A4\u30B3\u30F3\u3002", "legend": { ".": null, "k": "ink", "w": "white" }, "rows": [".kkkkkkk..", "kwwwwwwwk.", "kwkwkwkwk.", "kwwwwwwwk.", ".kkwkkkk..", "..kwk.....", "..kk......", "..........", "..........", ".........."] }, "icon-heya": { "name": "\u4EF2\u9593\u5185\u30EB\u30FC\u30E0", "legend": { ".": null, "k": "ink" }, "rows": ["..kk..kk..", ".k..kk..k.", ".k..kk..k.", "..kk..kk..", "..........", ".kkkkkkkk.", "k..k..k..k", "k..k..k..k", "kkkkkkkkkk", ".........."] }, "icon-juni": { "name": "\u30E1\u30C0\u30EB", "note": "\u9806\u4F4D\u306E\u30BF\u30D6\u306E\u30A2\u30A4\u30B3\u30F3\u30022\u672C\u306E\u30EA\u30DC\u30F3\u3068\u4E38\u3044\u30E1\u30C0\u30EB\uFF08\u661F\u306E\u523B\u5370\uFF09\u3002", "legend": { ".": null, "k": "ink", "r": "red", "s": "sky", "y": "yellow", "o": "orange" }, "rows": ["kk.....kk.", "krk...ksk.", ".krk.ksk..", "..kkkkk...", ".kyyyyyk..", "kyyyoyyyk.", "kyyoooyyk.", "kyyyoyyyk.", ".koooook..", "..kkkkk..."] }, "icon-kiri": { "name": "\u9727", "note": "\u7DE0\u52071\u6642\u9593\u524D\u304B\u3089\u30AA\u30C3\u30BA\u304C\u96A0\u308C\u308B\u9727\u306E\u30A2\u30A4\u30B3\u30F3\u3002", "legend": { ".": null, "k": "ink", "w": "white", "s": "stone" }, "rows": ["...kkk....", "..kwwwkkk.", ".kwwwwwwwk", "kwwswwwwsk", ".kkkkkkkk.", "..........", "kkkkk.kkkk", "..........", ".kkkk.kkkk", ".........."] }, "icon-nisshi": { "name": "\u65E5\u8A8C", "legend": { ".": null, "k": "ink", "w": "white", "r": "red" }, "rows": ["kkkkkkkk..", "krwwwwwk..", "krwkkkwk..", "krwwwwwk..", "krwkkkwk..", "krwwwwwk..", "krwkkwwk..", "krwwwwwk..", "kkkkkkkk..", ".........."] }, "icon-sei": { "name": "\u6B63\u306E\u5B57", "note": "\u56DE\u6570\u3092\u6570\u3048\u308B\u304A\u984C\u306E\u30A2\u30A4\u30B3\u30F3\u3002", "legend": { ".": null, "k": "ink" }, "rows": ["kkkkkkkkk.", "....k.....", "....k.....", ".k..kkkk..", ".k..k.....", ".k..k.....", ".k..k.....", "kkkkkkkkk.", "..........", ".........."] }, "icon-share": { "name": "\u30B7\u30A7\u30A2", "legend": { ".": null, "k": "ink" }, "rows": ["....k.....", "...kkk....", "..k.k.k...", "....k.....", "....k.....", "k...k...k.", "k.......k.", "k.......k.", "kkkkkkkkk.", ".........."] }, "icon-tokei": { "name": "\u6642\u8A08", "legend": { ".": null, "k": "ink", "w": "white" }, "rows": ["..kkkkk...", ".kwwkwwk..", "kwwwkwwwk.", "kwwwkwwwk.", "kwwwkkkwk.", "kwwwwwwwk.", ".kwwwwwk..", "..kkkkk...", "..........", ".........."] }, "ie": { "name": "\u6751\u306E\u5BB6", "note": "\u80CC\u666F\u306E\u5BB6\u3002\u7A93\u306F\u591C\u306B\u660E\u304B\u308A\u304C\u3064\u304F\uFF08yellow\uFF09\u3002", "legend": { ".": null, "k": "ink", "r": "red", "R": "bark", "c": "cream", "y": "yellow", "b": "wood", "s": "stone" }, "rows": [".........kk.........", "........krrk........", ".......krrrrk.......", "......krrrrrrk......", ".....krrrrrrrrk.....", "....krrrrrrrrrrk....", "...krrrrrrrrrrrrk...", "..krrrrrrrrrrrrrrk..", ".kRRRRRRRRRRRRRRRRk.", "kkkkkkkkkkkkkkkkkkkk", "..kcccccccccccccck..", "..kckkkkcccckkkkck..", "..kckyykcccckyykck..", "..kckyykcbbckyykck..", "..kckkkkcbbckkkkck..", "..kcccccckbcccccck..", "..kccccccbbcccccck..", "..kkkkkkkkkkkkkkkk.."] }, "kaikensha": { "name": "\u4F1A\u898B\u3067\u8A71\u3059\u4EBA", "note": "\u7279\u5B9A\u306E\u4EBA\u306B\u4F3C\u305B\u306A\u3044\u3001\u30B9\u30FC\u30C4\u306E\u4EBA\u3002\u53E3\u3092\u958B\u3051\u3066\u8A71\u3057\u3066\u3044\u308B\u3002", "legend": { ".": null, "k": "ink", "n": "night", "c": "cream", "w": "white", "r": "red", "s": "stone" }, "rows": [".....kkkkkk.....", "....knnnnnnk....", "...knnnnnnnnk...", "...kncccccccnk..", "...kcckccckcck..", "...kccccccccck..", "....kcccrrccck..", ".....kccccck....", "...kkkkwwkkkkk..", "..knnnnwrwnnnnk.", ".knnnnnwrwnnnnnk", ".knnnnnwrwnnnnnk", ".knnnnnwwwnnnnnk", ".knnnnnnnnnnnnnk", ".knnnnnnnnnnnnnk", ".kkkkkkkkkkkkkkk"] }, "kamado": { "name": "\u30D1\u30F3\u713C\u304D\u304B\u307E\u3069", "note": "\u30E2\u30C1\u5B50\u306E\u30D1\u30F3\u5C4B\u306E\u304B\u307E\u3069\u3002", "legend": { ".": null, "k": "ink", "r": "red", "R": "bark", "o": "orange", "y": "yellow", "s": "stone" }, "rows": ["....kkkkkkkk....", "..kkrrrrrrrrkk..", ".krrRrrrrRrrrrk.", ".krrrrrRrrrrRrk.", "krRrrrrrrrRrrrrk", "krrrrkkkkkkrrrrk", "krrrkooyyookrrrk", "krRrkoyyyyokrrrk", "krrrkooooookrRrk", "krrrkkkkkkkkrrrk", "kRrrrrRrrrrrRrrk", "krrrRrrrrRrrrrrk", "kkkkkkkkkkkkkkkk", "kssssssssssssssk", "kssssssssssssssk", "kkkkkkkkkkkkkkkk"] }, "kami": { "name": "\u7D19", "note": "\u304B\u308F\u3089\u7248\u306E\u7D19\u306E\u3057\u304D\u3064\u3081\u30BF\u30A4\u30EB\uFF08\u3068\u3053\u308D\u3069\u3053\u308D\u7E4A\u7DAD\u306E\u70B9\uFF09\u3002", "legend": { ".": "cream", "s": "stone", "w": "white" }, "rows": ["........", "..s.....", "........", ".....w..", "........", "........", ".w....s.", "........"] }, "kemuri": { "name": "\u3051\u3080\u308A", "note": "\u7126\u3052\u305F\u3068\u304D\u306E\u7159\u3002", "legend": { ".": null, "k": "ink", "w": "white", "s": "stone" }, "rows": ["...kkk..", "..kwwwk.", ".kkwwwwk", "kwwwwswk", "kwswwssk", ".kssssk.", "..kkkk..", "........"] }, "ki": { "name": "\u6751\u306E\u6728", "note": "\u80CC\u666F\u306E\u6728\u3002", "legend": { ".": null, "k": "ink", "g": "leaf", "d": "moss", "b": "bark" }, "rows": ["....kkkk....", "..kkggggkk..", ".kgggggdggk.", ".kgdggggggk.", "kggggggdgggk", "kgggdgggggdk", "kdgggggggggk", ".kggdggggdk.", ".kddgggddgk.", "..kkdddddk..", "....kbbk....", "....kbbk....", "....kbbk....", "...kkbbkk...", "............", "............"] }, "kitsune": { "name": "\u5927\u7A74\u6D3E\u306E\u30AD\u30C4\u30CD", "note": "\u89E3\u8AAC\u306E2\u4EBA\u306E1\u4EBA\u3002\u3044\u3061\u3070\u3093\u5C11\u306A\u3044\u7B54\u3048\uFF08\u5927\u7A74\uFF09\u3092\u4E88\u60F3\u3059\u308B\u3002\u7DD1\u306E\u4E0A\u7740\u3068\u9EC4\u8272\u306E\u8776\u30CD\u30AF\u30BF\u30A4\u3002", "legend": { ".": null, "k": "ink", "o": "orange", "w": "white", "m": "moss", "y": "yellow" }, "rows": [".kk..........kk.", ".kok........kok.", ".kowk......kwok.", ".koowkkkkkkwook.", ".koooooooooooook", ".kokkoooooookkok", ".kwwooooooooowwk", "..kwwwwkkwwwwk..", "...kwwwwwwwwk...", "....kkkkkkkk....", "..kmmmwyywmmmk..", ".kmmmmyyyymmmmk.", ".kmmmmmwwmmmmmk.", ".kmmmmmwwmmmmmk.", ".kmmmmmwwmmmmmk.", ".kkkkkkkkkkkkkk."] }, "kuma": { "name": "\u672C\u547D\u6D3E\u306E\u30AF\u30DE", "note": "\u89E3\u8AAC\u306E2\u4EBA\u306E1\u4EBA\u3002\u3044\u3061\u3070\u3093\u591A\u3044\u7B54\u3048\uFF08\u672C\u547D\uFF09\u3092\u4E88\u60F3\u3059\u308B\u3002\u7D3A\u306E\u4E0A\u7740\u3068\u8D64\u3044\u30CD\u30AF\u30BF\u30A4\u3002", "legend": { ".": null, "k": "ink", "b": "wood", "c": "cream", "s": "sea", "w": "white", "r": "red" }, "rows": ["..kkk......kkk..", ".kbbbk....kbbbk.", ".kbcbkkkkkkbcbk.", "..kbbbbbbbbbbk..", ".kbbbbbbbbbbbbk.", ".kbbkbbbbbbkbbk.", ".kbbbbccccbbbbk.", ".kbbbcckkccbbbk.", ".kbbbbccccbbbbk.", "..kbbbbbbbbbbk..", "...kkkkkkkkkk...", "..kssswrrwsssk..", ".ksssswrrwssssk.", ".ksssssrrsssssk.", ".ksssssrrsssssk.", ".kkkkkkkkkkkkkk."] }, "kumo": { "name": "\u96F2", "legend": { ".": null, "k": "ink", "w": "white", "s": "stone" }, "rows": ["......kkk.......", "....kkwwwk......", "...kwwwwwwkkk...", "..kwwwwwwwwwwk..", ".kwwwwwwwwwwwwk.", "kwwwwwwwwwwwswwk", "kwswwwwwwwwssswk", ".kkkkkkkkkkkkkk."] }, "maiku": { "name": "\u30B9\u30BF\u30F3\u30C9\u30DE\u30A4\u30AF", "legend": { ".": null, "k": "ink", "s": "stone", "w": "white" }, "rows": ["..kkkk..", ".kwsssk.", ".kssssk.", ".kssssk.", "..kkkk..", "...kk...", "...kk...", "...kk...", "...kk...", "...kk...", "...kk...", "...kk...", "...kk...", "...kk...", ".kkkkkk.", "kkkkkkkk"] }, "maku": { "name": "\u5E55", "note": "\u591C\u306E\u5BC4\u5E2D\u306E\u821E\u53F0\u306E\u5E55\uFF08\u3057\u304D\u3064\u3081\u7528\u306E\u30BF\u30A4\u30EB\uFF09\u3002", "legend": { "r": "red", "R": "bark", "k": "ink", "p": "rose" }, "rows": ["rrpRrrrR", "rrpRrrrR", "rrrRrrRR", "rrrRrrRR", "rrpRrrrR", "rrpRrrrR", "rrrRRrrR", "rrrRRrrR"] }, "masakaeru": { "name": "\u30DE\u30B5\u30AB\u30A8\u30EB", "note": "\u6751\u306E\u540D\u7269\u30AC\u30A8\u30EB\u3002\u3042\u3057\u305F\u306E\u4E00\u756A\u52DD\u8CA0\u306E\u53F8\u4F1A\u3002\u8D64\u3044\u8776\u30CD\u30AF\u30BF\u30A4\u3002", "legend": { ".": null, "k": "ink", "g": "leaf", "d": "moss", "w": "white", "r": "red", "p": "rose", "c": "cream" }, "rows": ["................", "...kkk....kkk...", "..kwwwk..kwwwk..", "..kwkwk..kwkwk..", ".kgwwwgkkgwwwgk.", ".kggggggggggggk.", "kgpggggggggggpgk", "kggkggggggggkggk", "kgggkkkkkkkkgggk", ".kggggggggggggk.", "..kkkrrkkrrkkk..", ".kdgrrrkkrrrgdk.", ".kdgccrkkrccgdk.", ".kdgccccccccgdk.", ".kdggkkggkkggdk.", "kkkkk.kkkk.kkkkk"] }, "melonpan": { "name": "\u30E1\u30ED\u30F3\u30D1\u30F3", "note": "\u30E2\u30C1\u5B50\u306E\u30D1\u30F3\u3002\u7126\u3052\u305F\u7248\u306F\u8272\u66FF\u3048\uFF08yellow\u2192bark\u3001wood\u2192ink\uFF09\u3067\u63CF\u304F\u3002", "legend": { ".": null, "k": "ink", "y": "yellow", "B": "wood", "w": "white" }, "rows": ["..kkkk..", ".kywByk.", "kyyyByyk", "kByyyyBk", "kyyByyyk", "kBBBBBBk", ".kkkkkk.", "........"] }, "mikezo": { "name": "\u30DF\u30B1\u8535", "note": "\u6751\u9577\u306E\u4E09\u6BDB\u306D\u3053\u3002\u8D64\u3044\u3048\u308A\u3068\u91D1\u306E\u30D0\u30C3\u30B8\u3002\u663C\u5BDD\u306E\u5834\u6240\u304C\u6C17\u307E\u3050\u308C\u3002", "legend": { ".": null, "k": "ink", "o": "orange", "w": "white", "n": "dusk", "p": "rose", "r": "red", "y": "yellow" }, "rows": ["................", "..k..........k..", "..kk........kk..", "..kok......knk..", "..koowwwwwwnnk..", ".koowwwwwwwwnnk.", ".kowkwwwwwwkwnk.", ".kwwwwwppwwwwwk.", ".kwpwwkwwkwwpwk.", "..kwwwwkkwwwwk..", "...krrrrrrrrk...", "..kwwwkyykwwwk..", "..koowwwwwwnnk..", "..kowwwwwwwwnk..", "..kwwkwwwwkwwk..", "...kkk....kkk..."] }, "mizu": { "name": "\u6CE2\u7D0B", "note": "\u300C\u4F55\u3082\u91E3\u308C\u306A\u3044\u300D\u306E\u7D75\u3002", "legend": { ".": null, "s": "sky", "w": "white", "e": "sea" }, "rows": ["..........", "..........", "...wwww...", ".ww....ww.", "w..ssss..w", ".ww....ww.", "...wwww...", ".........."] }, "mochiko": { "name": "\u30E2\u30C1\u5B50", "note": "\u30D1\u30F3\u5C4B\u306E\u3046\u3055\u304E\u3002\u3088\u304F\u7126\u304C\u3059\u3002\u8D64\u3044\u4E09\u89D2\u5DFE\u3068\u30AA\u30EC\u30F3\u30B8\u306E\u30A8\u30D7\u30ED\u30F3\u3002", "legend": { ".": null, "k": "ink", "w": "white", "c": "cream", "p": "rose", "r": "red", "o": "orange" }, "rows": ["....kk....kk....", "...kwpk..kpwk...", "...kwpk..kpwk...", "...kwpk..kpwk...", "...kwwk..kwwk...", "..kkwwkkkkwwkk..", ".krrrrrrrrrrrrk.", "kwwwwwwwwwwwwwwk", "kwwkkwwwwwwkkwwk", "kwpwwwwkkwwwwpwk", "kwwwwwwwwwwwwwwk", ".kwwwwwwwwwwwwk.", "..kcoooooooock..", "..kcoooooooock..", "..kwoooooooowk..", "...kkk....kkk..."] }, "nagagutsu": { "name": "\u9577\u3050\u3064", "note": "\u30B2\u30F3\u723A\u304C\u3088\u304F\u91E3\u308A\u4E0A\u3052\u308B\u3082\u306E\u3002", "legend": { ".": null, "k": "ink", "y": "yellow", "o": "orange" }, "rows": [".kkkk...", ".kyyk...", ".kyyk...", ".kyyk...", ".kyykkk.", ".kyyyyyk", ".koooook", ".kkkkkkk"] }, "onair": { "name": "ON AIR \u30E9\u30F3\u30D7", "legend": { ".": null, "k": "ink", "r": "red", "w": "white" }, "rows": ["kkkkkkkkkkkkkkkkkkkkkkkkkkkkk", "krrrrrrrrrrrrrrrrrrrrrrrrrrrk", "krrwwrrwrrwrrrrrwwrrwwwrwwwrk", "krwrrwrwwrwrrrrwrrwrrwrrwrrwk", "krwrrwrwrwwrrrrwwwwrrwrrwwwrk", "krwrrwrwrrwrrrrwrrwrrwrrwrwrk", "krrwwrrwrrwrrrrwrrwrwwwrwrrwk", "krrrrrrrrrrrrrrrrrrrrrrrrrrrk", "kkkkkkkkkkkkkkkkkkkkkkkkkkkkk"] }, "osara": { "name": "\u304B\u3089\u3063\u307D\u306E\u304A\u76BF", "note": "\u300C\u4F55\u3082\u7126\u304C\u3055\u306A\u3044\u300D\u306E\u7D75\u3002", "legend": { ".": null, "k": "ink", "w": "white", "s": "stone" }, "rows": ["........", "........", "........", "........", "kkkkkkkk", "kwwwwwwk", ".kssssk.", "..kkkk.."] }, "runner": { "name": "\u8D70\u308B\u4EBA", "note": "\u99C5\u4F1D\u306E\u9078\u624B\uFF08\u3069\u3053\u306B\u3067\u3082\u3044\u308B\u9078\u624B\uFF09\u3002\u305F\u3059\u304D\uFF08\u8D64\uFF09\u3092\u304B\u3051\u3066\u3044\u308B\u3002", "legend": { ".": null, "k": "ink", "c": "cream", "w": "white", "r": "red", "s": "sea" }, "rows": ["...kkk....", "..kccck...", "..kccck...", "...kkk....", "..kwrwk...", ".kwwrwwk..", "kck.wrk.k.", "...kssk.ck", "..ks..sk..", ".kc...kc..", ".kk....kk.", ".........."] }, "sakana": { "name": "\u3055\u304B\u306A", "note": "\u30B2\u30F3\u723A\u306E\u91E3\u679C\u3002", "legend": { ".": null, "k": "ink", "s": "sky", "w": "white", "e": "sea" }, "rows": ["...kkkk...", "..kssssk.k", ".kswkssskk", "kssssssssk", ".kseeeeskk", "..kkkkkk.k", ".........."] }, "senshu": { "name": "\u30A4\u30F3\u30BF\u30D3\u30E5\u30FC\u306E\u9078\u624B", "note": "\u7279\u5B9A\u306E\u9078\u624B\u30FB\u7403\u56E3\u306B\u4F3C\u305B\u306A\u3044\u3001\u3069\u3053\u306B\u3067\u3082\u3044\u308B\u9078\u624B\u3002\u53E3\u3092\u958B\u3051\u3066\u8A71\u3057\u3066\u3044\u308B\u3002", "legend": { ".": null, "k": "ink", "s": "sea", "c": "cream", "w": "white", "r": "red" }, "rows": [".....kkkkk......", "....kssssssk....", "...kkkkkkkkkk...", "....kcccccck....", "....kckcckck....", "....kcccccck....", "....kccrrcck....", ".....kkkkkk.....", "...kwwwwwwwwk...", "..kwwwwwwwwwwk..", "..kwkwwwwwwkwk..", "..kwkwwwwwwkwk..", "..kckwwwwwwkck..", "...kkwwwwwwkk...", "....kwwkkwwk....", "....kkk..kkk...."] }, "shokupan": { "name": "\u98DF\u30D1\u30F3", "legend": { ".": null, "k": "ink", "B": "wood", "c": "cream", "w": "white" }, "rows": [".kkkkkk.", "kBBBBBBk", "kBccccBk", "kBcwccBk", "kBccccBk", "kBccccBk", "kBBBBBBk", ".kkkkkk."] }, "taiyou": { "name": "\u592A\u967D", "legend": { ".": null, "y": "yellow", "o": "orange" }, "rows": ["....y..y....", ".y........y.", "....oooo....", "...oyyyyo...", "y.oyyyyyyo.y", "..oyyyyyyo..", "..oyyyyyyo..", "y.oyyyyyyo.y", "...oyyyyo...", "....oooo....", ".y........y.", "....y..y...."] }, "tamago": { "name": "\u4ECA\u65E5\u306E\u5375", "note": "\u30AB\u30E2\u306E\u5375\u3002\u6BCE\u65E51\u3064\u3001\u5168\u54E1\u306B\u540C\u3058\u5375\u304C\u914D\u3089\u308C\u308B\uFF08\u304B\u3048\u308B\u307E\u3067\u306F\u6A21\u69D8\u3060\u3051\uFF09\u3002", "legend": { ".": null, "k": "ink", "c": "cream", "w": "white", "b": "wood" }, "rows": ["....kkkk....", "...kwwcck...", "..kwwcccck..", "..kwccbccck.", ".kccccccccck", ".kccbccccbck", ".kccccccccck", ".kccccccbcck", ".kcbccccccck", "..kccccccck.", "..kccccccck.", "...kccccck..", "....kkkkk..."] }, "tegami": { "name": "\u624B\u7D19", "legend": { ".": null, "k": "ink", "w": "white", "r": "red", "s": "stone" }, "rows": ["kkkkkkkkk.", "kwkwwwkwk.", "kwwkwkwwk.", "kwwwkwwwk.", "kwwwwwrwk.", "kwwwwwwwk.", "kkkkkkkkk.", ".........."] }, "terebi": { "name": "\u30D6\u30E9\u30A6\u30F3\u7BA1\u306E\u30C6\u30EC\u30D3", "note": "\u753B\u9762\uFF08sky\uFF09\u306E\u4E0A\u306B\u3001\u304A\u984C\u306E\u7D75\u3084\u6587\u5B57\u3092\u91CD\u306D\u308B\u3002", "legend": { ".": null, "k": "ink", "b": "wood", "s": "sky", "r": "red", "y": "yellow" }, "rows": ["......k.....k.......", ".......k...k........", "........k.k.........", "kkkkkkkkkkkkkkkkkkkk", "kbbbbbbbbbbbbbbbbbbk", "kbkkkkkkkkkkkkkkbbbk", "kbksssssssssssskbbbk", "kbksssssssssssskbrbk", "kbksssssssssssskbbbk", "kbksssssssssssskbbbk", "kbksssssssssssskbybk", "kbksssssssssssskbbbk", "kbksssssssssssskbbbk", "kbkkkkkkkkkkkkkkbbbk", "kbbbbbbbbbbbbbbbbbbk", "kkkkkkkkkkkkkkkkkkkk", "..kk............kk..", "..kk............kk.."] }, "tsuki": { "name": "\u6708", "legend": { ".": null, "y": "yellow", "w": "white", "o": "orange" }, "rows": ["..yyyy..", ".yywyyy.", "yywwyyyy", "yyyyyyoy", "yyyyyyyy", "yyoyyyyy", ".yyyyyy.", "..yyyy.."] }, "yane": { "name": "\u5F79\u5834\u306E\u5C4B\u6839", "legend": { ".": null, "k": "ink", "r": "red", "R": "bark", "c": "cream" }, "rows": ["....kk....", "...krrk...", "..krrrrk..", ".krrrrrrk.", "kRRRRRRRRk", ".kcccccck.", ".kckkkkck.", ".kkkkkkkk."] }, "zzz": { "name": "\u3059\u3084\u3059\u3084", "legend": { ".": null, "k": "ink", "w": "white" }, "rows": ["....kkkk", ".....k..", "....kkkk", "kkk.....", ".k......", "kkk....."] } };

  // src/generated/_design-entry.ts
  globalThis.ART = { PALETTES, SPRITES, spriteToSvg, spriteRects, spriteSize, sceneToSvg, silhouette, buildScene };
})();
