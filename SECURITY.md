<!-- Translated from SECURITY.ja.md, which is the source: change that first, then this. -->

# Security policy

**English** · [日本語](SECURITY.ja.md)

## Reporting a vulnerability

If you find a vulnerability, do not open an issue. Report it privately with "Report a vulnerability" on this repository's Security tab. A report stays private until a fixed version is out.

Please include:

- what happens (what can be read, what gets sent, and so on)
- the steps to reproduce it, and the PDF or path you used (leave out personal information)
- whether it happened in MulmoTerminal or MulmoClaude, and which version

You will get a reply when the report arrives, with an outlook for when a fixed version will be out.

## Scope

Only the latest release gets fixes.

The scope is this plugin's code. For example:

- a file other than the PDF a tool call names can be read
- a file outside `artifacts/` can be read through `artifacts/`
- the plugin makes requests outside the host
- a PDF's content runs a script inside the card

Report a vulnerability in MulmoTerminal or MulmoClaude themselves to their repositories, and one in PDF.js itself to the PDF.js project. If the version of PDF.js this plugin bundles is affected, please tell us here too.
