# KAMO CUP（カモカップ）

今日の卵は、全員おなじ。隠れた得意を読んで、カモを決勝へ。1ゲーム約3分、登録なしのブラウザゲーム（ドット絵）。

## 動かす

```powershell
npm install
npm run build
npm start            # http://localhost:8787/duck.html （.env の KAMO_HOME=1 ならトップページ）
```

## テスト

```powershell
npm test                 # 自動テスト
npm run typecheck        # 型検査
npm run test:e2e:kamo    # 画面の通しテスト（npm run build のあと。Edge を使う）
```

## 資料

- 企画: [docs/concept.md](docs/concept.md)、設計: [docs/design.md](docs/design.md)、サーバー代: [docs/cost.md](docs/cost.md)、マネタイズ: [docs/monetization.md](docs/monetization.md)
- リリースまでの作業表: [docs/release-plan.md](docs/release-plan.md)、公開の手順: [docs/deploy-kamo.md](docs/deploy-kamo.md)、次にやること: [docs/next.md](docs/next.md)
- 決めたこと: [docs/decisions.md](docs/decisions.md)、良いゲームの特徴とのずれ: [docs/good-game.md](docs/good-game.md)

---

以下は第2版（まさか中継）。KAMO CUP の公開では使わないが、残しておく。

# まさか中継【仮】 テレビとニュースの端っこに賭ける

ヒーローインタビューの第一声、会見の最初のひとこと、決め台詞の回数、あしたの気温の小数点。
どうでもいい一瞬に、全員が同じお題で、無料の pt を賭ける。当てた人が少ないほど配当が高い（パリミュチュエル方式）。
結果は「〇人中〇人」のカードにして、答えを伏せたままシェアできる。

- 実際のお金は一切扱わない。pt はお題ごとに配り直し、換金・売買・景品・譲渡はできない。
- 登録なし・スマホで、開いて10秒で遊べる。お題は毎晩21時に公開、締切は出来事の直前。
- 締切のあと、名札のある人が結果を報告し、運営が公開の記録で確かめて確定する。

企画と設計の文書は [docs/](docs/) にある（入口は [docs/concept.md](docs/concept.md)、決めたことは [docs/decisions.md](docs/decisions.md)、次にやることは [docs/next.md](docs/next.md)）。
第1版「まさか村」（架空の村のお題）からの方向転換の経緯は decisions.md の D035〜。

## ローカルで動かす（Windows）

必要なもの: Node.js 22 以上（node:sqlite を使う）、git。画面のテストには Microsoft Edge（Windows に最初から入っている）。

```powershell
npm install
copy .env.example .env      # ADMIN_TOKEN と HASH_SALT に長いランダムな文字列を入れる
npm run build               # ドット絵を書き出し、画面をまとめる（dist/）
npm start                   # http://localhost:8787
```

- お題は `/admin`（管理用トークンで入る）の「お題を作る」で、ひな形・日付・締切・出来事を入れて予約する。入っていない日は天気のお題が自動で出る。
- 締切を待たずに試すには、`.env` で `ALLOW_CLOCK=1` にして、管理画面の「1時間進める」を使う。
- お試し運用（招待した人だけ）にするには `.env` の `INVITE_CODES` にコードを入れる（カンマ区切り）。
- DB は `data/masaka.db`（SQLite）。消せば最初からやり直せる。

## テスト

```powershell
npm test            # 単体・API のテスト（Vitest）
npm run test:e2e    # 画面の通しテスト（npm run build のあとで。Edge を使う）
npm run sim         # 得点のシミュレーション → docs/scoring-sim.md
```

通しテストは「予約 → 公開 → 招待 → 賭ける → 霧 → 締切 → 報告 → 確定 → 結果 → シェア → 着地 → 感想 → 次のお題」を本物の画面で通し、
スクリーンショットを [docs/images/app/](docs/images/app/) に保存する（`E2E_WIDTH=320 E2E_SHOTS=docs/images/app-320` で狭い幅も）。

## 完成イメージの資料（PDF）

[docs/sample/masaka-chukei-sample.pdf](docs/sample/masaka-chukei-sample.pdf)（第2版・A4横・13ページ）。仮の参加者40人で11月の架空の日程を模擬運用した実物の画面。
第1版は [docs/sample/v1-masaka-mura-sample.pdf](docs/sample/v1-masaka-mura-sample.pdf)。作り直すとき:

```powershell
npm run build
npx tsx scripts/sample-shots.ts        # 模擬運用して撮る → docs/sample/img/
npx tsx scripts/preview-card.ts docs/sample/img
npx tsx scripts/preview-scenes.ts docs/sample/img/scenes.png
npx tsx scripts/build-sample-pdf.ts    # docs/sample/index.html を PDF にする
```

## ドット絵・お題を直す

| 直したいもの | 場所 | 反映 |
|---|---|---|
| ドット絵（1文字＝1ドット） | [assets/sprites/*.json](assets/sprites/) | `npm run sprites`（`npm run build` にも含まれる） |
| 色（16色のパレット） | [assets/palettes.json](assets/palettes.json) の `jikkyo` | 同上 |
| お題のひな形（文・答え・判定のきまり） | [content/templates.json](content/templates.json) | サーバーの再起動（`npm test` で形の誤りを検査） |
| ニュースの取り込み先 | [content/news-sources.json](content/news-sources.json) | 同上（利用規約を確かめてから `enabled: true`） |
| 名札のことば・理由・NGワード・禁止カテゴリ・感想の選択肢 | [content/words.json](content/words.json) | 同上 |

デザイン案（静的HTML）は [design/](design/) にある（第2回は design/v2/）。ブラウザで直接開ける。

## 主なコマンド

| コマンド | 内容 |
|---|---|
| `npm run build` | ドット絵の書き出し＋画面のビルド |
| `npm start` | ローカルのサーバー（Node＋SQLite） |
| `npm run sprites` | assets/ のドット絵を検査して書き出す |
| `npm run glyphs` | DotGothic16 からシェア画像用の文字の格子を作り直す（ネットワークが必要。ふだんは不要） |
| `npm run typecheck` | 型の検査 |

## 本番（Cloudflare Workers）

設定は [wrangler.toml](wrangler.toml)（10分ごとの Cron で公開・締切、6時間ごとにニュースの取り込み）。
デプロイは費用と外部への公開を伴うので、手順は [docs/next.md](docs/next.md) の4章にまとめてある。

## ライセンスの注意

- フォント DotGothic16（Fontworks）と Zen Kaku Gothic New は SIL Open Font License 1.1。
  シェア画像用に DotGothic16 を16ドットの格子に写したデータ（src/generated/glyphs.ts）を含む。ライセンス文は [assets/font/DotGothic16-OFL.txt](assets/font/DotGothic16-OFL.txt)。
- ドット絵はすべてこのプロジェクトのために1ドットずつ描いたもの。
