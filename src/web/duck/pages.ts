/**
 * KAMO CUP の読みものページ（遊び方・利用規約・プライバシー）。文はここ1か所で直す。
 * 規約とプライバシーは下書き。お金・換金・個人情報を扱わないので、専門家の確認は広告で収入が出るときまで後回し（持ち主の判断）。
 * 運営者の名前と問い合わせ先は、サーバーの環境変数（KAMO_OPERATOR・KAMO_CONTACT）から差し込む（コードに書かない）。
 */

export type PageKind = 'how' | 'stream' | 'terms' | 'privacy';

export const PAGE_TITLE: Record<PageKind, string> = { how: '遊び方', stream: '配信・動画OK', terms: '利用規約', privacy: 'プライバシー' };

/** ページの本文（HTML）。operator・contact は esc 済みの文字列を渡す。 */
export function pageHtml(kind: PageKind, operator: string, contact: string, en = false): string {
  if (en) return pageHtmlEn(kind, operator, contact);
  const who = operator || '（公開前に記入）';
  const ask = contact || '（公開前に記入）';
  switch (kind) {
    case 'stream':
      return `
        <h2>配信・動画のきまり</h2>
        <p><b>KAMO CUP は、申し込みなしで配信・動画にしてかまいません。</b>個人でも会社でも同じです。</p>
        <ul class="guide">
          <li>生配信、録画の動画、切り抜き、ショート動画：OK</li>
          <li>配信や動画での収益化（広告・投げ銭・メンバーシップ）：OK</li>
          <li>ゲームの BGM・効果音をそのまま流す：OK</li>
          <li>引退カードの画像、画面のスクリーンショット：OK</li>
          <li>概要欄などに「KAMO CUP」と URL を書いてもらえるとうれしいです（なくても大丈夫です）</li>
        </ul>
        <h2>やめてほしいこと</h2>
        <ul class="guide">
          <li>カモの名前で、人を傷つけること</li>
          <li>公式やほかの人になりすますこと</li>
          <li>ゲームの絵や音を使ったグッズなどを売ること</li>
        </ul>
        <h2>リスナーと遊ぶ</h2>
        <ol class="guide">
          <li>今日の卵は一羽ずつちがいます（能力の合計は全員おなじ）。自分のカモの得意は、自分で読みます。レース表（コース・天気・レース名）は全員おなじなので、「今日の G2」の話ができます</li>
          <li>挑戦状のリンクをコメント欄に貼ると、リスナーが1対1で挑めます</li>
          <li><b>リスナー参戦</b>: 「友だちと勝負」の「リスナー参戦（配信者向け）」で部屋を作り、合言葉かリンクを配ると、入ったリスナーのカモが、その日のあなたのレースの相手に出ます（出走表に「リスナー」の札）。あなたのカモも、リスナーのレースに出ます</li>
          <li><b>みんなで予想</b>: 部屋のリスナーは、あなたのカモの次のレースの着（勝つ・2・3着・4着以下）を無料で予想できます。出走前の画面に「みんなの予想」の人数が出るので、読み上げてから走ると盛り上がります</li>
          <li>パソコンの広い画面では、自動で大きく映ります。大逆転や KAMO CUP 優勝のときは、画面に大きく出ます</li>
        </ol>
        <p>未勝利戦を勝ち上がったあと、次のレースの前に数秒だけ広告の枠が出ます（いまは本物の広告ではなく、枠だけです。D223）。</p>
        <h2>音楽・効果音</h2>
        <p>音楽：魔王魂（https://maou.audio/）。効果音：こんとどぅふぇ（https://conte-de-fees.com/）・イワシロ音楽素材（https://iwashiro-sounds.work/）。配信や動画で流してかまいません（音の素材だけを取り出して配ることはできません）。</p>
`;
    case 'how':
      return `
        <h2>1日の流れ</h2>
        <ol class="guide">
          <li><b>毎日0時に、新しい今日の卵。</b>タップして割る。<b>卵は一羽ずつちがいます</b>（能力の合計は全員おなじ）。得意な区間・天気・好物・性格・くせは隠れています。オスとメスがいて、オスはしっぽの上に巻き毛があります（強さとは関係なし）。</li>
          <li><b>血統</b>: 卵を割る前に、自分が育てたカモを親に選べます（父はオス・母はメス。父には種カモも）。親の得意な区間と天気を受け継ぎやすくなり、何代目かが引退カードに載ります。強さの合計は全員おなじなので、親の得意を知っているほど読みやすい、という差だけです。毎日、昨日のカモの子が生まれていきます。</li>
          <li><b>その日のうちに、続けて走ります</b>（1戦1分ほど）。</li>
          <li>未勝利戦と L は、1着で上のクラスへ（1・2戦目で勝てば、L をとばして重賞へ。5戦目までに重賞で勝てないと L に下がります）。<b>未勝利戦は7〜9戦</b>（成長の型で変わる。早熟7・ふつう8・晩成9）で勝てなければ引退です。</li>
          <li>L を勝つと重賞。G3 と G2 のレースから選びます。G3 1着で賞金2・G2 1着で3・2着で1がたまり、3たまると G1 へ（G2 を勝てばすぐ）。</li>
          <li><b>L では4着以下が3回続くと、重賞では2回続くと引退</b>です（上のクラスに上がったら数え直し）。成長の型の戦数（早熟8・ふつう11・晩成15戦）で衰えきっても引退です。引退がかかるレースの前には、赤い帯で知らせます。</li>
          <li>G1 を勝つと KAMO CUP の出走権。次の1戦が KAMO CUP（最後の1戦。10羽立て）で、待たずに走れます。人のカモが足りない枠は、レジェンドのカモが埋めます。走ったら引退です（勝てば KAMO CUP 優勝）。重賞（G3・G2）と G1 は8羽立てです。</li>
          <li>出走前に、レースを選び、調教し、エサをあげ、作戦を選ぶ（作戦は2戦目から）。迷ったら「おまかせで出走」。</li>
          <li>カモによっては、生まれつきの「くせ」（赤）があります（出遅れぐせ・雨ぎらいなど）。くせがあるぶん、得意な区間が速くなっています。くせが出る場面（雨ぎらいなら雨のレース）を避けるのがコツ。出遅れぐせは、はじめて勝つか「ふれあう」調教で直ります。わざ（青）はレースと調教で覚えます。</li>
          <li>引退したら「読み当て」。得意な区間・天気・性格を当てる。引退カードには、その日の走りから「ひとこと」が付き、今日の卵を育てた全員の中の順位が出ます。答えは載らないので、そのままシェアできます。</li>
          <li>その日のうちに引退しなかったカモは、次の日に、走った分で引退します。引退したカモは、ゴーストとしてほかの人のレースを走り続け、その結果が届きます。</li>
        </ol>
        <h2>うまくなるコツ</h2>
        <ol class="guide">
          <li>区間の順位と調教の手ごたえから、得意な区間を読む。<b>得意な区間が長いコース</b>を選ぶ。</li>
          <li>調教は「効く（今日のレースに効く）」か「読める（まだ分からない区間を知る）」かを選ぶ。</li>
          <li>好物でやる気が上がる。同じエサが続くとすねる。</li>
          <li><b>とくべつなエサ</b>（どれも一長一短）: サイダー（やる気が上がるが、調教の伸びは半分）・おかゆ（やる気が下がっているとき）・お祝いケーキ（勝ったあと。やる気と調子が上がるが体が重い）・どんぐり（根性が出るが出だしがのんびり）・はちみつ湯（雨のレースだけ。調子が上がるが体が重い）・氷のかけら（晴れのレースだけ。落ち着くが調子が少し下がる）・木の実（調教の伸びが1.5倍。やる気は上がらない）。性格で反応が変わる。</li>
          <li>やる気は勝ち負けのほかにも動く。区間で一番速かった・好きな天気で走れた・性格に合った出来事（負けず嫌いの惜しい2着、お調子者が先頭を走った、さびしがりが大勢と、目立ちたがりが大きなレースで）なら、負けても上がる。まじめなカモは大負けしても下がらない。</li>
          <li><b>出走前の表情</b>: 出走表のカモの表情や仕草（にっこり・半目・足ぶみ・あくび）が、今日の調子の手がかり。ただし半分しか顔に出ず、性格でずれる（お調子者はいつもにこにこ、まじめは顔に出ない、など）。</li>
          <li><b>作戦は6つ</b>（大逃げ・逃げ・先行・自在・差し・追い込み）。出走表で、前に行くカモ（大逃げ・逃げ・先行）の数を見る。<b>前に行くカモが多いと前がばてて、差し・追い込みが届く</b>。いなければ逃げが残る。先行は、直線で先頭のすぐ後ろにいれば抜け出せる。カモの気質で合う作戦がちがう（気が強いと逃げ、おっとりなら追い込み）。</li>
          <li>出走表の「〇戦〇勝」は、そのカモの戦績。戦績のよいカモほど人気になる（未勝利戦では、印と予想オッズは出しません）。</li>
          <li><b>コースの状態</b>: 前の晩が雨だと、次の日のコースは「重」か「やや重」（風のあとは、ときどき「やや重」）。陸がぬかるんで遅く、重いカモほど沈み、水は増水して速い。全員おなじ。対戦は整えたコース（良）。</li>
          <li><b>コース</b>: どのコースもまっすぐ。違うのは、陸・水・空の長さと順番だけ（コースの帯で分かる）。</li>
          <li><b>位置取り（フリーレーン）</b>: スタートしたら枠は関係なし。先行はラチ沿いの内へ寄り、差しは外めにかまえ、ほかは空いていれば少しずつ内へ。ゴール前で前がふさがると、外へ持ち出す。</li>
          <li>実況と調教のようすに、性格が出る。</li>
        </ol>
        <h2>対戦（人のカモと）</h2>
        <p>今日のカモか、カモ小屋の引退したカモ（引退したときのまま）で、人と勝負できます。戦績と順位には入りません。</p>
        <p><b>ハンデ戦</b>: 強いカモほど後ろからスタートします。出走するカモのうち、いちばん下の段のカモとの差だけ下がります（未勝利 0m・L 14m・重賞 24m・G1 32m・G1 優勝 36m）。強いカモが少し有利なくらいにしてあり、未勝利のカモでも G1 優勝のカモに3回に1回ほど勝てます。</p>
        <ul class="guide"><li><b>挑戦状</b>: コースと天気を見て手順を決め、リンクを友だちに送ります。受けた人は1対1で挑めます（負けたら手順を変えて3回まで・7日まで）。</li></ul>
        <h2>予想する</h2>
        <p>ホームの「予想する」から、1レースに1羽予想できます（無料の pt。外れても減りません）。当てた人が少ないほど、もらえる pt が多いです。</p>
        <ul class="guide"><li><b>毎時の予想レース</b>: 毎時0分に発走。最近の G1・G2 を走った人のカモと名物のカモの10羽。次に発走するレースを、発走まで予想できます。当たりは 20pt × 倍率。当てたら「〇人中△人だけ」の的中カードをシェアできます。</li>
</ul>
        <p>締切のあと、全員で同じレースを見ます。</p>`;
    case 'terms':
      return `
        <p>この規約は、KAMO CUP（以下「本サービス」）を使うときの決まりです。本サービスを使った人は、この規約に同意したものとします。</p>
        <h2>1. 本サービスについて</h2>
        <p>本サービスは、カモを育ててレースを楽しむ、無料のブラウザゲームです。登録なしで遊べます。</p>
        <h2>2. ポイント（pt）について</h2>
        <p>ゲームの中の pt は、遊びの記録です。<b>お金を払って買うことはできず、お金・商品・景品・他のサービスのポイントと交換することもできません。ほかの人に渡すこともできません。</b>
          pt や順位は、運営の判断で直したり、消したりすることがあります。</p>
        <h2>3. 禁止すること</h2>
        <ul class="guide">
          <li>プログラムなどで自動で遊ぶこと、通信を書き換えること、不具合を利用すること</li>
          <li>たくさんの端末や回線を使って、順位や予想の人数を動かすこと</li>
          <li>人を傷つける名前、実在の人や会社の名前、宣伝の名前をカモにつけること</li>
          <li>本サービスや、ほかの人の遊びをじゃますること</li>
          <li>法律や公序良俗に反すること</li>
        </ul>
        <p>これらにあたると運営が判断したときは、記録の取り消しや、利用の制限をすることがあります。</p>
        <h2>4. 公開される情報</h2>
        <p>カモの名前・見た目・戦績・順位は、ほかの人の出走表や今夜の予想レース、シェアのページに表示されることがあります。</p>
        <h2>5. 広告</h2>
        <p>本サービスには、広告が表示されることがあります。広告の中身や、その先のサービスについて、運営は責任を負いません。</p>
        <h2>6. 変更・停止</h2>
        <p>運営は、予告なく本サービスの中身を変えたり、止めたりすることがあります。</p>
        <h2>7. 責任の範囲</h2>
        <p>本サービスは、そのままの状態で提供します。本サービスを使ったこと、使えなかったことで生じた損害について、運営に故意または重大な過失がある場合を除き、運営は責任を負いません。</p>
        <h2>8. 規約の変更</h2>
        <p>この規約は、必要に応じて変えることがあります。変えたときは、このページでお知らせします。</p>
        <h2>9. 準拠法</h2>
        <p>この規約は、日本の法律に従って解釈します。</p>
        <p class="muted">運営: ${who}　／　問い合わせ: ${ask}</p>`;
    case 'privacy':
      return `
        <p>本サービスで扱う情報と、その使い方です。<b>名前・メールアドレス・電話番号などの個人情報は預かりません。</b></p>
        <h2>1. 扱う情報</h2>
        <ul class="guide">
          <li>端末を見分ける番号（クッキー）。ランダムに作った番号で、あなたが誰かは分かりません</li>
          <li>回線のまとまりから作った符号（IP アドレスの一部・ブラウザの種類などをまとめて、元に戻せない形にしたもの）。不正対策だけに使います</li>
          <li>遊んだ記録（カモの名前・見た目・選んだ手順・戦績・順位・今夜の予想レースの予想）</li>
          <li>シェアのリンクから来たとき: どのリンク（引退カード・挑戦状）から来たか。来た人とシェアした人の両方にお礼の pt を入れるためと、同じ人のずるを防ぐためだけに使います</li>
          <li>どこまで遊んだかの人数（卵を割った・2戦目に出た・シェアを押した、など決まった出来事だけを日ごとの人数で数えます。1人1日1回を見分けるための端末の番号は3日で消します）</li>
          <li>端末の中だけに保存するもの（音の設定・図鑑の写し）。サーバーには送りません</li>
          <li>Google・LINE・X とつないだとき（任意）: そのアカウントの番号（提供元が決めた、あなたを見分ける番号）だけを残します。名前・メールアドレス・写真は残しません（X は、番号を受け取る窓口が名前とユーザー名もいっしょに返しますが、残しません。投稿の権限は求めません）。ほかの端末で同じ記録をよびだすためだけに使います</li>
        </ul>
        <h2>2. 使う目的</h2>
        <p>ゲームの結果を決めて保存するため、順位や「当てたのは〇人」を出すため、不正や荒らしを防ぐため、サービスを良くするための集計（個人を特定しない形）のため。</p>
        <h2>3. ほかの人に渡すこと</h2>
        <p>法律にもとづく場合を除き、ほかの人や会社に渡しません。</p>
        <h2>3-2. 広告について</h2>
        <p>本サービスは、Google などの広告の会社（第三者配信事業者）の広告を表示することがあります。広告の会社は、クッキーを使って、このサイトやほかのサイトにこれまでに来たことをもとに、広告を表示します。Google が広告のクッキーを使うことで、Google と提携先は、このサイトやほかのサイトへの訪問をもとに、広告を出せます。</p>
        <p>見る人に合わせた広告は、<a href="https://adssettings.google.com/" target="_blank" rel="noopener">Google の広告設定</a>で止められます。ほかの広告の会社のクッキーは、<a href="https://www.aboutads.info/" target="_blank" rel="noopener">www.aboutads.info</a> で止められます。広告の会社がクッキーをどう扱うかは、<a href="https://policies.google.com/technologies/ads?hl=ja" target="_blank" rel="noopener">Google の広告に関するポリシー</a>をご覧ください。</p>
        <p>広告は、お金を賭けることとは関係ありません。本サービスの pt は無料で配るもので、売り買い・換金はできません。</p>
        <h2>4. 保存する期間</h2>
        <p>遊んだ記録は、サービスを続けている間保存します。引き継ぎのコードは24時間で消えます。</p>
        <h2>5. 消してほしいとき</h2>
        <p>ブラウザのクッキーを消すと、この端末と記録のつながりはなくなります。サーバーの記録を消してほしいときは、問い合わせ先までご連絡ください。</p>
        <h2>6. 変更</h2>
        <p>この方針は、必要に応じて変えることがあります。変えたときは、このページでお知らせします。</p>
        <p class="muted">運営: ${who}　／　問い合わせ: ${ask}</p>`;
  }
}

