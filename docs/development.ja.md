<!-- この development.ja.md が正本です。development.md はこれを英訳したものなので、直すときはこちらを先に直します。 -->

# 開発者向け

[English](development.md) · **日本語**

presentPdf のコードを直す人向けの説明です。使い方は [README](../README.ja.md) にあります。

MIT ライセンスなので、フォークして自由に直して使えます。このリポジトリへのプルリクエストは受け付けていません。不具合の報告や要望は Issue で歓迎します。

AI のコーディングエージェント（Codex、Claude Code など）で作業するときの約束は、[AGENTS.md](../AGENTS.md) にまとめています。CLAUDE.md は、Claude Code がこれを読み込むための1行だけのファイルです。

## ビルドして入れる

```bash
yarn install
yarn typecheck && yarn lint && yarn test && yarn build
npm pack                                                   # gui-chat-plugin-pdf-<version>.tgz
npx mulmoterminal@latest plugin add ./gui-chat-plugin-pdf-<version>.tgz --yes --cwd <workspace>
```

動いている MulmoTerminal は、入れ直したプラグインを読み直します。開いているカードが古いままなら、ページを再読み込みしてください。

## デモのページ

`yarn demo` は、ビルドしたカードで `demo/sample.pdf` を開き、カードが送るメッセージを横に並べたページを http://localhost:5199/ に出します。先に `yarn build` が必要です。README の先頭のアニメーション（`docs/demo.gif`）は、このページを `scripts/demo-video/present-pdf.mjs` で収録したものです。

## テスト

確かめ方は3つあります。上の2つは自動で、push とプルリクエストのたびに CI（`.github/workflows/ci.yml`）が走らせます。リリースのときも、同じ確認を通ってから .tgz が作られます。

**単体テスト**（`yarn test`、Vitest、`test/`）は、エージェントに届く文面の形と、パスの判定を確かめます。届く文面はこのプラグインの出力そのものなので、変えるときはテストも一緒に直します。

**ブラウザでの確認**（`yarn test:e2e`、Playwright、`e2e/`）は、デモのページのカードを実際のブラウザで操作します。確かめるのは次のことです。

- ページをただクリックしても、入力欄は開かない
- 文字を選ぶと入力欄が開き、送った文に選んだ文字が付く
- 四角を描くと、送った文に四角の位置と中の文字が付く
- 文字を打っている間や四角を描いている間に描き直されるのは、そのページだけ
- ブラウザに取り消された操作（pointercancel）で、四角が残らない
- 拡大した直後も、ページが白く抜けない
- カードの高さが、ホストの渡す Canvas の高さ（`--canvas-card-h`）に合う。渡されないときは、ページ部分がウィンドウの高さの 75%（最大 1000px）になる
- 幅に合わせたページが、周りに余白を残さず幅いっぱいに広がり、次のページとの間は 4px になる
- 回転したページ（`e2e/fixtures/rotated.pdf`）でも、文字の層がページに重なる

先に `yarn build` が必要です。初めて走らせるときは、`npx playwright install chromium` でブラウザを入れてください。手元で `yarn demo` が動いていればそれを使い、無ければ自分で立ち上げます。

**本物の MulmoTerminal での確認**は手で行います。CI では動かせないので、リリースの前に次を確かめます。

1. 「ビルドして入れる」のコマンドで、ワークスペースに入れる。
2. エージェントに、ワークスペースの外にある PDF を絶対パスで、2ページ目から開くよう頼む。カードが2ページ目で、Canvas の高さいっぱいに開くこと。
3. MulmoTerminal の表示言語を日本語と英語で切り替える。カードの文字も切り替わること。
4. 文字を選んで送る。届いた文に、PDF の絶対パス、ページ、選んだ文字が入っていること。
5. 表を四角で囲んで送る。届いた文に、四角の位置と中の文字が入っていること。
6. ブラウザの開発者ツールのコンソールに、プラグインの警告やエラーが出ていないこと。

