# Karada Pose

ブラウザで3Dの人物にポーズを付け、絵、棒人間、ポーズのデータとして保存できます。
**商用を含めて自由に使えます。クレジットの表記はいりません。**（[English](README.md)）

**[ブラウザで試す](https://hanageruge.com/apps/karada-pose/)**　スマホでもPCでも、インストール不要です。 [GitHub Pages版](https://hanageruge.github.io/karada-pose/)

[使い方を試す](https://hanageruge.com/apps/karada-pose/?tutorial=1)か、画面上の「使い方」を押してください。「次へ」を押すたびに、操作する場所が光り、その横に説明が出ます。ポーズを選んで横から眺め、関節を動かし、手の形を変えたら、画像の保存とシェアまで試せます。途中で案内を閉じてもポーズはそのままです。

「保存」から「ポーズをシェア」を開くと、投稿文と `#KaradaPose` を編集できます。Xの投稿画面には文章が入るので、画像も載せる場合は先にPNGを保存して添付してください。

作った人：[@hanageruge](https://x.com/hanageruge)。ブラウザで学べる3D人体解剖「[JINTAI 3D](https://jintai3d.com/)」も作っています。

![ポーズの一覧と人物](docs/screen.png)

## モデルの切り替え

画面上部の「新」「旧」で、同じポーズを同じ角度から見比べられます。初回は「新」で開き、以降はブラウザに保存した選択を使います。ポーズのJSONや元に戻す操作には影響しません。

「新」では「調整」から呼吸や筋肉の表示を選べます。「操作点」を消すと輪郭が見やすくなります。画像は選んだモデルで保存されます。筋肉の形と動きは作画用の推定です。

## Karada Pose シリーズ

Karada Poseの人体ポーズエンジンから、生き物の体を組み替えるツールと、日本のしぐさを集めた3D図鑑が生まれました。たとえば、城下町を舞台にしたゲームを作るなら、こんなふうに使えます。

- [Karada Pose](https://hanageruge.com/works/karada-pose) で、橋を駆ける主人公の上体を前に傾け、地面を蹴った脚を後ろに伸ばす。
- [Chimera Pose](https://hanageruge.com/works/chimera-pose) で、トリケラトプスに魚の尾をつなぎ、お堀から現れる敵を作る。
- [Karada Pose JP](https://hanageruge.com/works/karada-pose-jp) で、侍が刀を抜く瞬間を観察。柄を引く右手と鞘を押さえる左手の動きから、和の雰囲気を描く。

自分のゲームやアプリに取り入れるなら、[人体を動かす仕組み](https://hanageruge.com/works/karada-pose#integrate)と[生き物の部位を組み替える仕組み](https://hanageruge.com/works/chimera-pose#parts)も参考にしてください。

## 自分のPCで動かす

[Node.js](https://nodejs.org) 22.15以上が必要です。ほかに入れるものはありません。

```
npm start
```

http://localhost:8080 を開きます。このフォルダを配信できる別のWebサーバーでも動きます。

## 入っているもの

- **ポーズ1,972個**（日本語と英語の名前つき）：日常の動作、スポーツ、ダンス、身ぶり、運動
- **男女の体**と、それぞれの骨格
- **動作モデル**：関節のふつうの範囲、一緒に動く肩甲骨と背骨、床から離れない足、骨や手足のめり込み防止
- **簡素な画面**：PCとスマホ、日本語と英語

どの順番で計算し、どこまでが測定値でどこからが推定かは、**[動きのしくみ](docs/how-it-works.ja.md)** で説明しています。

画面は自由に作り替えられます。動作モデルは、この画面がなくても使えます。使い方の例は[英語版](README.md#use-the-model-in-your-own-page)にあります。

## 知っておいてほしいこと

- 姿勢と形は、絵やデザインのための推定です。医療の測定値ではありません。
- ラケット、椅子、相手などは描かれません。必要なポーズには、一覧にそう書いてあります。
- 肩は改良の途中です。腕を上げきった時や胸の前へ深く引いた時に、皮膚にしわが出ることがあります。
- 両手で道具を握る形や、手を体に添える形では、指が少し重なることがあります。

## なぜ、無料なのか。

Karada Poseを作れたのは、3Dモデルを自由に使える形で公開してくれた人たちのおかげです。

その恩恵を、次の誰かへ。

手首を動かすとひじや肩が連動する仕組みも、ここで作ったポーズも、公開しています。

**自由に使って、自由に作る。**

## 使用条件

Karada Poseの骨格モデルは、Blender StudioのPaul Kotelevets氏が手がけた「Skeleton - Realistic」です。「[Human Base Meshes](https://www.blender.org/download/demo-files/)」に収録され、[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/deed.ja) で公開されています。

CC0は、権利者が法律で認められる限り著作権などを放棄するという宣言です。この骨格は自由に改変でき、商用にも使えます。クレジットの表記は不要です。

- この企画で作ったコードとポーズは [CC0 1.0](LICENSE) です。MakeHumanの人体モデルや外部のポーズ素材もCC0です。[素材と出典の一覧](data/sources.json)で確認できます。
- 同梱の [Three.js](https://threejs.org) とOrbitControlsはMITライセンスです。これらを再配布するときは [著作権表示と許諾文](vendor/three-LICENSE.txt) を残してください。作った画像への表示は不要です。
- [JINTAI 3D](https://jintai3d.com/) の骨格は別の素材です。そちらを利用する際はクレジット表記が必要です。

## 作った人

体の動きが目で見てわかる道具を作っています。

- **[JINTAI 3D](https://jintai3d.com/)**：筋肉をはがして、奥の骨や神経、動きのしくみまで見られる3D人体解剖です。ブラウザで、無料、登録なしで使えます。
- **作者のX**：[@hanageruge](https://x.com/hanageruge)（開発の話など）
- **JINTAI 3D**：[X](https://x.com/jintai3d) · [Instagram](https://www.instagram.com/jintai3d/) · [YouTube](https://www.youtube.com/@jintai3d) · [TikTok](https://www.tiktok.com/@jintai3d) · [Threads](https://www.threads.com/@jintai3d)

Karada Poseにクレジットの表記はいりません。何か作ったら **#KaradaPose** を付けて投稿してもらえると、見に行きます。気に入ったら、このリポジトリにスターをお願いします。
