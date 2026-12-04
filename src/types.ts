import { z } from "zod";

/** What the card draws: the tool result's `data`. */
export const PdfCardData = z.object({
  kind: z.enum(["file", "artifacts"]),
  path: z.string(),
  page: z.number().int().min(1),
  title: z.string(),
});
export type PdfCardData = z.infer<typeof PdfCardData>;

/** The card's request to the server for an artifacts/ PDF's bytes. */
export const READ_ACTION = "readArtifact";

/** The server's answer to that request. */
export const ReadResult = z.object({ data: z.object({ base64: z.string() }) });