/** 英語の版。規約とプライバシーは要約で、日本語の版を正とする。 */
function pageHtmlEn(kind: PageKind, operator: string, contact: string): string {
  const who = operator || '(to be filled in before launch)';
  const ask = contact || '(to be filled in before launch)';
  switch (kind) {
    case 'stream':
      return `
        <h2>Streaming and videos</h2>
        <p><b>You may stream KAMO CUP or make videos of it without asking.</b></p>
        <ul class="guide">
          <li>Live streams, videos, clips and shorts: OK</li>
          <li>Monetizing them (ads, tips, memberships): OK</li>
          <li>Playing the game's music and sounds: OK</li>
          <li>Retirement card images and screenshots: OK</li>
          <li>A credit ("KAMO CUP" and the URL) is welcome but not required</li>
        </ul>
        <h2>Please don't</h2>
        <ul class="guide"><li>Hurt people with duck names</li><li>Pretend to be the official account or someone else</li><li>Sell goods using the game's art or sounds</li></ul>
        <h2>Play with your viewers</h2>
        <ol class="guide">
          <li>Every duck is different today (everyone has the same total ability). Read your own duck's strengths. The race card (course, weather, race names) is the same for everyone, so you can talk about today's G2</li>
          <li>Paste a challenge link in your chat, and viewers can race you one on one</li>
          <li><b>Viewer races</b>: open a room under "Race a friend" → "Viewer races (for streamers)" and share the code or link. Viewers who join have their ducks race against yours that day (marked "Viewer" in the field), and your duck appears in their races</li>
          <li><b>Viewer picks</b>: viewers in your room can pick how your duck will do in its next race (Win, 2nd-3rd, 4th or lower) for free. The pre-race screen shows the counts, so read them out before you start</li>
          <li>On a wide PC screen the game is shown large automatically. Big comebacks and KAMO CUP wins pop up on screen</li>
        </ol>
        <p>After a duck wins its way out of the maiden races, a short ad break (a few seconds) shows before the next race. For now it is only an empty ad space, not a real ad.</p>
        <h2>Music and sound effects</h2>
        <p>Music: MaouDamashii (https://maou.audio/). Sound effects: Conte de Fees (https://conte-de-fees.com/) and Iwashiro Sounds (https://iwashiro-sounds.work/). You can play them on streams and in videos (but you may not extract and share the sound files themselves).</p>
`;
    case 'how':
      return `
        <h2>A day of KAMO CUP</h2>
        <ol class="guide">
          <li><b>A new egg every day at midnight (JST).</b> Tap to crack it. <b>Every egg is different</b> (everyone has the same total ability). Best section, weather, favorite food, personality and quirks are hidden. Ducks are male or female; males have a curled tail feather (no effect on strength).</li>
          <li><b>Bloodline</b>: before cracking the egg, you can choose ducks you raised as parents (sire: male, dam: female; champion sires can be sires too). The egg tends to inherit their best section and weather, and the generation appears on the retirement card. Total ability stays the same for everyone, so knowing the parents only helps you read. Each day, yesterday's duck can have a chick.</li>
          <li><b>Run its races in a row the same day</b> (about a minute each).</li>
          <li>Rookie races and L: only a win moves you up (win race 1 or 2 to skip L and jump to graded races; no graded win by race 5 sends you back to L). <b>No win in 7 to 9 rookie races</b> (depends on growth type: early 7, normal 8, late 9) means retirement.</li>
          <li>Win the L and you reach graded races: pick a G3 or G2. Earnings: G3 win 2, G2 win 3, 2nd place 1. At 3 you enter the G1 (a G2 win gets you there at once).</li>
          <li><b>In L, 3 finishes of 4th or worse in a row means retirement; in graded races, 2 in a row</b> (the count resets when you move up). A duck also retires when it has faded (early 8, normal 11, late 15 races). A red banner warns you before a race that could end its career.</li>
          <li>Win a G1 to earn a KAMO CUP entry. Your duck's next race is the KAMO CUP (its final race, 10 ducks), with no waiting. Empty seats are filled by legend ducks. Your duck retires after it (a win makes it a KAMO CUP champion). Graded races (G3, G2) and G1s run 8 ducks.</li>
          <li>Before each race, choose the race, training, food and tactic (tactics from race 2). Not sure? Press "Auto race".</li>
          <li>Some ducks are born with habits (red), like Slow starter or Hates rain. In exchange, their best section is faster. Avoid the moments a habit shows (rain races for Hates rain). Slow starter goes away after a first win or bonding training. Skills (blue) are learned through races and training.</li>
          <li>When it retires, guess its best section, favorite weather and personality. The retirement card gets a short tag from its day and shows your rank among everyone who raised today's egg. No answers are shown, so share it freely.</li>
          <li>A duck that doesn't retire by the end of the day retires the next day with the races it ran. Retired ducks keep racing as ghosts in other players' races, and you hear how they did.</li>
        </ol>
        <h2>Tips</h2>
        <ol class="guide">
          <li>Read section ranks and training feel. <b>Pick courses whose longest section suits your duck.</b></li>
          <li>Training: "Boost" helps today's race, "Reveal" teaches you about an untrained section.</li>
          <li>Favorite food raises motivation. The same food too often makes it sulk.</li>
          <li><b>Special food</b> (each has a catch): Soda (lifts motivation, but training grows half as much), Rice porridge (when motivation is down), Celebration cake (after a win; lifts motivation and condition, but the duck runs heavy), Acorn (more grit, slower start), Honey drink (rain races only; better condition, runs heavy), Ice chips (sunny races only; calmer, condition drops a little), Berries (training grows 1.5x; no motivation boost). Personality changes the reaction.</li>
          <li>Motivation moves with more than wins: being fastest on a section, running in its favorite weather, or a moment that suits its personality (a sore loser's close 2nd, a show-off leading, a lonely duck in a big field, an attention-seeker in a big race) lifts it even after a loss. Serious ducks don't lose motivation after a big defeat.</li>
          <li><b>Pre-race looks</b>: faces and habits in the field (smiling, half-closed eyes, stamping, yawning) hint at today's condition, but they show only about half the time and personality throws them off (a show-off always smiles, a serious duck never shows anything).</li>
          <li><b>Six tactics</b> (Runaway, Leader, Front, Flexible, Closer, Late charge). Count the front-runners (Runaway, Leader, Front) in the field. <b>Many front-runners tire, so closers and late chargers get there</b>; with none, a leader holds on. A Front duck sitting just behind the leader can break out in the straight. Each duck suits some tactics better (strong-tempered ducks lead, calm ones charge late).</li>
          <li>"N starts, M wins" in the field is each duck's record. Better records make a duck more popular (no marks or odds in maiden races).</li>
          <li><b>Course condition</b>: if it rained the night before, the next day's course is Heavy or Soft (sometimes Soft after wind). The land gets muddy and slow, heavier ducks sink more, and the high water is faster. The same for everyone. Versus races use a groomed course (Good).</li>
          <li><b>Courses</b>: every course is straight. They differ only in the length and order of land, water and air (shown on the course bar).</li>
          <li><b>Positions (free lanes)</b>: after the start, lanes no longer matter. Front-runners move to the rail, closers sit wide, and the rest drift inside when there is room. If a duck is boxed in near the finish, it swings out wide.</li>
          <li>Commentary and training reveal its personality.</li>
        </ol>
        <h2>Versus (other players' ducks)</h2>
        <p>Race today's duck, or a retired duck from your stable (as it was when it retired), against other people. Versus races do not count for your records or ranking.</p>
        <p><b>Handicap</b>: stronger ducks start farther back, by the gap to the lowest-class duck in the race (Maiden 0m, L 14m, Graded 24m, G1 32m, G1 winner 36m). Strong ducks keep a small edge, and a maiden duck still beats a G1 winner about one time in three.</p>
        <ul class="guide"><li><b>Challenge</b>: see the course and weather, pick your plan, and send the link to friends. Each person races it one on one (up to 3 tries with a new plan if they lose; for 7 days).</li></ul>
        <h2>Predictions</h2>
        <p>Press "Pick" on the home screen and pick one duck per race (free pt; a miss costs nothing). Fewer winners means more pt.</p>
        <ul class="guide"><li><b>Hourly race</b>: starts on the hour. 10 ducks: other players' ducks from recent G1/G2 races and house ducks. Pick the next race until it starts. A hit pays 20pt × odds, and you can share a hit card ("only N of M got it").</li>
</ul>
        <p>After it closes, everyone watches the same race.</p>`;
    case 'terms':
      return `
        <p class="muted">This is an English summary. The Japanese terms prevail.</p>
        <h2>Points (pt)</h2>
        <p><b>pt are only a game record. They cannot be bought, and cannot be exchanged for money, goods, prizes or other points, or given to others.</b></p>
        <h2>Not allowed</h2>
        <ul class="guide"><li>Bots, tampering with traffic, exploiting bugs</li><li>Using many devices or connections to move rankings or bet counts</li><li>Offensive names, real people or companies, or ads as duck names</li><li>Disrupting the service or other players</li></ul>
        <h2>Other</h2>
        <p>Duck names, looks, records and ranks may be shown to others. The service may show ads, may change or stop without notice, and is provided as is.</p>
        <p class="muted">Operator: ${who} / Contact: ${ask}</p>`;
    case 'privacy':
      return `
        <p class="muted">This is an English summary. The Japanese policy prevails.</p>
        <p><b>We do not collect names, email addresses, phone numbers or other personal details.</b></p>
        <h2>What we handle</h2>
        <ul class="guide"><li>A random device ID (cookie)</li><li>A one-way code made from part of your IP address and browser, used only against abuse</li><li>Your game records (duck name, look, choices, results, ranks, bets)</li><li>If you came from a shared link: which link (retirement card or challenge) you came from. Used only to give the welcome pt to you and the person who shared, and to stop abuse</li><li>Daily counts of how far people play (fixed events such as hatching an egg, reaching race 2 or pressing share; only the number of people per day is kept, and the device ID used to count each person once is deleted after 3 days)</li><li>Settings kept only on your device (sound, a copy of your duck book)</li><li>If you turn on the nightly reminder (optional): the notification address your browser's company issues, and your display language. Used only to send the reminder around 20:20 JST, and deleted when you stop reminders or it stops working</li><li>If you link Google, LINE or X (optional): we keep only that account's ID number. We do not keep your name, email or photo (X returns your name and username together with the ID, but we do not keep them, and we never ask for permission to post). It is used only to load your records on other devices</li></ul>
        <h2>Use and sharing</h2>
        <p>To decide and save results, show ranks and bet counts, prevent abuse, and improve the service with anonymous totals. We do not share data except as required by law.</p>
        <h2>Ads</h2>
        <p>We may show ads from third-party vendors, including Google. These vendors use cookies to serve ads based on your prior visits to this site or other sites. Google's use of advertising cookies enables it and its partners to serve ads based on your visits to this site and/or other sites on the Internet.</p>
        <p>You can opt out of personalized advertising in <a href="https://adssettings.google.com/" target="_blank" rel="noopener">Google Ads Settings</a>, and out of other vendors' cookies at <a href="https://www.aboutads.info/" target="_blank" rel="noopener">www.aboutads.info</a>. See <a href="https://policies.google.com/technologies/ads" target="_blank" rel="noopener">how Google uses data from sites that use its services</a>.</p>
        <p>Ads have nothing to do with betting money. pt in this game are free; they cannot be bought, sold or cashed out.</p>
        <h2>Deletion</h2>
        <p>Clearing cookies unlinks this device from your records. To delete server records, contact us.</p>
        <p class="muted">Operator: ${who} / Contact: ${ask}</p>`;
  }
}
