# KAMO CUP（カモカップ）

今日の卵は、全員おなじ。隠れた得意を読んで、カモを決勝へ。1ゲーム約3分、登録なしのブラウザゲーム（ドット絵）。
引退すると、同じ卵を育てた全員の中の「上位〇%」が動く引退カードになり、答えを伏せたままシェアできる。
21時の「今日の決勝」では、みんなのカモに無料の pt で予想できる（実際のお金は一切使わない）。

## 動かす

```powershell
npm install
npm run build
npm start            # http://localhost:8787/
```

設定は `.env`（[.env.example](.env.example) をコピー）。

## テスト

```powershell
npm test             # 自動テスト
npm run typecheck    # 型検査
npm run test:e2e     # 画面の通しテスト（npm run build のあと。Edge を使う）
```

## 開発用の道具（scripts/）

- `duck-skill.ts` 腕の差（読む人とでたらめの優勝率）／`duck-sashi.ts` 差しの決まり方／`duck-race-feel.ts` レースの長さと逆転／`duck-final-read.ts` 決勝の予想が読めるか
- `duck-shots.ts` 画面の見本の撮影／`duck-card.ts` 引退カードの見本（PNG・GIF）
- `kamo-counts.ts` どこでやめているかの日ごとの人数（公開後に使う）

## 資料

- 企画: [docs/concept.md](docs/concept.md)、設計: [docs/design.md](docs/design.md)、得点: [docs/scoring.md](docs/scoring.md)、サーバー代: [docs/cost.md](docs/cost.md)、マネタイズ: [docs/monetization.md](docs/monetization.md)
- 宣伝: [docs/promotion.md](docs/promotion.md)、疑似ユーザーの声: [docs/user-voices.md](docs/user-voices.md)
- 公開の手順: [docs/deploy-kamo.md](docs/deploy-kamo.md)、次にやること: [docs/next.md](docs/next.md)
- 決めたこと: [docs/decisions.md](docs/decisions.md)、良いゲームの特徴とのずれ: [docs/good-game.md](docs/good-game.md)
- 調べたこと・アイディア出し（それまでの企画を含む記録）: [docs/research.md](docs/research.md)、[docs/ideas.md](docs/ideas.md)
