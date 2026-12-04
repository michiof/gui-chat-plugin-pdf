// The card's PDF: reads its bytes, opens it with PDF.js, measures its pages, and closes it when the
// card goes — also when the card goes while the PDF is still loading.

import { onBeforeUnmount, ref, shallowRef } from "vue";
import { useRuntime } from "gui-chat-protocol/vue";
import type { PDFDocumentProxy } from "pdfjs-dist";
import { loadFromArtifacts, loadFromFile, type LoadFailure } from "./loadBytes";
import { openPdf } from "./pdfjs";
import type { PdfCardData } from "./types";

export interface PageSize {
  width: number;
  height: number;
}

export function usePdfDocument() {
  const { dispatch, log } = useRuntime();
  const status = ref<"loading" | "ready" | "error">("loading");
  const failure = ref<LoadFailure>("loadFailed");
  const doc = shallowRef<PDFDocumentProxy | null>(null);
  /** Each page's size at scale 1, in CSS pixels. */
  const pageSizes = shallowRef<PageSize[]>([]);
  let closed = false;
  let close: (() => Promise<void>) | null = null;

  function fail(reason: LoadFailure): false {
    failure.value = reason;
    status.value = "error";
    return false;
  }

  /** Opens the card's PDF. True once its pages can be drawn; false if it cannot be, or the card went. */
  async function load(data: PdfCardData | null): Promise<boolean> {
    if (!data) return fail("loadFailed");
    status.value = "loading";
    const loaded = data.kind === "artifacts" ? await loadFromArtifacts(dispatch, data.path) : await loadFromFile(data.path);
    if (closed) return false;
    if (!loaded.ok) return fail(loaded.reason);
    try {
      const opened = await openPdf(loaded.bytes);
      close = opened.close;
      if (closed) {
        void close();
        return false;
      }
      const pdf = opened.doc;
      const pages = await Promise.all(Array.from({ length: pdf.numPages }, (_, index) => pdf.getPage(index + 1)));
      if (closed) return false;
      pageSizes.value = pages.map((page) => {
        const { width, height } = page.getViewport({ scale: 1 });
        return { width, height };
      });
      doc.value = pdf;
      status.value = "ready";
      return true;
    } catch (error) {
      // The card going while PDF.js is opening the file stops it midway; that is not a failure.
      if (closed) return false;
      log.warn("could not open the PDF", { error: String(error) });
      return fail("loadFailed");
    }
  }

  onBeforeUnmount(() => {
    closed = true;
    void close?.();
  });

  return { status, failure, doc, pageSizes, load };
}
