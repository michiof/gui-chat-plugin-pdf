// Shared by the server and the card: what a `path` argument names. Pure — no I/O.

/** Where the card reads the PDF from. */
export type PdfSource =
  /** An absolute path on this machine, read through the host's one-file grant (MulmoTerminal). */
  | { kind: "file"; path: string }
  /** A path inside the workspace's artifacts/ folder, read through `files.artifacts` (any host). */
  | { kind: "artifacts"; path: string };

export type PdfPathCheck = ({ ok: true } & PdfSource) | { ok: false; message: string };

/** The largest PDF the card reads, so one huge file cannot stall the page. */
export const MAX_PDF_BYTES = 64 * 1024 * 1024;

const ABSOLUTE = /^(\/|~\/|[A-Za-z]:[\\/])/;

/** Where the PDF is, as the agent and the user read it: `artifacts/…`, or the absolute path. */
export function displayPath(source: PdfSource): string {
  return source.kind === "artifacts" ? `artifacts/${source.path}` : source.path;
}

export function fileNameOf(path: string): string {
  return path.split(/[\\/]/).pop() ?? path;
}

export function checkPdfPath(raw: string): PdfPathCheck {
  const path = raw.trim();
  if (path === "") return { ok: false, message: "`path` is required." };
  if (!/\.pdf$/i.test(path)) return { ok: false, message: `Not a PDF (the name must end in .pdf): ${path}` };
  if (ABSOLUTE.test(path)) return { ok: true, kind: "file", path };
  // Relative: inside artifacts/. A leading `./` or `artifacts/` is the same place.
  const rel = path.replace(/\\/g, "/").replace(/^(\.\/)+/, "").replace(/^artifacts\//, "");
  // A leading slash left after that (a Windows share, `\\server\share\…`) is not under artifacts/ either.
  if (rel.startsWith("/") || rel.split("/").includes("..")) return { ok: false, message: `A relative path must stay inside artifacts/: ${path}` };
  return { ok: true, kind: "artifacts", path: rel };
}
