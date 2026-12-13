<!-- Translated from development.ja.md, which is the source: change that first, then this. -->

# For developers

**English** · [日本語](development.ja.md)

For people changing presentPdf's code. How to use it is in the [README](../README.md).

It is MIT licensed, so you are free to fork it, change it and use it. This repository does not take pull requests. Bug reports and requests are welcome as issues.

The rules for AI coding agents (Codex, Claude Code and others) working here are in [AGENTS.md](../AGENTS.md). CLAUDE.md is a one-line file that has Claude Code read it.

## Build and install

```bash
yarn install
yarn typecheck && yarn lint && yarn test && yarn build
npm pack                                                   # gui-chat-plugin-pdf-<version>.tgz
npx mulmoterminal@latest plugin add ./gui-chat-plugin-pdf-<version>.tgz --yes --cwd <workspace>
```

A running MulmoTerminal picks up the reinstalled plugin. If an open card still shows the old one, reload the page.

## The demo page

`yarn demo` opens `demo/sample.pdf` in the built card, beside the messages the card sends, on http://localhost:5199/. Run `yarn build` first. The animation at the top of the README (`docs/demo.gif`) is recorded from this page with `scripts/demo-video/present-pdf.mjs`.

## Tests

There are three ways it is checked. The first two are automatic: CI (`.github/workflows/ci.yml`) runs them on every push and pull request. A release, too, makes its .tgz only after the same checks pass.

**Unit tests** (`yarn test`, Vitest, `test/`) check the wording of the message the agent gets, and the path check. The message is the plugin's output itself, so a change to it changes the tests with it.

**Browser checks** (`yarn test:e2e`, Playwright, `e2e/`) use the card on the demo page in a real browser. They check that:

- a plain click on a page opens no box
- selecting text opens the box, and what is sent carries the selected text
- drawing a box sends the box's position and the text inside it
- while typing, or while drawing a box, only that page is redrawn
- a press the browser takes over (pointercancel) leaves no box behind
- right after zooming in, no page goes blank
- the card is as tall as the Canvas height the host gives (`--canvas-card-h`); without it, the pages' part is 75% of the window's height (at most 1000px)
- a page fitted to the width takes the whole width, with no room around it, and 4px to the next page
- on a rotated page (`e2e/fixtures/rotated.pdf`), the text layer still lies over the page

Run `yarn build` first. The first time, install the browser with `npx playwright install chromium`. The checks use a running `yarn demo` if there is one, and start one if not.

**Checks in a real MulmoTerminal** are done by hand. They cannot run in CI, so before a release, check these:

1. Install it into a workspace with the commands under "Build and install".
2. Ask the agent to open a PDF outside the workspace by its absolute path, at page 2. The card opens at page 2, filling the Canvas's height.
3. Switch MulmoTerminal's language between Japanese and English. The card's labels switch too.
4. Select text and send. What arrives carries the PDF's absolute path, the page and the selected text.
5. Draw a box around the table and send. What arrives carries the box's position and the text inside it.
6. The browser's developer console shows no warnings or errors from the plugin.

If you use it in MulmoClaude too, also check that a PDF under `artifacts/` opens, and that for an absolute path the card says it cannot open it.

## How a change lands

1. Make the change on a branch.
2. Open a pull request. Only this repository's collaborators can (a setting restricts it).
3. Look at CI and at the review bot's (CodeRabbit's) findings.
4. Merge.

## Security

The repository uses the security features GitHub gives public repositories at no charge.

- **Code scanning (CodeQL)**: scans the TypeScript and the GitHub Actions workflows on every push to main and every pull request to main, and once a week. The weekly scan stops after a long stretch with no pushes or pull requests. It runs on GitHub's default setup, so there is no workflow file for it in the repository.
- **Vulnerable dependencies (Dependabot)**: reports a vulnerable dependency, and opens a pull request to update it when a fixed version exists.
- **Secret scanning**: stops a push that contains an API key or another secret of a kind GitHub recognizes. It cannot stop every secret, so do not commit secrets (`.env` is left out by `.gitignore`).
- **Reporting a vulnerability**: if you find one, do not open an issue; report it privately with "Report a vulnerability" on the repository's Security tab. The details are in [SECURITY.md](../SECURITY.md).

## Releasing

Push a tag named after `version` in `package.json` (such as `v0.1.0`). GitHub Actions (`.github/workflows/release.yml`) runs the type check, lint, unit tests, build and browser checks, then attaches one .tgz made by `npm pack` to the release of the same name. Users install from that release (`github:michiof/gui-chat-plugin-pdf#v0.1.0`).

## Files

```
src/
  definition.ts     the tool's definition, shared by server and browser
  index.ts          server: checks the path, reads a PDF in artifacts/ for the card
  pdfPath.ts        which kind of path it is (absolute, or under artifacts/)
  types.ts          the data the card gets
  vue.ts            browser entry: { toolDefinition, viewComponent }
  View.vue          the card: toolbar, thumbnails, scrolling and zoom, selecting and the box to write in
  PdfPage.vue       one page: its picture, its text layer, the marks on what is selected, the box to write in
  usePdfDocument.ts reads, opens and closes the card's PDF
  loadBytes.ts      fetches the PDF (read grant, or through the server)
  pdfjs.ts          loads PDF.js and its worker on first use; the text layer
  pageCanvases.ts   draws pages near the view and frees those far off
  selection.ts      reads a text selection inside the card's shadow root
  areaText.ts       the text inside a drawn box
  comment.ts        what was selected, and the message the agent gets
  lang/             English and Japanese labels
test/               unit tests: the wording of the message, and the path check (Vitest)
e2e/                browser checks, and a sample with a rotated page (Playwright)
demo/               the card on its own page, with a sample PDF
docs/               the README's animation, and this document
scripts/            the script for the README's animation
.github/workflows/  CI (ci.yml) and releases (release.yml)
SECURITY.md         how to report a vulnerability, and what is in scope
AGENTS.md           rules for AI coding agents
CLAUDE.md           the one line that has Claude Code read AGENTS.md
```

## Languages of these documents

The README, SECURITY and this document are written in Japanese first (`*.ja.md`); the English ones are translations. Change the Japanese one first, then bring the English one in line.
