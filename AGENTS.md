# AGENTS.md — gui-chat-plugin-pdf

Working notes for AI coding agents in this repository (Codex, Claude Code and others; Claude Code
reads this through the `@AGENTS.md` import in CLAUDE.md). What the plugin does is in
**README.ja.md** (README.md is its English translation); how to build, test, review and release
is in **docs/development.ja.md** (docs/development.md). Read those for anything not covered here.

## What this is

presentPdf, a gui-chat-protocol plugin for MulmoTerminal and MulmoClaude: the agent calls the
tool, the PDF opens as a card on the Canvas, and the user selects text or draws a box on a page
and sends the agent an instruction or a question about it. Vue 3 + PDF.js, built with Vite.

## Run after a change

- `yarn typecheck && yarn lint && yarn test && yarn build && yarn test:e2e`
- `yarn test` is Vitest (`test/`): the message the agent gets, and the path check.
- `yarn test:e2e` is Playwright (`e2e/`) on the built card on the demo page: run `yarn build`
  first. It reuses a running `yarn demo` (port 5199) or starts one.
- Package manager: yarn with yarn.lock. Add packages with `yarn add`; don't hand-edit versions.

## Rules

- **Documents are written in Japanese first.** README.ja.md, SECURITY.ja.md and docs/development.ja.md
  are the source; README.md, SECURITY.md and docs/development.md are their translations. Change the Japanese one, then
  translate. In Japanese paragraphs, no line breaks inside a paragraph (GitHub turns them into
  spaces between Japanese characters).
- **Words.** In Japanese, "エージェント" (not "AI"), and "指示や質問" for what the user sends (not
  "コメント"); in English, "the agent" and "instructions or questions". The code says comment and
  note internally; leave those names alone.
- **Labels come in pairs.** Every key in `src/lang/en.ts` has one in `src/lang/ja.ts`.
- **The message is the plugin's output.** `src/comment.ts` builds what the agent reads. Change it
  only on purpose, together with `test/comment.test.ts`; the e2e checks pin it too.
- **Offline, one file, read only.** No requests outside the host: PDF.js runs from the plugin's
  own files, with no character maps, standard fonts or decoders from the web. The plugin reads
  only the one PDF a tool call names, and writes no files. Paths are checked in `src/pdfPath.ts`.
- **Typing and drawing redraw one page.** Each page is its own component (`src/PdfPage.vue`) so
  typing in the box, or drawing a box, redraws that page and not the card. The e2e checks count
  renders; keep them passing.
- **Before a release, try it in a real MulmoTerminal**: the checklist is in
  docs/development.ja.md.
- **This repository is public.** No names of customers, people or ships in commits, issues or
  pull requests. Example paths in tests are made up (`/home/me/…`), never a real home folder.

## How a change lands

Work on a branch, open a pull request, let CI (`.github/workflows/ci.yml`) and the review bot
run, then merge. A release is a tag `v<version>` matching `package.json`; `release.yml` runs the
same checks and attaches the one .tgz a host installs. Only collaborators can open pull requests.
