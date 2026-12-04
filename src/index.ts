// Plugin server entry — runs inside the host's Node process.
//
// Two callers reach the one handler:
//   - the agent, with { path, page?, title? }: answers with the card's data, reading nothing
//     for an absolute path (the card loads that one through the host's one-file grant);
//   - the card, with { action: "readArtifact", path }: answers with the bytes of a PDF under
//     artifacts/, read through `files.artifacts`, the only file access this plugin has.
//
// node:fs / node:path / console / direct fetch are all unused — every I/O goes through the
// runtime. The eslint preset enforces it.

import { definePlugin } from "gui-chat-protocol";
import { z } from "zod";
import { TOOL_DEFINITION } from "./definition";
import { checkPdfPath, displayPath, fileNameOf, MAX_PDF_BYTES } from "./pdfPath";
import { READ_ACTION, type PdfCardData } from "./types";

export { TOOL_DEFINITION };

const ShowArgs = z.object({
  path: z.string(),
  page: z.number().int().min(1).optional(),
  title: z.string().optional(),
});

const ReadArgs = z.object({ action: z.literal(READ_ACTION), path: z.string() });

const BASE64_CHUNK = 0x8000;

function toBase64(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i += BASE64_CHUNK) {
    binary += String.fromCharCode(...bytes.subarray(i, i + BASE64_CHUNK));
  }
  return btoa(binary);
}

const megabytes = (bytes: number): string => `${Math.round(bytes / 1024 / 1024)} MB`;

export default definePlugin(({ files, log }) => {
  async function show(rawArgs: unknown) {
    const args = ShowArgs.safeParse(rawArgs);
    if (!args.success) return { message: `presentPdf needs a \`path\`: ${args.error.message}` };
    const checked = checkPdfPath(args.data.path);
    if (!checked.ok) return { message: checked.message };
    const where = displayPath(checked);

    if (checked.kind === "artifacts") {
      if (!(await files.artifacts.exists(checked.path))) {
        return { message: `No PDF at ${where}.` };
      }
      const { size } = await files.artifacts.stat(checked.path);
      if (size > MAX_PDF_BYTES) {
        return { message: `${where} is ${megabytes(size)}; presentPdf shows PDFs up to ${megabytes(MAX_PDF_BYTES)}.` };
      }
    }

    const page = args.data.page ?? 1;
    const name = fileNameOf(checked.path);
    const data: PdfCardData = { kind: checked.kind, path: checked.path, page, title: args.data.title?.trim() || name };
    return { message: `Showing ${where} on the Canvas, from page ${page}.`, data };
  }

  async function readArtifact(path: string) {
    const checked = checkPdfPath(path);
    if (!checked.ok || checked.kind !== "artifacts") throw new Error("readArtifact reads only a PDF under artifacts/");
    const where = displayPath(checked);
    const { size } = await files.artifacts.stat(checked.path);
    if (size > MAX_PDF_BYTES) throw new Error(`${where} is larger than ${megabytes(MAX_PDF_BYTES)}`);
    const bytes = await files.artifacts.readBytes(checked.path);
    log.debug("read a PDF for the card", { path: checked.path, size: bytes.length });
    return { message: `Read ${where}.`, data: { base64: toBase64(bytes) } };
  }

  return {
    TOOL_DEFINITION,

    async presentPdf(rawArgs: unknown) {
      const read = ReadArgs.safeParse(rawArgs);
      if (read.success) return readArtifact(read.data.path);
      return show(rawArgs);
    },
  };
});
