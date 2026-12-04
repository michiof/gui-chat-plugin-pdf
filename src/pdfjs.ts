// PDF.js, loaded only when a card first needs it: the dynamic imports become their own chunks
// in dist/, which the host serves beside dist/vue.js, so pages without a PDF card never fetch them.
//
// The worker is inlined as text and started from a blob URL, so it does not depend on how the
// host serves an .mjs file. One worker serves every document on the page.

import type { PDFDocumentProxy, PDFPageProxy } from "pdfjs-dist";

type Pdfjs = typeof import("pdfjs-dist");

let loading: Promise<Pdfjs> | null = null;

function loadPdfjs(): Promise<Pdfjs> {
  if (loading) return loading;
  const started = (async () => {
    const [pdfjs, worker] = await Promise.all([import("pdfjs-dist"), import("pdfjs-dist/build/pdf.worker.min.mjs?raw")]);
    const url = URL.createObjectURL(new Blob([worker.default], { type: "text/javascript" }));
    pdfjs.GlobalWorkerOptions.workerPort = new Worker(url, { type: "module" });
    return pdfjs;
  })();
  // A failed load is not remembered, so the next card tries again.
  started.catch(() => {
    loading = null;
  });
  loading = started;
  return started;
}

/** An open document, and how to let it go (PDF.js 6 closes a document through its loading task). */
export interface OpenedPdf {
  doc: PDFDocumentProxy;
  close: () => Promise<void>;
}

export async function openPdf(bytes: Uint8Array): Promise<OpenedPdf> {
  const pdfjs = await loadPdfjs();
  const task = pdfjs.getDocument({ data: bytes });
  try {
    return { doc: await task.promise, close: () => task.destroy() };
  } catch (error) {
    void task.destroy();
    throw error;
  }
}

export async function isRenderCancelled(error: unknown): Promise<boolean> {
  const pdfjs = await loadPdfjs();
  return error instanceof pdfjs.RenderingCancelledException;
}

/** A page's text laid over it as transparent, selectable spans (PDF.js's text layer). It is built
 *  at scale 1 and follows the page's `--total-scale-factor`, so zooming does not rebuild it. */
export interface PageText {
  rendered: Promise<void>;
  cancel: () => void;
}

export async function startPageText(page: PDFPageProxy, container: HTMLElement): Promise<PageText> {
  const pdfjs = await loadPdfjs();
  const layer = new pdfjs.TextLayer({ textContentSource: page.streamTextContent(), container, viewport: page.getViewport({ scale: 1 }) });
  const rendered = layer.render().then(() => {
    // While a selection is being dragged this covers the empty parts of the page, so the selection
    // does not jump to the start of the page when the pointer crosses a gap (as PDF.js's viewer does).
    const end = document.createElement("div");
    end.className = "endOfContent";
    container.append(end);
  });
  // A cancelled layer rejects; whoever stopped it does not wait for it.
  rendered.catch(() => undefined);
  return { rendered, cancel: () => layer.cancel() };
}
