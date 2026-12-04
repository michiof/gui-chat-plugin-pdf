// The card's two ways to a PDF's bytes.
//
// - artifacts/: through this plugin's own server handler, which reads with `files.artifacts`
//   (the gui-chat-protocol runtime) — works in any host.
// - an absolute path: through MulmoTerminal's one-file grant, `POST /api/files/grant`, the route
//   its own photo retouching loads a photo through. It is the host's route, not part of
//   gui-chat-protocol: a host without it (MulmoClaude) answers with an error, and the card says
//   that this host can open only PDFs under artifacts/.

import { z } from "zod";
import { MAX_PDF_BYTES } from "./pdfPath";
import { READ_ACTION, ReadResult } from "./types";

export type LoadFailure = "notFound" | "hostCannotOpen" | "tooLarge" | "loadFailed";
export type Loaded = { ok: true; bytes: Uint8Array } | { ok: false; reason: LoadFailure };

type Dispatch = <T>(args: object, parse: (raw: unknown) => T) => Promise<T>;

const GRANT_ROUTE = "/api/files/grant";
const TIMEOUT_MS = 30_000;

const Granted = z.object({ url: z.string() });
const GrantRefused = z.object({ error: z.string() });

function fromBase64(base64: string): Uint8Array {
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return bytes;
}

export async function loadFromArtifacts(dispatch: Dispatch, path: string): Promise<Loaded> {
  try {
    const result = await dispatch({ action: READ_ACTION, path }, (raw) => ReadResult.parse(raw));
    return { ok: true, bytes: fromBase64(result.data.base64) };
  } catch {
    return { ok: false, reason: "loadFailed" };
  }
}

export async function loadFromFile(path: string): Promise<Loaded> {
  let grant: Response;
  try {
    grant = await fetch(GRANT_ROUTE, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ path }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    return { ok: false, reason: "hostCannotOpen" };
  }
  const body: unknown = await grant.json().catch(() => null);
  if (!grant.ok) {
    // MulmoTerminal says `file not found` for a missing file; any other refusal, or a host that
    // has no such route, means this host cannot open it.
    const missing = grant.status === 404 && GrantRefused.safeParse(body).data?.error === "file not found";
    return { ok: false, reason: missing ? "notFound" : "hostCannotOpen" };
  }
  const granted = Granted.safeParse(body);
  if (!granted.success) return { ok: false, reason: "hostCannotOpen" };
  try {
    const file = await fetch(granted.data.url, { signal: AbortSignal.timeout(TIMEOUT_MS) });
    if (!file.ok) return { ok: false, reason: "loadFailed" };
    // Refused before reading when the host says the size, and checked again on what arrived.
    if (Number(file.headers.get("content-length") ?? 0) > MAX_PDF_BYTES) {
      void file.body?.cancel();
      return { ok: false, reason: "tooLarge" };
    }
    const buffer = await file.arrayBuffer();
    if (buffer.byteLength > MAX_PDF_BYTES) return { ok: false, reason: "tooLarge" };
    return { ok: true, bytes: new Uint8Array(buffer) };
  } catch {
    return { ok: false, reason: "loadFailed" };
  }
}
