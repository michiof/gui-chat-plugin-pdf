// Draws a set of page canvases lazily: a page is drawn when it comes near its scrolling root and
// its pixels are freed when it goes far off. The main pages and the thumbnails are two such sets.

import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { isRenderCancelled } from "./pdfjs";

// Browsers refuse a canvas much past this many pixels (Safari's limit is the lowest); past it a
// page is drawn at a lower resolution and stretched, rather than not at all.
const MAX_CANVAS_PIXELS = 16_000_000;

export interface PageCanvases {
  /** Starts watching `elements` (each with `data-index`) against `root`; forgets what was drawn before. */
  observe: (root: HTMLElement, elements: readonly (HTMLElement | null)[]) => void;
  /** Stops every render in flight. */
  cancel: () => void;
  /** Draws the pages near the view that are not drawn at their current scale. */
  drawVisible: () => void;
  /** Stops watching and drawing. */
  reset: () => void;
}

export function pageCanvases(options: {
  doc: () => PDFDocumentProxy | null;
  /** Page `index`'s canvas, if it is in the page. */
  canvasOf: (index: number) => HTMLCanvasElement | null;
  /** The CSS scale page `index` is shown at. */
  scaleOf: (index: number) => number;
  /** How far past the root's edges a page counts as near (an IntersectionObserver rootMargin). */
  margin: string;
  onError: (page: number, error: unknown) => void;
  /** Told when page `index` comes near the view, and when it goes far off again. */
  onShow?: (index: number) => void;
  onHide?: (index: number) => void;
}): PageCanvases {
  const visible = new Set<number>();
  /** The scale each canvas was last drawn at. */
  const drawnAt = new Map<number, number>();
  const tasks = new Map<number, RenderTask>();
  /** One render at a time per canvas: PDF.js refuses two on the same canvas. */
  const queues = new Map<number, Promise<void>>();
  let observer: IntersectionObserver | null = null;

  async function draw(index: number): Promise<void> {
    const pdf = options.doc();
    const target = options.scaleOf(index);
    if (!pdf || !options.canvasOf(index) || !visible.has(index) || drawnAt.get(index) === target) return;
    const page = await pdf.getPage(index + 1);
    const base = page.getViewport({ scale: 1 });
    const wanted = target * Math.min(window.devicePixelRatio || 1, 2);
    const shrink = Math.min(1, Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height * wanted * wanted)));
    const viewport = page.getViewport({ scale: wanted * shrink });
    // Drawn aside and copied in when done, so a page being redrawn (after a zoom) keeps its old
    // picture, stretched to the new size, instead of going white until the new one is ready.
    const aside = document.createElement("canvas");
    aside.width = Math.floor(viewport.width);
    aside.height = Math.floor(viewport.height);
    const task = page.render({ canvas: aside, viewport });
    tasks.set(index, task);
    try {
      await task.promise;
      const canvas = options.canvasOf(index);
      if (!canvas || !visible.has(index)) return;
      canvas.width = aside.width;
      canvas.height = aside.height;
      canvas.getContext("2d")?.drawImage(aside, 0, 0);
      drawnAt.set(index, target);
    } catch (error) {
      if (!(await isRenderCancelled(error))) options.onError(index + 1, error);
    } finally {
      if (tasks.get(index) === task) tasks.delete(index);
      aside.width = 0;
      aside.height = 0;
    }
  }

  function queue(index: number): void {
    const next = (queues.get(index) ?? Promise.resolve()).then(() => draw(index));
    queues.set(index, next);
  }

  function release(index: number): void {
    tasks.get(index)?.cancel();
    const canvas = options.canvasOf(index);
    if (canvas) {
      canvas.width = 0;
      canvas.height = 0;
    }
    drawnAt.delete(index);
  }

  function cancel(): void {
    for (const task of tasks.values()) task.cancel();
  }

  function reset(): void {
    observer?.disconnect();
    observer = null;
    cancel();
    visible.clear();
    drawnAt.clear();
  }

  return {
    observe(root, elements) {
      reset();
      observer = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!(entry.target instanceof HTMLElement)) continue;
            const index = Number(entry.target.dataset.index);
            if (entry.isIntersecting) {
              visible.add(index);
              queue(index);
              options.onShow?.(index);
            } else {
              visible.delete(index);
              release(index);
              options.onHide?.(index);
            }
          }
        },
        { root, rootMargin: options.margin },
      );
      for (const el of elements) if (el) observer.observe(el);
    },
    cancel,
    drawVisible() {
      for (const index of visible) queue(index);
    },
    reset,
  };
}
