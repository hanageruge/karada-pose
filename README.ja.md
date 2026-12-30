# Karada Pose

ブラウザで3Dの人物にポーズを付け、絵、棒人間、ポーズのデータとして保存できます。
**商用を含めて自由に使えます。クレジットの表記はいりません。**（[English](README.md)）

作った人：[@hanageruge](https://x.com/hanageruge)。ブラウザで学べる3D人体解剖「[JINTAI 3D](https://jintai3d.com/)」も作っています。

![ポーズの一覧と人物](docs/screen.png)

## 動かし方

[Node.js](https://nodejs.org) 22.15以上が必要です。ほかに入れるものはありません。

```
npm start
```

http://localhost:8080 を開きます。このフォルダを表示できるWebサーバーなら、GitHub Pagesなど何でも使えます。

## 入っているもの

- **ポーズ1,824個**（日本語と英語の名前つき）：日常の動作、スポーツ、ダンス、身ぶり、運動
- **男女の体**と、それぞれの骨格
- **動作モデル**：関節のふつうの範囲、一緒に動く肩甲骨と背骨、床から離れない足、骨や手足のめり込み防止
- **簡素な画面**：PCとスマホ、日本語と英語

どの順番で計算し、どこまでが測定値でどこからが推定かは、**[動きのしくみ](docs/how-it-works.ja.md)** で説明しています。

画面は自由に作り替えられます。動作モデルは、この画面がなくても使えます。使い方の例は[英語版](README.md#use-the-model-in-your-own-page)にあります。

## 知っておいてほしいこと

- 姿勢と形は、絵やデザインのための推定です。医療の測定値ではありません。
- ラケット、椅子、相手などは描かれません。必要なポーズには、一覧にそう書いてあります。
- 肩は改良の途中です。腕を上げきった時や胸の前へ深く引いた時に、皮膚にしわが出ることがあります。
- 握りこぶしの親指が、少し外へ立ちます。

## 使用条件

この企画で作ったものは、すべて [CC0 1.0](LICENSE) です。体はMakeHuman、骨格はBlender Studio、一部のポーズは公開の素材集から使っていて、どれもCC0です。一覧は `data/sources.json` にあります。
例外は `vendor/` の [three.js](https://threejs.org)（MITライセンス）だけです。コードを配る時は `vendor/three-LICENSE.txt` を残してください。作った絵には関係しません。

## 作った人

体の動きが目で見てわかる道具を作っています。

- **[JINTAI 3D](https://jintai3d.com/)**：筋肉をはがして、奥の骨や神経、動きのしくみまで見られる3D人体解剖です。ブラウザで、無料、登録なしで使えます。
- **作者のX**：[@hanageruge](https://x.com/hanageruge)（開発の話など）
- **JINTAI 3D**：[X](https://x.com/jintai3d) · [Instagram](https://www.instagram.com/jintai3d/) · [YouTube](https://www.youtube.com/@jintai3d) · [TikTok](https://www.tiktok.com/@jintai3d) · [Threads](https://www.threads.com/@jintai3d)

Karada Poseにクレジットの表記はいりません。何か作ったら **#KaradaPose** を付けて投稿してもらえると、見に行きます。気に入ったら、このリポジトリにスターをお願いします。
