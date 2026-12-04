<!-- Translated from README.ja.md, which is the source: change that first, then this. -->

# presentPdf (gui-chat-plugin-pdf)

**English** · [日本語](README.ja.md)

A plugin for [MulmoTerminal](https://www.mulmoterminal.com) and [MulmoClaude](https://github.com/receptron/mulmoclaude) that opens a PDF as a card on the Canvas. While looking at a page, select some text or draw a box around a figure or a table, and send the agent an instruction or a question about it.

![Hiding the thumbnails, sending an instruction on selected text, and sending one on a box drawn around a table](docs/demo.gif)

## Opening a PDF

Once the plugin is installed, the agent can use the `presentPdf` tool. It opens a PDF the agent has made, or one you asked to see.

| Parameter | What it is |
| --- | --- |
| `path` | The PDF's absolute path (or `~/…`), or a path relative to the workspace's `artifacts/` folder |
| `page` | The page to open at (default 1) |
| `title` | The card's heading (default: the file name) |

The card has page thumbnails, a page number box, zoom in and out, and a fit-to-width button. Its colors follow MulmoTerminal's theme; in hosts without one, they are light.

## Sending the agent an instruction or a question about a selected part

Drag across text, or double-click a word, to select it; then you can write an instruction or a question about what you selected. Dragging from a place with no text draws a box instead. Use it to point at a figure, a table, or part of a scanned page.

A box to write in opens next to what you selected. Write, then press Enter to send (Shift+Enter starts a new line, Esc closes the box). What you sent reaches the agent as your next message, together with where on the page it is about:

```
Add a column for the unit.

(Comment on /path/to/report.pdf, page 1 of 5, on the box drawn from about 8% to 93% from the left
and 20% to 29% from the top, around the text "Item Value Note A 10 — B 20 —".)
```

The note in parentheses is in English, whatever language the card shows. When you selected text, it carries the selected text itself. When you drew a box, it carries the box's position and the text inside it, if any. Pressing ⌘C / Ctrl+C with nothing selected in the box you write in copies the text selected on the page.

## Where the PDFs the plugin opens can be

A PDF's path can be one of two kinds:

- **An absolute path** (or `~/…`): MulmoTerminal only. The card asks MulmoTerminal for a read grant for that one file (`POST /api/files/grant`) and reads it where it is; nothing is copied. This route is MulmoTerminal's own, outside gui-chat-protocol. MulmoClaude does not have it, and the card says so.
- **A path relative to the workspace's `artifacts/` folder**, such as `pdf/report.pdf`: any host. The plugin reads it through the runtime's `files.artifacts`, and does not go outside that folder.

When a PDF at an absolute path cannot be opened, the agent first asks you whether it may copy the PDF into `artifacts/pdf/` (the tool's description tells it to).

### If you keep your workspace in git

If you keep your whole MulmoTerminal or MulmoClaude workspace in git, or sync it somewhere, the PDFs the agent copies into `artifacts/pdf/` are committed or synced along with it. If you do not want the PDFs in git or in the synced copy, leave that folder out:

```gitignore
# .gitignore in the workspace
/artifacts/pdf/
```

## What the plugin reads, and its network access

The plugin reads only the one PDF a tool call names, through the read grant or `files.artifacts`, and writes no files.

It makes no requests outside the host: PDF.js runs from the plugin's own files, and loads no fonts or character maps from the web. Your instructions and questions reach the agent only when you send them.

## Install

In MulmoTerminal, open Settings → Models & servers → Installed plugins and type `github:michiof/gui-chat-plugin-pdf` under Add a plugin. Press Check, then Install. To install it from a terminal:

```bash
npx mulmoterminal@latest plugin add github:michiof/gui-chat-plugin-pdf
```

In MulmoClaude, run `npx mulmoclaude@latest plugin add github:michiof/gui-chat-plugin-pdf`, or install it from Settings → Installed plugins.

These install the latest release. To install a particular version, add its tag: `github:michiof/gui-chat-plugin-pdf#v0.1.0`.

## Known limits

- PDFs up to 64 MB.
- Text can be selected only where the PDF has text. On a scanned page, draw a box instead.
- To stay small and work offline, the plugin does not ship PDF.js's character maps, standard fonts or WebAssembly decoders. So a PDF whose fonts are not embedded (common in Japanese and other CJK documents) may draw with substitute fonts or with some characters missing. JPEG 2000 images (found in some scans) may not draw either.
- No search and no printing. What you send is not written into the PDF.
- Tried in Chrome. Selecting text in Safari is not tried yet.

## For developers

You are free to fork the plugin and change it (this repository does not take pull requests). Bug reports and requests are welcome as issues. Report a vulnerability privately, with "Report a vulnerability" on the Security tab, not in an issue (see the [security policy](SECURITY.md)). How to build it, and what each file does, is in [docs/development.md](docs/development.md).

## License

MIT. The built files include PDF.js (Apache License 2.0), zod and gui-chat-protocol (MIT). See [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md) for details.
