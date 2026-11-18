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
          <li>カモの名前やリーグの呼び名で、人を傷つけること</li>
          <li>公式やほかの人になりすますこと</li>
          <li>ゲームの絵や音を使ったグッズなどを売ること</li>
        </ul>
        <h2>リスナーと遊ぶ</h2>
        <ol class="guide">
          <li>卵の画面の「仲間」から、リーグを作る（200人まで入れます）</li>
          <li>「仲間を招待」のリンクを、配信のコメント欄や概要欄に貼る</li>
          <li>リスナーは、リーグの中だけの呼び名を付けられます（英字・数字も使えます）</li>
          <li>今日の卵は一羽ずつちがいます（能力の合計は全員おなじ）。自分のカモの得意は、自分で読みます。レース表（コース・天気・レース名）は全員おなじなので、「今日の G2」の話ができます。仲間の画面に、今日のクラスと戦数が出ます。21時の「今夜の予想レース」も、みんなで</li>
        </ol>
        <p>広告は、「おかわり」を押したときだけ出ます。配信中に広告を出したくないときは、今日の卵だけで遊んでください。</p>
        <h2>音楽・効果音</h2>
        <p>音楽：魔王魂（https://maou.audio/）。効果音：効果音ラボ（https://soundeffect-lab.info/）。配信や動画で流してかまいません（音の素材だけを取り出して配ることはできません）。</p>
        <h2>配信モード</h2>
        <p>画面を広く、字とレースの絵を大きくします（パソコンの配信向け）。この端末で覚えます。</p>
        <div class="btns"><button class="btn dot" data-stream-toggle>配信モードを切りかえる</button></div>`;
    case 'how':
      return `
        <h2>1日の流れ</h2>
        <ol class="guide">
          <li><b>毎日0時に、新しい今日の卵。</b>タップして割る。<b>卵は一羽ずつちがいます</b>（能力の合計は全員おなじ）。得意な区間・天気・好物・性格・くせは隠れています。オスとメスがいて、オスはしっぽの上に巻き毛があります（強さとは関係なし）。</li>
          <li><b>血統</b>: 卵を割る前に、自分が育てたカモを親に選べます（父はオス・母はメス。父には種カモも）。親の得意な区間と天気を受け継ぎやすくなり、何代目かが引退カードに載ります。強さの合計は全員おなじなので、親の得意を知っているほど読みやすい、という差だけです。毎日、昨日のカモの子が生まれていきます。</li>
          <li><b>その日のうちに、続けて走ります</b>（1戦1分ほど。最大10戦）。</li>
          <li>未勝利戦と L は、1着で上のクラスへ。<b>未勝利のまま7戦</b>で引退です。</li>
          <li>L を勝つと重賞。G3 と G2 のレースから選びます。G3 1着で賞金2・G2 1着で3・2着で1がたまり、3たまると G1 へ（G2 を勝てばすぐ）。</li>
          <li><b>L では4着以下が3回続くと、重賞では2回続くと引退</b>です（上のクラスに上がったら数え直し）。崩れなければ、10戦まで走れます。</li>
          <li><b>G1 は毎晩21時の KAMO CUP。</b>人のカモだけで走ります。G1 に上がったら、その夜の KAMO CUP が最後の1戦（1着なら優勝）。調教・エサ・作戦は20時30分までに決め、決めなければおまかせで出走します（来られない夜も出ます）。結果は21時を過ぎて開くと見られます。</li>
          <li>今夜の出走表は20時30分に決まります。G1 に上がった人のカモが5羽以上の夜は KAMO CUP。腕前の近い人どうしの組に分かれ、どの組も10羽立て（人のカモが足りない枠は、前の夜の G1 のカモや名物のカモ）。いちばん上の組が本戦（本戦の1着だけが「KAMO CUP 優勝」）。4羽までの夜は、前の夜の G1 のカモや名物のカモも走る8羽立ての G1（メインレース）です。重賞（G3・G2）と、ほかの G1 も8羽立てです。20時30分のあとに G1 に上がったカモは、その場で CPU の G1 を走ります。</li>
          <li><b>未勝利のカモには、毎晩21時15分のファイナルレース。</b>未勝利のカモだけが出る、人どうしの夜のしめのレースです。申し込むと（20時30分まで。やめられます）、結果が出るまで次の1戦は走れません。<b>1着なら L をとばして重賞へ</b>。勝ちにくいかわりに、上がり幅が大きい一発勝負です。</li>
          <li>出走前に、レースを選び、調教し、エサをあげる。L からは作戦も選ぶ。迷ったら「おすすめで決める」。</li>
          <li>カモによっては、生まれつきの「くせ」（赤）があります（出遅れぐせ・雨ぎらいなど）。くせがあるぶん、得意な区間が速くなっています。くせが出る場面（雨ぎらいなら雨のレース）を避けるのがコツ。わざ（青）はレースと調教で覚えます。</li>
          <li>引退したら「読み当て」。得意な区間・天気・性格を当てる。引退カードには、その日の走りから「ひとこと」が付き、今日の卵を育てた全員の中の順位が出ます。答えは載らないので、そのままシェアできます。</li>
          <li>その日のうちに引退しなかったカモは、次の日に、走った分で引退します。引退したカモは、ゴーストとしてほかの人のレースを走り続け、その結果が届きます。</li>
        </ol>
        <h2>うまくなるコツ</h2>
        <ol class="guide">
          <li>区間の順位と調教の手ごたえから、得意な区間を読む。<b>得意な区間が長いコース</b>を選ぶ。</li>
          <li>調教は「効く（今日のレースに効く）」か「読める（まだ分からない区間を知る）」かを選ぶ。</li>
          <li>好物でやる気が上がる。同じエサが続くとすねる。</li>
          <li><b>とくべつなエサ</b>（どれも一長一短）: サイダー（やる気が上がるが、調教の伸びは半分）・おかゆ（やる気が下がっているとき）・お祝いケーキ（勝ったあと。やる気と調子が上がるが体が重い）。pt で買える特上ごちそう（調子がとても上がるが入れ込みやすい）・プロテイン（調教の伸びが3倍だが、その日は調子が下がる）は、今日の卵で1日1つ。性格で反応が変わる。</li>
          <li>やる気は勝ち負けのほかにも動く。区間で一番速かった・好きな天気で走れた・性格に合った出来事（負けず嫌いの惜しい2着、お調子者が先頭を走った、さびしがりが大勢と、目立ちたがりが大きなレースで）なら、負けても上がる。まじめなカモは大負けしても下がらない。</li>
          <li><b>パドック</b>: 出走表の札（好気配・入れ込み・気配いまひとつ）と、「パドック」の欄の毛づや・足取りが、今日の調子の手がかり。当たらないこともあり、本命でも気配が悪ければ負けやすい。カモの表情や仕草（にっこり・半目・足ぶみ・あくび）も手がかりだが、半分しか顔に出ず、性格でずれる（お調子者はいつもにこにこ、まじめは顔に出ない、など）。</li>
          <li>L からは出走表の作戦を見る。<b>先行が多いと前がばてて「差し」が届く</b>。</li>
          <li><b>コースの状態</b>: 前の晩の KAMO CUP が雨だと、次の日の昼のコースは「重」か「やや重」（風のあとは、ときどき「やや重」）。陸がぬかるんで遅く、重いカモほど沈み、水は増水して速い。全員おなじ。夜のレースと対戦は整えたコース（良）。</li>
          <li><b>カーブ</b>: コースの帯の黄色い破線と、コース図の曲がり角がカーブ。軽いカモは小回りで速く、重いカモは外にふくらむ。</li>
          <li><b>位置取り（フリーレーン）</b>: スタートしたら枠は関係なし。先行はラチ沿いの内へ寄り、差しは外めにかまえ、ほかは空いていれば少しずつ内へ。カーブでは、そのとき内を回るカモが得をし、外を回るカモは遅れる（左に曲がるカーブはラチ沿いが内、右に曲がるカーブは外がわが内）。最後の直線で前がふさがると、外へ持ち出す。</li>
          <li>実況と調教のようすに、性格が出る。</li>
        </ol>
        <h2>対戦（人のカモと）</h2>
        <p>今日のカモか、厩舎の引退したカモ（引退したときのまま）で、人と勝負できます。戦績と順位には入りません。</p>
        <p><b>ハンデ戦</b>: 強いカモほど後ろからスタートします。出走するカモのうち、いちばん下の段のカモとの差だけ下がります（未勝利 0m・L 14m・重賞 24m・G1 32m・G1 優勝 36m）。強いカモが少し有利なくらいにしてあり、未勝利のカモでも G1 優勝のカモに3回に1回ほど勝てます。</p>
        <ul class="guide"><li><b>いっせいレース</b>: そのとき開いている人どうしで、同じ時間に手順を選んで、いっせいに走ります（人のカモだけ。2〜6羽）。</li>
          <li><b>挑戦状</b>: コースと天気を見て手順を決め、リンクを友だちに送ります。受けた人は1対1で挑めます（負けたら手順を変えて3回まで・7日まで）。</li>
          <li><b>招待レース</b>: 部屋を作って招待リンクを送ると、仲間だけで、いっせいに走れます（30人まで。6羽をこえたら組に分けて、同じコースのタイムで全体の順位）。主がスタートし、手順を選ぶ時間（40〜120秒）も決められます。配信のリスナーとも。</li></ul>
        <h2>今夜の予想レース</h2>
        <p>毎晩2つのレースに、1つずつ予想できます（無料の pt。外れても減りません）。当てた人が少ないほど高配当です。</p>
        <ul class="guide"><li><b>21時のメインレース</b>: KAMO CUP の本戦（G1 のカモが少ない夜は G1 のメインレース、いない夜はみんなのカモのレース）。締切は21時。</li>
          <li><b>21時15分のファイナルレース</b>: 未勝利のカモたちの夜のしめのレース。出走表が決まる20時30分から、締切の21時15分まで予想できます。</li>
          <li><b>pt で買う予想</b>: 2連単（1着と2着を順番どおり）とワイド（選んだ2羽がどちらも3着以内）。1枚100pt、レースごとに種類ごと1枚。当てた人が少ないほど高配当（払い戻しは集まった pt の8割）。</li></ul>
        <p>どちらも、締切のあと全員で同じレースを見ます。「今夜の予想レース」の上の切りかえで選びます。</p>
        <h2>おかわりの卵</h2>
        <p>練習の卵です。1日1個、あなただけの卵で、7戦を続けて走れます。広告を見て遊べ、順位と pt には入りません。お店の道具は、おかわりの卵だけに使えます。G1 に上がったら、その場で CPU の G1 を走るか、20時30分までに申し込んで今夜21時の G1（おかわりの組。人のカモと走る）に出るかを選べます。</p>`;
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
          <li>毎晩の通知を受け取ると決めたとき（任意）: ブラウザの会社が発行する通知の送り先（URL）と、表示の言葉。毎晩20時20分ごろの通知を送るためだけに使い、「通知をやめる」で消します。届かなくなった送り先も消します</li>
          <li>Google・LINE とつないだとき（任意）: そのアカウントの番号（提供元が決めた、あなたを見分ける番号）だけ。名前・メールアドレス・写真は受け取りません。ほかの端末で同じ記録をよびだすためだけに使います</li>
        </ul>
        <h2>2. 使う目的</h2>
        <p>ゲームの結果を決めて保存するため、順位や「当てたのは〇人」を出すため、不正や荒らしを防ぐため、サービスを良くするための集計（個人を特定しない形）のため。</p>
        <h2>3. ほかの人に渡すこと</h2>
        <p>法律にもとづく場合を除き、ほかの人や会社に渡しません。広告を表示する場合、広告の会社が独自にクッキーなどを使うことがあります。その扱いは、広告の会社の方針に従います。</p>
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
        <ul class="guide"><li>Hurt people with duck names or league nicknames</li><li>Pretend to be the official account or someone else</li><li>Sell goods using the game's art or sounds</li></ul>
        <h2>Play with your viewers</h2>
        <ol class="guide">
          <li>Make a league from "Friends" on the egg screen (up to 200 people)</li>
          <li>Paste the invite link in your chat or description</li>
          <li>Viewers can set a nickname just for the league (letters and numbers OK)</li>
          <li>Every duck is different today (everyone has the same total ability). Read your own duck's strengths. The race card (course, weather, race names) is the same for everyone, so you can talk about today's G2. The friends screen shows each duck's class and races today</li>
        </ol>
        <p>Ads only show when you press "Extra". If you don't want ads on stream, just play today's egg.</p>
        <h2>Music and sound effects</h2>
        <p>Music: MaouDamashii (https://maou.audio/). Sound effects: Soundeffect-lab (https://soundeffect-lab.info/). You can play them on streams and in videos (but you may not extract and share the sound files themselves).</p>
        <h2>Stream mode</h2>
        <p>A wider screen with bigger text and race view (for PC streaming). Saved on this device.</p>
        <div class="btns"><button class="btn dot" data-stream-toggle>Toggle stream mode</button></div>`;
    case 'how':
      return `
        <h2>A day of KAMO CUP</h2>
        <ol class="guide">
          <li><b>A new egg every day at midnight (JST).</b> Tap to crack it. <b>Every egg is different</b> (everyone has the same total ability). Best section, weather, favorite food, personality and quirks are hidden. Ducks are male or female; males have a curled tail feather (no effect on strength).</li>
          <li><b>Bloodline</b>: before cracking the egg, you can choose ducks you raised as parents (sire: male, dam: female; champion sires can be sires too). The egg tends to inherit their best section and weather, and the generation appears on the retirement card. Total ability stays the same for everyone, so knowing the parents only helps you read. Each day, yesterday's duck can have a chick.</li>
          <li><b>Run its races in a row the same day</b> (about a minute each, up to 10).</li>
          <li>Rookie races and L: only a win moves you up. <b>No win in 7 rookie races</b> means retirement.</li>
          <li>Win the L and you reach graded races: pick a G3 or G2. Earnings: G3 win 2, G2 win 3, 2nd place 1. At 3 you enter the G1 (a G2 win gets you there at once).</li>
          <li><b>In L, 3 finishes of 4th or worse in a row means retirement; in graded races, 2 in a row</b> (the count resets when you move up). Hold on and you can run up to 10 races.</li>
          <li><b>The G1 is the KAMO CUP, every night at 21:00 JST</b>, with players' ducks only. Once your duck reaches the G1, that night's KAMO CUP is its last race (win to be champion). Set training, food and tactic by 20:30, or it enters on auto (it races even if you can't come). See the result after 21:00.</li>
          <li>Tonight's field is set at 20:30. With 5 or more players' G1 ducks it is the KAMO CUP: ducks are grouped by skill, and every group runs 10 ducks (empty seats go to G1 ducks from earlier nights and house ducks). The top group is the Main, and only its winner is the "KAMO CUP champion". With 4 or fewer, it is an 8-duck G1 Main Race with ducks from earlier nights and house ducks. Graded races (G3, G2) and other G1s also run 8 ducks. Ducks that reach the G1 after 20:30 run a CPU G1 right away.</li>
          <li><b>Winless ducks get the nightly 21:15 Final Race</b>, for winless ducks only, against other players. Enter by 20:30 (you can withdraw); until the result, your duck can't run other races. <b>Win it to skip L and go straight to graded races</b>: harder to win, but a big jump.</li>
          <li><b>pt bets</b>: Exacta (1st and 2nd in order) and Wide (both ducks in the top 3). 100pt per ticket, one of each kind per race. Fewer winners, bigger payout (80% of the pt collected is paid back).</li>
          <li>Before each race, choose the race, training and food. From L on, also choose a tactic. Not sure? Press "Use suggestions".</li>
          <li>Some ducks are born with habits (red), like Slow starter or Hates rain. In exchange, their best section is faster. Avoid the moments a habit shows (rain races for Hates rain). Skills (blue) are learned through races and training.</li>
          <li>When it retires, guess its best section, favorite weather and personality. The retirement card gets a short tag from its day and shows your rank among everyone who raised today's egg. No answers are shown, so share it freely.</li>
          <li>A duck that doesn't retire by the end of the day retires the next day with the races it ran. Retired ducks keep racing as ghosts in other players' races, and you hear how they did.</li>
        </ol>
        <h2>Tips</h2>
        <ol class="guide">
          <li>Read section ranks and training feel. <b>Pick courses whose longest section suits your duck.</b></li>
          <li>Training: "Boost" helps today's race, "Reveal" teaches you about an untrained section.</li>
          <li>Favorite food raises motivation. The same food too often makes it sulk.</li>
          <li><b>Special food</b> (each has a catch): Soda (lifts motivation, but training grows half as much), Rice porridge (when motivation is down), Celebration cake (after a win; lifts motivation and condition, but the duck runs heavy). With pt you can buy a Deluxe feast (big condition boost, but easily worked up) or a Protein shake (triple training growth, but a weaker race that day), one per day for today's egg. Personality changes the reaction.</li>
          <li>Motivation moves with more than wins: being fastest on a section, running in its favorite weather, or a moment that suits its personality (a sore loser's close 2nd, a show-off leading, a lonely duck in a big field, an attention-seeker in a big race) lifts it even after a loss. Serious ducks don't lose motivation after a big defeat.</li>
          <li><b>Paddock</b>: the tags on the race card (Looks sharp, Worked up, Looks flat) and the feathers and steps in the Paddock list hint at today's condition. They aren't always right, and even a favorite that looks flat loses more often. Faces and habits (smiling, half-closed eyes, stamping, yawning) are clues too, but they show only about half the time and personality throws them off (a show-off always smiles, a serious duck never shows anything).</li>
          <li>From L on, check the tactics in the field. <b>Many front-runners means a closer can win.</b></li>
          <li><b>Course condition</b>: if it rained during the previous night's KAMO CUP, the next day's daytime course is Heavy or Soft (sometimes Soft after wind). The land gets muddy and slow, heavier ducks sink more, and the high water is faster. The same for everyone. Night races and versus races use a groomed course (Good).</li>
          <li><b>Curves</b>: the yellow dashes on the course bar and the bends on the course map are curves. Light ducks cut them tight; heavy ducks swing wide.</li>
          <li><b>Positions (free lanes)</b>: after the start, lanes no longer matter. Front-runners move to the rail, closers sit wide, and the rest drift inside when there is room. In a curve, ducks on the inside gain and ducks on the outside lose ground (the rail is the inside on left-hand curves, the outside on right-hand ones). If a duck is boxed in on the home straight, it swings out wide.</li>
          <li>Commentary and training reveal its personality.</li>
        </ol>
        <h2>Versus (other players' ducks)</h2>
        <p>Race today's duck, or a retired duck from your stable (as it was when it retired), against other people. Versus races do not count for your records or ranking.</p>
        <p><b>Handicap</b>: stronger ducks start farther back, by the gap to the lowest-class duck in the race (Maiden 0m, L 14m, Graded 24m, G1 32m, G1 winner 36m). Strong ducks keep a small edge, and a maiden duck still beats a G1 winner about one time in three.</p>
        <ul class="guide"><li><b>Live race</b>: with whoever is online, everyone chooses at the same time and races together (players only, 2 to 6 ducks).</li>
          <li><b>Challenge</b>: see the course and weather, pick your plan, and send the link to friends. Each person races it one on one (up to 3 tries with a new plan if they lose; for 7 days).</li>
          <li><b>Invite race</b>: make a room and send the invite link to race together with friends only (up to 30; over 6, ducks race in heats and are ranked overall by time on the same course). The host starts the race and sets the time to choose (40 to 120 seconds). Great with stream viewers.</li></ul>
        <h2>Tonight's prediction race</h2>
        <p>Two races a night, one pick each (free pt; a miss costs nothing). Fewer winners pay more.</p>
        <ul class="guide"><li><b>21:00 Main Race</b>: the KAMO CUP Main (a G1 Main Race on nights with few G1 ducks, or a race of everyone's ducks on nights with none). Picks close at 21:00 (Japan time).</li>
          <li><b>21:15 Final Race</b>: the closing race of the night for winless ducks. Picks open at 20:30 when the field is set, and close at 21:15.</li></ul>
        <p>After each closes, everyone watches the same race. Switch between them at the top of Tonight's prediction race.</p>
        <h2>Extra eggs</h2>
        <p>Practice eggs: one a day, unique to you, and you can run all 7 races in a row. They are played after an ad and do not count for ranking or pt. Shop items work on extra eggs only. When one reaches G1, run the CPU G1 right away, or enter by 20:30 JST to run in tonight's 21:00 G1 (extra-egg group, against other players' ducks).</p>`;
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
        <ul class="guide"><li>A random device ID (cookie)</li><li>A one-way code made from part of your IP address and browser, used only against abuse</li><li>Your game records (duck name, look, choices, results, ranks, bets)</li><li>If you came from a shared link: which link (retirement card or challenge) you came from. Used only to give the welcome pt to you and the person who shared, and to stop abuse</li><li>Daily counts of how far people play (fixed events such as hatching an egg, reaching race 2 or pressing share; only the number of people per day is kept, and the device ID used to count each person once is deleted after 3 days)</li><li>Settings kept only on your device (sound, a copy of your duck book)</li><li>If you turn on the nightly reminder (optional): the notification address your browser's company issues, and your display language. Used only to send the reminder around 20:20 JST, and deleted when you stop reminders or it stops working</li><li>If you link Google or LINE (optional): only that account's ID number. We do not receive your name, email or photo. It is used only to load your records on other devices</li></ul>
        <h2>Use and sharing</h2>
        <p>To decide and save results, show ranks and bet counts, prevent abuse, and improve the service with anonymous totals. We do not share data except as required by law. Ad partners may use their own cookies.</p>
        <h2>Deletion</h2>
        <p>Clearing cookies unlinks this device from your records. To delete server records, contact us.</p>
        <p class="muted">Operator: ${who} / Contact: ${ask}</p>`;
  }
}
