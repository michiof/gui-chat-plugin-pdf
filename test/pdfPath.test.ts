// Which PDFs the plugin reads: an absolute path (through the host's one-file grant), or a path that
// stays inside artifacts/.
import { describe, expect, it } from "vitest";
import { checkPdfPath, displayPath } from "../src/pdfPath";

describe("checkPdfPath", () => {
  it.each(["/home/me/report.pdf", "~/report.pdf", "C:\\docs\\report.pdf", "D:/docs/report.PDF"])("takes %s as a file on this machine", (path) => {
    expect(checkPdfPath(path)).toEqual({ ok: true, kind: "file", path });
  });

  it.each([
    ["pdf/report.pdf", "pdf/report.pdf"],
    ["./pdf/report.pdf", "pdf/report.pdf"],
    ["artifacts/pdf/report.pdf", "pdf/report.pdf"],
    ["pdf\\report.pdf", "pdf/report.pdf"],
    ["  report.pdf  ", "report.pdf"],
  ])("takes %s as artifacts/%s", (raw, path) => {
    expect(checkPdfPath(raw)).toEqual({ ok: true, kind: "artifacts", path });
  });

  it.each(["../report.pdf", "pdf/../../report.pdf", "artifacts/../report.pdf", "pdf\\..\\..\\report.pdf", "\\\\server\\share\\report.pdf"])(
    "refuses %s, which is not inside artifacts/",
    (path) => {
      expect(checkPdfPath(path).ok).toBe(false);
    },
  );

  it.each(["", "   ", "notes.txt", "report.pdf.exe", "/home/me/report"])("refuses %j, which is not a PDF's path", (path) => {
    expect(checkPdfPath(path).ok).toBe(false);
  });
});

describe("displayPath", () => {
  it("shows a PDF in artifacts/ by its place there", () => {
    expect(displayPath({ kind: "artifacts", path: "pdf/report.pdf" })).toBe("artifacts/pdf/report.pdf");
  });

  it("shows a file by its absolute path", () => {
    expect(displayPath({ kind: "file", path: "/home/me/report.pdf" })).toBe("/home/me/report.pdf");
  });
});