MulmoClaude でも使うなら、`artifacts/` の下の PDF が開くことと、絶対パスでは開けない旨がカードに出ることも確かめます。

## 変更の流れ

1. ブランチを切って直す。
2. プルリクエストを作る。作れるのはこのリポジトリのコラボレーターだけです（設定で制限しています）。
3. CI と、レビューの bot（CodeRabbit）の指摘を確かめる。
4. マージする。

## セキュリティ

GitHub の公開リポジトリに無料で付くセキュリティ機能を使っています。

- **コードの検査（CodeQL）**: TypeScript と GitHub Actions のワークフローを、main への push と main に向けたプルリクエストのたびに検査し、週1回も定期で検査します。長く push もプルリクエストも無いと、定期の検査は止まります。GitHub の標準の設定（default setup）で動かしているので、リポジトリにそのためのワークフローのファイルはありません。
- **依存の脆弱性（Dependabot）**: 脆弱な依存を知らせ、直った版があれば更新のプルリクエストを作ります。
- **秘密の値の検出**: GitHub が見分けられる種類の API キーなどを含む push を止めます。すべての秘密の値を止められるわけではないので、秘密の値はコミットしないでください（`.env` は `.gitignore` で外しています）。
- **脆弱性の報告**: 脆弱性を見つけたら、Issue ではなく、リポジトリの Security タブの「Report a vulnerability」から非公開で知らせてください。詳しくは [SECURITY.ja.md](../SECURITY.ja.md) にあります。

## リリース

`package.json` の `version` と同じ名前のタグ（例: `v0.1.0`）を push すると、GitHub Actions（`.github/workflows/release.yml`）が型チェック・lint・単体テスト・ビルド・ブラウザでの確認を通したうえで、`npm pack` で作った .tgz を1つ、同じ名前のリリースに付けます。利用者はこのリリースから入れます（`github:michiof/gui-chat-plugin-pdf#v0.1.0`）。

## ファイル構成

```
src/
  definition.ts     ツールの定義。サーバとブラウザで共有する
  index.ts          サーバ側: パスを確かめ、artifacts/ の PDF をカードのために読む
  pdfPath.ts        パスの種類の判定（絶対パスか、artifacts/ の下か）
  types.ts          カードに渡すデータ
  vue.ts            ブラウザ側の入口: { toolDefinition, viewComponent }
  View.vue          カード: ツールバー、ページの一覧、スクロールと拡大、選択と入力欄
  PdfPage.vue       ページ1枚: ページの画像、文字の層、選んだ箇所の印、入力欄
  usePdfDocument.ts カードの PDF を読み、開き、閉じる
  loadBytes.ts      PDF を取ってくる（読み取りの許可か、サーバ経由）
  pdfjs.ts          PDF.js と worker を最初に使うときに読み込む。文字の層
  pageCanvases.ts   見えている所に近いページを描き、遠いページを解放する
  selection.ts      カードの shadow root の中の文字の選択を読む
  areaText.ts       描いた四角の中の文字
  comment.ts        選んだ箇所と、エージェントに届く文面
  lang/             英語と日本語の表示文字列
test/               単体テスト: 届く文面の形と、パスの判定（Vitest）
e2e/                ブラウザでの確認と、回転したページの見本（Playwright）
demo/               カードだけのページと、見本の PDF
docs/               README のアニメーションと、この文書
scripts/            README のアニメーションの台本
.github/workflows/  CI（ci.yml）とリリース（release.yml）
SECURITY.md         脆弱性の報告の仕方と対象
AGENTS.md           AI のコーディングエージェント向けの約束
CLAUDE.md           AGENTS.md を Claude Code に読み込ませる1行
```

## 文書の言語

README、SECURITY、この文書は、日本語版（`*.ja.md`）が正本で、英語版はその英訳です。直すときは日本語版を先に直し、英語版を合わせます。
