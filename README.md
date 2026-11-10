# まさか村 あしたの一番勝負

ドット絵の村の住人が、あした何をやらかすか。全員が同じお題に、毎日配られる どんぐり を賭ける。
当てた人が少ないほど配当が高い（パリミュチュエル方式）。結果は「〇人中〇人」のカードにして、答えを伏せたままシェアできる。

- 実際のお金は一切扱わない。どんぐりは毎日配り直し、換金・売買・景品・譲渡はできない。
- 登録なし・スマホで、開いて10秒で遊べる。毎晩21時に締切・結果発表・次のお題。

企画と設計の文書は [docs/](docs/) にある（入口は [docs/concept.md](docs/concept.md)、決めたことは [docs/decisions.md](docs/decisions.md)）。

## ローカルで動かす（Windows）

必要なもの: Node.js 22 以上（node:sqlite を使う）、git。画面のテストには Microsoft Edge（Windows に最初から入っている）。

```powershell
npm install
copy .env.example .env      # ADMIN_TOKEN と HASH_SALT に長いランダムな文字列を入れる
npm run build               # ドット絵を書き出し、画面をまとめる（dist/）
npm start                   # http://localhost:8787
```

- 開発中に締切を待たずに試すには、`.env` で `ALLOW_CLOCK=1` にして、`/admin`（管理用トークンで入る）の「1時間進める」を使う。
- DB は `data/masaka.db`（SQLite）。消せば最初からやり直せる。

## テスト

```powershell
npm test            # 単体・API のテスト（Vitest）
npm run test:e2e    # 画面の通しテスト（npm run build のあとで。Edge を使う）
npm run sim         # 得点のシミュレーション → docs/scoring-sim.md
```

通しテストは「お題に挑む → 回答 → 霧 → 締切 → 集計 → 結果表示 → シェア → 検証」を本物の画面で通し、
スクリーンショットを [docs/images/app/](docs/images/app/) に保存する。

## 完成イメージの資料（PDF）

[docs/sample/masaka-mura-sample.pdf](docs/sample/masaka-mura-sample.pdf)（A4横・10ページ）。実物の画面とシェアカードで、遊びの流れと見た目をまとめたもの。作り直すとき:

```powershell
npm run build
npx tsx scripts/sample-shots.ts        # 仮の参加者40人が遊んだ村を作って撮る → docs/sample/img/
npx tsx scripts/build-sample-pdf.ts    # docs/sample/index.html を PDF にする
```

撮り直すと、乱数で毎回お題と結果が変わる。資料の「配当の例」と「投稿する文の例」の数字は、撮り直したら合わせて直す。

## ドット絵・お題を直す

| 直したいもの | 場所 | 反映 |
|---|---|---|
| ドット絵（1文字＝1ドット） | [assets/sprites/*.json](assets/sprites/) | `npm run sprites`（`npm run build` にも含まれる） |
| 色（16色のパレット） | [assets/palettes.json](assets/palettes.json) の `yoru` | 同上 |
| 住人・村のお題のひな形・確率のクセ | [content/village.json](content/village.json) | サーバーの再起動（`npm test` で形の誤りを検査） |
| 日曜特番の作り置き | [content/odai-stock.json](content/odai-stock.json) | 同上 |
| 表示名のことば・理屈ふだ・NGワード | [content/words.json](content/words.json) | 同上 |

ドット絵のデザイン案（静的HTML）は [design/](design/) にある。ブラウザで直接開ける。

## 主なコマンド

| コマンド | 内容 |
|---|---|
| `npm run build` | ドット絵の書き出し＋画面のビルド |
| `npm start` | ローカルのサーバー（Node＋SQLite） |
| `npm run sprites` | assets/ のドット絵を検査して書き出す |
| `npm run glyphs` | DotGothic16 からシェア画像用の文字の格子を作り直す（ネットワークが必要。ふだんは不要） |
| `npm run typecheck` | 型の検査 |

## 本番（Cloudflare Workers）

設定は [wrangler.toml](wrangler.toml)。デプロイは費用と外部への公開を伴うので、手順は [docs/next.md](docs/next.md) にまとめてある。

## ライセンスの注意

- フォント DotGothic16（Fontworks）と Zen Kaku Gothic New は SIL Open Font License 1.1。
  シェア画像用に DotGothic16 を16ドットの格子に写したデータ（src/generated/glyphs.ts）を含む。ライセンス文は [assets/font/DotGothic16-OFL.txt](assets/font/DotGothic16-OFL.txt)。
- ドット絵はすべてこのプロジェクトのために1ドットずつ描いたもの。
