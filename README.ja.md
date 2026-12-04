<!-- この README.ja.md が正本です。README.md はこれを英訳したものなので、直すときはこちらを先に直します。 -->

# presentPdf (gui-chat-plugin-pdf)

[English](README.md) · **日本語**

[MulmoTerminal](https://www.mulmoterminal.com) と [MulmoClaude](https://github.com/receptron/mulmoclaude) で、PDF を Canvas のカードとして開くプラグインです。ページを見ながら文字を選んだり、図や表を四角で囲んだりして、その箇所についてエージェントに指示や質問を送れます。

![ページの一覧を閉じ、選んだ文字について指示を送り、表を四角で囲んで指示を送る](docs/demo.gif)

## PDF を開く

プラグインを入れると、エージェントが `presentPdf` ツールを使えるようになります。エージェントが作った PDF も、あなたが見たいと頼んだ PDF も開けます。

| 引数 | 内容 |
| --- | --- |
| `path` | PDF の絶対パス（`~/…` も可）、またはワークスペースの `artifacts/` フォルダからの相対パス |
| `page` | 最初に開くページ（既定は 1） |
| `title` | カードの見出し（既定はファイル名） |

カードにはページの一覧（サムネイル）、ページ番号の欄、拡大・縮小と幅に合わせるボタンがあります。色は MulmoTerminal のテーマに従い、テーマの無いホストでは明るい配色になります。

## 選んだ箇所について、エージェントに指示や質問を送る

文字の上をドラッグするか、単語をダブルクリックして選ぶと、選んだ部分について指示や質問を書けます。文字の無い所からドラッグすると四角を描けます。図や表、スキャンしたページの一部を指したいときに使ってください。

選んだ箇所の近くに入力欄が開きます。書いて Enter を押すと送信します。Shift+Enter で改行、Esc で入力欄を閉じます。送った文は、ページのどこについての文かという情報と一緒に、あなたの次のメッセージとしてエージェントに届きます。

```
単位の列を足して。

(Comment on /path/to/report.pdf, page 1 of 5, on the box drawn from about 8% to 93% from the left
and 20% to 29% from the top, around the text "Item Value Note A 10 — B 20 —".)
```

括弧内の添え書きは、カードの表示言語に関わらず英語です。文字を選んだときは、選んだ文字そのものが付きます。四角を描いたときは、四角の位置と、その中に文字があればその文字が付きます。入力欄の中で何も選んでいないときに ⌘C / Ctrl+C を押すと、ページで選んだ文字をコピーできます。

## プラグインが開ける PDF の場所

PDF のパスには、次の2種類を使えます。

- **絶対パス**（`~/…` も可）: MulmoTerminal だけで使えます。カードはそのファイル1つについて MulmoTerminal に読み取りの許可を求め（`POST /api/files/grant`）、元の場所から読みます。コピーはしません。この口は gui-chat-protocol の外にある MulmoTerminal 独自のものです。MulmoClaude では使えず、その旨がカードに表示されます。
- **ワークスペースの `artifacts/` フォルダからの相対パス**（例: `pdf/report.pdf`）: どのホストでも使えます。プラグインはランタイムの `files.artifacts` を通して読み、フォルダの外には出ません。

絶対パスの PDF を開けない場合、エージェントは `artifacts/pdf/` にコピーしてよいかを先にあなたに確かめます（ツールの説明にそう書いてあります）。

### ワークスペースを git で管理しているとき

MulmoTerminal や MulmoClaude のワークスペースを丸ごと git で管理していたり、ほかの場所と同期していたりすると、エージェントが `artifacts/pdf/` にコピーした PDF も一緒にコミット・同期されます。PDF を git や同期先に載せたくないときは、このフォルダを除外してください。

```gitignore
# ワークスペースの .gitignore
/artifacts/pdf/
```

## プラグインの読み取り内容と通信

プラグインが読むのは、ツールの呼び出しで指定された PDF 1つだけです。読み取りの許可か `files.artifacts` を通して読み、ファイルには書き込みません。

ホストの外には通信しません。PDF.js はプラグイン自身のファイルから動き、フォントや文字の対応表を Web から読み込みません。指示や質問がエージェントに届くのは、あなたが送信したときだけです。

## 導入方法

MulmoTerminal では、設定 → モデルとサーバ → 入れたプラグイン を開き、「プラグインを足す」に `github:michiof/gui-chat-plugin-pdf` と入れます。「確かめる」を押してから「入れる」を押してください。ターミナルから入れる場合は、次のコマンドを使います。

```bash
npx mulmoterminal@latest plugin add github:michiof/gui-chat-plugin-pdf
```

MulmoClaude では `npx mulmoclaude@latest plugin add github:michiof/gui-chat-plugin-pdf` を実行するか、設定 → インストール済みプラグイン から入れます。

どれも最新のリリースが入ります。版を指定したいときは、`github:michiof/gui-chat-plugin-pdf#v0.1.0` のようにタグを付けます。

## 既知の制限

- 開ける PDF は 64 MB までです。
- 文字を選べるのは、PDF に文字の情報がある所だけです。スキャンしたページでは四角で囲んでください。
- 小さく、オフラインで動くように、PDF.js の文字の対応表（character maps）・標準フォント・WebAssembly のデコーダは同梱していません。フォントを埋め込んでいない PDF（日本語などの文書でよくあります）は、代わりのフォントで描かれたり、一部の文字が欠けたりすることがあります。JPEG 2000 の画像（一部のスキャンにあります）も描けないことがあります。
- 検索と印刷はできません。送った指示や質問は PDF には書き込まれません。
- Chrome で確かめています。Safari での文字の選択はまだ確かめていません。

## 開発者向け

フォークして自由に直して使えます（このリポジトリへのプルリクエストは受け付けていません）。不具合の報告や要望は Issue で歓迎します。脆弱性は Issue ではなく、Security タブの「Report a vulnerability」から非公開で知らせてください（[セキュリティポリシー](SECURITY.ja.md)）。手順とファイル構成は、[docs/development.ja.md](docs/development.ja.md) にまとめています。

## ライセンス

MIT です。ビルドしたファイルには PDF.js（Apache License 2.0）、zod と gui-chat-protocol（MIT）が含まれます。詳しくは [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) を見てください。