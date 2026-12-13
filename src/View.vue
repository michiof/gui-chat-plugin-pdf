<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, shallowRef, watch } from "vue";
import { useRuntime } from "gui-chat-protocol/vue";
import { z } from "zod";
import PdfPage from "./PdfPage.vue";
import { textInArea } from "./areaText";
import {
  anchorOf,
  commentMessage,
  cornersToArea,
  describeArea,
  describeText,
  marksFromRects,
  marksOf,
  type Corners,
  type Highlight,
  type Mark,
  type NoteAnchor,
  type Selected,
} from "./comment";
import { useT } from "./lang";
import { pageCanvases } from "./pageCanvases";
import { displayPath } from "./pdfPath";
import { startPageText, type PageText } from "./pdfjs";
import { rangeText, selectedRange, textRects } from "./selection";
import { PdfCardData } from "./types";
import { usePdfDocument } from "./usePdfDocument";

// The tool's answer, as the host hands it over. Anything else draws an error, not a broken card.
const Result = z.object({ data: PdfCardData.optional() });

const props = defineProps<{
  selectedResult: unknown;
  sendTextMessage: (text?: string) => void;
}>();

const { log } = useRuntime();
const t = useT();

const card = computed(() => Result.safeParse(props.selectedResult).data?.data ?? null);
const { status, failure, doc, pageSizes, load } = usePdfDocument();
const numPages = computed(() => pageSizes.value.length);

/** The room around the thumbnails, in CSS pixels. The stylesheet reads it as --gap. */
const GAP = 12;
/** The room between two pages, in CSS pixels; there is none around them, so a page fitted to the
 *  width takes all of it. The stylesheet reads it as --page-gap. */
const PAGE_GAP = 4;
const ZOOM_STEP = 1.25;
const MIN_SCALE = 0.25;
const MAX_SCALE = 5;
const THUMB_WIDTH = 88;
/** Below this card width the thumbnails start hidden, so the pages keep the room. */
const THUMBS_MIN_CARD_WIDTH = 560;

const currentPage = ref(1);
const cardEl = ref<HTMLElement | null>(null);
const scroller = ref<HTMLElement | null>(null);
const thumbsEl = ref<HTMLElement | null>(null);
const containerWidth = ref(0);
const fit = ref(true);
const zoom = ref(1);
const showThumbs = ref(false);

const clampScale = (value: number) => Math.min(MAX_SCALE, Math.max(MIN_SCALE, value));
const widestPage = computed(() => Math.max(1, ...pageSizes.value.map((size) => size.width)));
const fitScale = computed(() => clampScale(containerWidth.value / widestPage.value));
const scale = computed(() => (fit.value ? fitScale.value : zoom.value));

function thumbScale(index: number): number {
  const size = pageSizes.value[index];
  return size ? THUMB_WIDTH / size.width : 1;
}

function px(value: number): string {
  return `${Math.round(value)}px`;
}

/** What the template refs of a v-for hand over, by index. */
function refList<T>(accept: (value: unknown) => T | null) {
  const items: (T | null)[] = [];
  const ref = (index: number) => (value: unknown) => {
    items[index] = accept(value);
  };
  return { items, ref };
}

function elementOf<T extends Element>(type: new () => T): (value: unknown) => T | null {
  return (value) => (value instanceof type ? value : null);
}

type PageView = InstanceType<typeof PdfPage>;
// A page's ref is the page component, as far as it exposes itself: its element, canvas and text layer.
const pageViews = refList((value) => (value ? (value as PageView) : null));
const thumbEls = refList(elementOf(HTMLElement));
const thumbCanvases = refList(elementOf(HTMLCanvasElement));

const pageEl = (index: number) => pageViews.items[index]?.el ?? null;

const onDrawError = (page: number, error: unknown) => log.warn("could not draw a page", { page, error: String(error) });
const pages = pageCanvases({
  doc: () => doc.value,
  canvasOf: (index) => pageViews.items[index]?.canvas ?? null,
  scaleOf: () => scale.value,
  margin: "100% 0px",
  onError: onDrawError,
  onShow: showText,
  onHide: hideText,
});
const thumbs = pageCanvases({
  doc: () => doc.value,
  canvasOf: (index) => thumbCanvases.items[index] ?? null,
  scaleOf: thumbScale,
  margin: "200% 0px",
  onError: onDrawError,
});

let resizer: ResizeObserver | null = null;

/** An input method confirms its conversion with Enter, and that Enter must do nothing else. Safari
 *  reports it as keyCode 229 rather than through isComposing. */
function composing(event: KeyboardEvent): boolean {
  return event.isComposing || event.keyCode === 229;
}

// --- pages -----------------------------------------------------------------------------------

function updateCurrentPage(): void {
  const root = scroller.value;
  if (!root) return;
  // Scrolled to the end, the last page is the one being read even when it never reaches the top.
  if (root.scrollTop + root.clientHeight >= root.scrollHeight - 2) {
    currentPage.value = Math.max(1, numPages.value);
    return;
  }
  const line = root.scrollTop + root.clientHeight * 0.3;
  const index = pageViews.items.findIndex((view) => {
    const el = view?.el;
    return el ? el.offsetTop + el.offsetHeight > line : false;
  });
  currentPage.value = index === -1 ? Math.max(1, numPages.value) : index + 1;
}

function jumpTo(page: number): void {
  const target = Math.min(Math.max(1, page), numPages.value);
  const root = scroller.value;
  const el = pageEl(target - 1);
  if (root && el) root.scrollTop = el.offsetTop;
  updateCurrentPage();
}

function zoomBy(factor: number): void {
  zoom.value = clampScale(scale.value * factor);
  fit.value = false;
}

function fitWidth(): void {
  fit.value = true;
}

// Whatever changes the scale (zoom, fit, the card or the thumbnails changing width), the same spot
// of the same page stays at the top of the view. The watcher runs before the DOM takes the new size.
let redrawTimer: ReturnType<typeof setTimeout> | undefined;
watch(scale, () => {
  const root = scroller.value;
  const index = currentPage.value - 1;
  const el = pageEl(index);
  const within = root && el ? (root.scrollTop - el.offsetTop) / Math.max(1, el.offsetHeight) : null;
  void nextTick(() => {
    const after = pageEl(index);
    if (root && after && within !== null) root.scrollTop = after.offsetTop + within * after.offsetHeight;
  });
  pages.cancel();
  clearTimeout(redrawTimer);
  redrawTimer = setTimeout(() => pages.drawVisible(), 120);
});

// --- page number box -------------------------------------------------------------------------

const editingPage = ref(false);
const pageDraft = ref("");

function onPageFocus(event: FocusEvent): void {
  editingPage.value = true;
  pageDraft.value = String(currentPage.value);
  if (event.target instanceof HTMLInputElement) event.target.select();
}

function onPageInput(event: Event): void {
  if (event.target instanceof HTMLInputElement) pageDraft.value = event.target.value;
}

function commitPage(): void {
  if (!editingPage.value) return;
  editingPage.value = false;
  // Full-width digits from a Japanese input method count too.
  const page = Number.parseInt(pageDraft.value.normalize("NFKC"), 10);
  if (Number.isFinite(page)) jumpTo(page);
}

function onPageKeydown(event: KeyboardEvent): void {
  if (composing(event)) return;
  const box = event.target instanceof HTMLInputElement ? event.target : null;
  if (event.key === "Enter") {
    event.preventDefault();
    commitPage();
    box?.blur();
  } else if (event.key === "Escape") {
    editingPage.value = false;
    box?.blur();
  }
}

// --- thumbnails ------------------------------------------------------------------------------

/** Scrolls the thumbnail column, and only it, so the current page's thumbnail is in sight. */
function keepThumbInView(): void {
  const root = thumbsEl.value;
  const el = thumbEls.items[currentPage.value - 1];
  if (!root || !el) return;
  if (el.offsetTop < root.scrollTop) root.scrollTop = el.offsetTop - GAP;
  else if (el.offsetTop + el.offsetHeight > root.scrollTop + root.clientHeight) {
    root.scrollTop = el.offsetTop + el.offsetHeight - root.clientHeight + GAP;
  }
}

watch(
  showThumbs,
  (shown) => {
    if (!shown || !thumbsEl.value) {
      thumbs.reset();
      return;
    }
    thumbs.observe(thumbsEl.value, thumbEls.items);
    keepThumbInView();
  },
  { flush: "post" },
);
watch(currentPage, keepThumbInView, { flush: "post" });

// --- opening ---------------------------------------------------------------------------------

async function open(): Promise<void> {
  const data = card.value;
  if (!(await load(data))) return;
  showThumbs.value = numPages.value > 1 && (cardEl.value?.clientWidth ?? 0) >= THUMBS_MIN_CARD_WIDTH;
  await nextTick();
  // Scrolled to the page first, so the pages drawn first are the ones in view.
  jumpTo(data?.page ?? 1);
  if (scroller.value) pages.observe(scroller.value, pageViews.items.map((view) => view?.el ?? null));
}

// --- page text (selectable) ------------------------------------------------------------------

const texts = new Map<number, { cancel: () => void }>();

/** Lays page `index`'s text over it, once, when the page comes near the view. */
function showText(index: number): void {
  const pdf = doc.value;
  const el = pageViews.items[index]?.text;
  if (!pdf || !el || texts.has(index)) return;
  let layer: PageText | null = null;
  let stopped = false;
  texts.set(index, {
    cancel: () => {
      stopped = true;
      layer?.cancel();
    },
  });
  void (async () => {
    try {
      const page = await pdf.getPage(index + 1);
      if (stopped) return;
      layer = await startPageText(page, el);
      if (stopped) {
        layer.cancel();
        return;
      }
      await layer.rendered;
    } catch (error) {
      if (!stopped) log.warn("could not lay out a page's text", { page: index + 1, error: String(error) });
    }
  })();
}

function hideText(index: number): void {
  texts.get(index)?.cancel();
  texts.delete(index);
  pageViews.items[index]?.text?.replaceChildren();
}

// --- selecting is commenting -----------------------------------------------------------------
// A drag that starts on text selects the text; a drag anywhere else on a page draws a box (a figure,
// a table, part of a scanned page). Either way the comment box opens on what was selected.

/** A comment being written: what it is on, where its box goes, and what it is on in words. */
interface Note extends NoteAnchor {
  selected: Selected;
  about: Promise<string>;
}

const MAX_MARKS = 400;
const NOTE_WIDTH = 300;
const NOTE_GAP = 6;
const EDGE = 8;
/** A drag shorter than this (in pixels, both ways) is a click, not a box. */
const MIN_BOX = 6;
const NO_MARKS: readonly Highlight[] = [];

/** The box being drawn. Its corners change in place as the pointer moves, which redraws its page alone. */
const drawing = ref<(Corners & { page: number }) | null>(null);
const note = shallowRef<Note | null>(null);
const noteText = ref("");
const sending = ref(false);
let noteBox: HTMLTextAreaElement | null = null;
let selectingIn: Element | null = null;
const canSendNote = computed(() => noteText.value.trim() !== "" && !sending.value);

const setNoteBox = (el: unknown) => {
  noteBox = el instanceof HTMLTextAreaElement ? el : null;
};

/** What the open comment is on, page by page. */
const marksByPage = computed(() => {
  const byPage = new Map<number, Highlight[]>();
  const selected = note.value?.selected;
  if (!selected) return byPage;
  for (const mark of marksOf(selected)) {
    const onPage = byPage.get(mark.page) ?? [];
    onPage.push({ ...mark, kind: selected.kind });
    byPage.set(mark.page, onPage);
  }
  return byPage;
});

function pageSizePx(page: number): { width: number; height: number } {
  const size = pageSizes.value[page - 1];
  return { width: (size?.width ?? 0) * scale.value, height: (size?.height ?? 0) * scale.value };
}

/** The comment box beside what it is on: below it, or above it near the bottom of the page;
 *  across, from where the selection starts, kept inside the page. */
const noteStyle = computed(() => {
  const target = note.value;
  if (!target) return {};
  const pageWidth = pageSizePx(target.page).width;
  const width = Math.max(0, Math.min(NOTE_WIDTH, pageWidth - EDGE * 2));
  const left = Math.min(Math.max(EDGE, target.x * pageWidth), pageWidth - width - EDGE);
  const place =
    target.bottom > 0.6
      ? { bottom: `calc(${(1 - target.top) * 100}% + ${NOTE_GAP}px)` }
      : { top: `calc(${target.bottom * 100}% + ${NOTE_GAP}px)` };
  return { left: px(left), width: px(width), ...place };
});

function inside(event: Event, selector: string): boolean {
  return event.target instanceof Element && event.target.closest(selector) !== null;
}

/** Where the pointer is on page `index`, as fractions of the page, kept on the page. */
function pointOn(index: number, event: MouseEvent): { x: number; y: number } | null {
  const el = pageEl(index);
  if (!el) return null;
  const rect = el.getBoundingClientRect();
  const fraction = (value: number) => Math.min(1, Math.max(0, value));
  return {
    x: fraction((event.clientX - rect.left) / Math.max(1, rect.width)),
    y: fraction((event.clientY - rect.top) / Math.max(1, rect.height)),
  };
}

function onScrollerPointerDown(event: PointerEvent): void {
  // A Mac's Control-click is its right-click, which keeps the browser's own menu.
  if (event.button !== 0 || event.ctrlKey || inside(event, ".pdf-note")) return;
  // A press elsewhere closes an empty comment; one with text in it stays until it is sent or
  // closed, and moves to what is selected next.
  if (note.value && noteText.value.trim() === "") closeNote();
  const pressed = event.target instanceof Element ? event.target.closest<HTMLElement>(".pdf-page") : null;
  if (!pressed) return;
  if (inside(event, '.pdf-text span:not([role="img"])')) {
    selectingIn = pressed.querySelector(".pdf-text");
    selectingIn?.classList.add("selecting");
    return;
  }
  const index = Number(pressed.dataset.index);
  const at = pointOn(index, event);
  if (!at) return;
  document.getSelection()?.removeAllRanges();
  drawing.value = { page: index + 1, x0: at.x, y0: at.y, x1: at.x, y1: at.y };
}

// A drag that draws a box selects no text on the way.
function onScrollerMouseDown(event: MouseEvent): void {
  if (event.button === 0 && drawing.value) event.preventDefault();
}

function onWindowPointerMove(event: PointerEvent): void {
  const box = drawing.value;
  if (!box) return;
  const at = pointOn(box.page - 1, event);
  if (!at) return;
  box.x1 = at.x;
  box.y1 = at.y;
}

function stopSelecting(): boolean {
  if (!selectingIn) return false;
  selectingIn.classList.remove("selecting");
  selectingIn = null;
  return true;
}

function onWindowPointerUp(): void {
  const box = drawing.value;
  if (box) {
    drawing.value = null;
    const area = cornersToArea(box);
    const { width, height } = pageSizePx(box.page);
    if (area.w * width >= MIN_BOX || area.h * height >= MIN_BOX) openNote({ kind: "area", mark: { page: box.page, ...area } });
    return;
  }
  // The selection settles once the button is up.
  if (stopSelecting()) setTimeout(readSelection, 0);
}

// The browser took the pointer over — a touch that turned into a scroll, a drag of selected text —
// so no pointerup follows, and nothing was selected or drawn.
function onWindowPointerCancel(): void {
  drawing.value = null;
  stopSelecting();
}

/** Opens a comment on the text a drag (or a double-click) selected. */
function readSelection(): void {
  const within = cardEl.value;
  const range = within ? selectedRange(within) : null;
  const quote = range ? rangeText(range) : "";
  if (!range || quote === "") return;
  const frames = pageViews.items.map((view) => view?.el?.getBoundingClientRect() ?? null);
  openNote({ kind: "text", quote, marks: marksFromRects(textRects(range), frames, MAX_MARKS) });
}

async function describe(selected: Selected): Promise<string> {
  if (selected.kind === "text") return describeText(selected, numPages.value);
  return describeArea(selected.mark, numPages.value, await textInBox(selected.mark));
}

/** The text inside a drawn box; "" for a page whose text cannot be read. */
async function textInBox(mark: Mark): Promise<string> {
  const pdf = doc.value;
  if (!pdf) return "";
  try {
    return await textInArea(await pdf.getPage(mark.page), mark);
  } catch (error) {
    log.warn("could not read the text in a box", { page: mark.page, error: String(error) });
    return "";
  }
}

/** The box grows with what is typed, up to the stylesheet's max-height, then scrolls. */
function growNoteBox(): void {
  if (!noteBox) return;
  noteBox.style.height = "auto";
  noteBox.style.height = `${noteBox.scrollHeight}px`;
}

function openNote(selected: Selected): void {
  const anchor = anchorOf(selected);
  if (!anchor) return;
  // What was typed stays when the comment moves to something else. The marks show the selection
  // from here on; the browser's own goes with the focus.
  note.value = { ...anchor, selected, about: describe(selected) };
  void nextTick(() => {
    growNoteBox();
    noteBox?.focus({ preventScroll: true });
  });
}

function closeNote(): void {
  note.value = null;
  noteText.value = "";
}

// The comment box took the focus, and with it the selection: ⌘C with nothing selected in the box
// still copies the selected text.
function onNoteCopy(event: ClipboardEvent): void {
  const box = event.target instanceof HTMLTextAreaElement ? event.target : null;
  const selected = note.value?.selected;
  if (!box || box.selectionStart !== box.selectionEnd || selected?.kind !== "text" || !event.clipboardData) return;
  event.preventDefault();
  event.clipboardData.setData("text/plain", selected.quote);
}

async function sendNote(): Promise<void> {
  const target = note.value;
  const text = noteText.value.trim();
  const data = card.value;
  if (!target || text === "" || !data || sending.value) return;
  sending.value = true;
  try {
    props.sendTextMessage(commentMessage(text, displayPath(data), await target.about));
    closeNote();
  } finally {
    sending.value = false;
  }
}

function onNoteKeydown(event: KeyboardEvent): void {
  if (composing(event)) return;
  if (event.key === "Escape") {
    event.preventDefault();
    closeNote();
  } else if (event.key === "Enter" && !event.shiftKey) {
    event.preventDefault();
    void sendNote();
  }
}

// --- lifecycle -------------------------------------------------------------------------------

onMounted(() => {
  const root = scroller.value;
  if (root) {
    containerWidth.value = root.clientWidth;
    resizer = new ResizeObserver(() => {
      containerWidth.value = root.clientWidth;
    });
    resizer.observe(root);
  }
  window.addEventListener("pointerup", onWindowPointerUp);
  window.addEventListener("pointermove", onWindowPointerMove);
  window.addEventListener("pointercancel", onWindowPointerCancel);
  void open();
});

onBeforeUnmount(() => {
  clearTimeout(redrawTimer);
  resizer?.disconnect();
  window.removeEventListener("pointerup", onWindowPointerUp);
  window.removeEventListener("pointermove", onWindowPointerMove);
  window.removeEventListener("pointercancel", onWindowPointerCancel);
  pages.reset();
  thumbs.reset();
  for (const index of [...texts.keys()]) hideText(index);
});
</script>

<template>
  <div ref="cardEl" class="pdf-card" :style="{ '--gap': px(GAP), '--page-gap': px(PAGE_GAP) }">
    <div class="pdf-toolbar">
      <button
        type="button"
        class="pdf-tool"
        :disabled="status !== 'ready' || numPages < 2"
        :aria-pressed="showThumbs"
        :aria-label="t.thumbnails"
        :title="t.thumbnails"
        @click="showThumbs = !showThumbs"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" aria-hidden="true">
          <rect x="3" y="4" width="18" height="16" rx="2" />
          <path d="M9 4v16" />
        </svg>
      </button>
      <div class="pdf-title" :title="card ? card.path : ''">{{ card?.title ?? "PDF" }}</div>
      <template v-if="numPages > 0">
        <button
          type="button"
          class="pdf-tool"
          :disabled="currentPage <= 1"
          :aria-label="t.previousPage"
          :title="t.previousPage"
          @click="jumpTo(currentPage - 1)"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 15l6-6 6 6" />
          </svg>
        </button>
        <input
          class="pdf-page-input"
          type="text"
          inputmode="numeric"
          :value="editingPage ? pageDraft : String(currentPage)"
          :aria-label="t.pageNumber"
          :title="t.pageNumber"
          @focus="onPageFocus"
          @input="onPageInput"
          @keydown="onPageKeydown"
          @blur="commitPage"
        />
        <span class="pdf-count">/ {{ numPages }}</span>
        <button
          type="button"
          class="pdf-tool"
          :disabled="currentPage >= numPages"
          :aria-label="t.nextPage"
          :title="t.nextPage"
          @click="jumpTo(currentPage + 1)"
        >
          <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
            <path d="M6 9l6 6 6-6" />
          </svg>
        </button>
        <span class="pdf-divider" aria-hidden="true" />
      </template>
      <button
        type="button"
        class="pdf-tool"
        :disabled="status !== 'ready' || scale <= MIN_SCALE"
        :aria-label="t.zoomOut"
        :title="t.zoomOut"
        @click="zoomBy(1 / ZOOM_STEP)"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M5 12h14" />
        </svg>
      </button>
      <button
        type="button"
        class="pdf-tool"
        :disabled="status !== 'ready' || scale >= MAX_SCALE"
        :aria-label="t.zoomIn"
        :title="t.zoomIn"
        @click="zoomBy(ZOOM_STEP)"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
          <path d="M12 5v14M5 12h14" />
        </svg>
      </button>
      <button
        type="button"
        class="pdf-tool"
        :disabled="status !== 'ready'"
        :aria-pressed="fit"
        :aria-label="t.fitWidth"
        :title="t.fitWidth"
        @click="fitWidth"
      >
        <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
          <path d="M3 12h18M7 8l-4 4 4 4M17 8l4 4-4 4" />
        </svg>
      </button>
    </div>

    <div class="pdf-body">
      <nav v-if="showThumbs && numPages > 0" ref="thumbsEl" class="pdf-thumbs" :aria-label="t.thumbnails">
        <button
          v-for="(size, index) in pageSizes"
          :key="index"
          :ref="thumbEls.ref(index)"
          type="button"
          class="pdf-thumb"
          :data-index="index"
          :aria-current="currentPage === index + 1 ? 'page' : undefined"
          @click="jumpTo(index + 1)"
        >
          <span class="pdf-thumb-paper" :style="{ width: px(THUMB_WIDTH), height: px(size.height * thumbScale(index)) }">
            <canvas :ref="thumbCanvases.ref(index)" />
          </span>
          <span class="pdf-thumb-number">{{ index + 1 }}</span>
        </button>
      </nav>

      <div
        ref="scroller"
        class="pdf-scroller"
        @scroll.passive="updateCurrentPage"
        @pointerdown="onScrollerPointerDown"
        @mousedown="onScrollerMouseDown"
      >
        <p v-if="status === 'loading'" class="pdf-status">{{ t.loading }}</p>
        <p v-else-if="status === 'error'" class="pdf-status pdf-error" role="alert">{{ t[failure] }}</p>
        <PdfPage
          v-for="(size, index) in pageSizes"
          :key="index"
          :ref="pageViews.ref(index)"
          :index="index"
          :width="size.width * scale"
          :height="size.height * scale"
          :scale="scale"
          :marks="marksByPage.get(index + 1) ?? NO_MARKS"
          :drawing="drawing?.page === index + 1 ? drawing : null"
          :note-open="note?.page === index + 1"
        >
          <!-- Reads nothing of the loop, so typing redraws only the page the box is on. -->
          <div class="pdf-note" :style="noteStyle">
            <textarea
              :ref="setNoteBox"
              v-model="noteText"
              rows="1"
              :aria-label="t.comment"
              :placeholder="t.commentOnSelection"
              @input="growNoteBox"
              @keydown="onNoteKeydown"
              @copy="onNoteCopy"
            />
            <button type="button" class="pdf-note-close" :aria-label="t.close" :title="t.close" @click="closeNote">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" aria-hidden="true">
                <path d="M6 6l12 12M18 6L6 18" />
              </svg>
            </button>
            <button type="button" class="pdf-send" :disabled="!canSendNote" :aria-label="t.send" :title="t.send" @click="sendNote">
              <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                <path d="M12 19V5M5 12l7-7 7 7" />
              </svg>
            </button>
          </div>
        </PdfPage>
      </div>
    </div>
  </div>
</template>

<style scoped>
/* Colors come from the host's theme tokens (MulmoTerminal sets them on <html>, and custom properties
   reach into the card's shadow root). The fallbacks are MulmoTerminal's light theme, for hosts
   without the tokens. The pages themselves stay white: they are paper. */
.pdf-card {
  display: flex;
  flex-direction: column;
  /* The height of the Canvas, as MulmoTerminal measures it and gives its own cards, which fill it:
     it is set on the Canvas, and custom properties reach into the card's shadow root. MulmoTerminal
     gives an installed plugin no height of its own. A host without it leaves the card to the body's. */
  height: var(--canvas-card-h, auto);
  font: 14px/1.4 system-ui, -apple-system, "Segoe UI", sans-serif;
  color: var(--text, #1b2430);
  background: var(--bg-panel, #ffffff);
}
.pdf-toolbar {
  display: flex;
  align-items: center;
  gap: 2px;
  padding: 6px 8px;
  border-bottom: 1px solid var(--border, #d4dbe8);
}
.pdf-title {
  flex: 1;
  min-width: 0;
  margin: 0 6px;
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
  font-weight: 600;
}
.pdf-tool {
  display: grid;
  flex: none;
  place-items: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 6px;
  background: transparent;
  color: var(--text-secondary, #38445a);
  cursor: pointer;
}
.pdf-tool:hover:not(:disabled) {
  background: var(--bg-hover, #e2e9f6);
}
.pdf-tool[aria-pressed="true"] {
  background: var(--bg-selected, #d6e4fb);
  color: var(--accent, #2563eb);
}
.pdf-tool:disabled {
  opacity: 0.4;
  cursor: default;
}
.pdf-page-input {
  box-sizing: border-box;
  width: 3.2em;
  height: 26px;
  padding: 0 4px;
  border: 1px solid var(--border, #d4dbe8);
  border-radius: 6px;
  background: var(--bg-input, #ffffff);
  color: inherit;
  font: inherit;
  font-variant-numeric: tabular-nums;
  text-align: center;
}
.pdf-page-input:focus {
  outline: 2px solid var(--accent, #2563eb);
  outline-offset: -1px;
}
.pdf-count {
  margin: 0 4px 0 6px;
  color: var(--text-muted, #5d6b82);
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}
.pdf-divider {
  flex: none;
  width: 1px;
  height: 18px;
  margin: 0 6px;
  background: var(--border, #d4dbe8);
}

.pdf-body {
  display: flex;
  /* Fills a card that has a height under the toolbar; in one that has none, it is this tall. */
  flex: 1 1 min(75vh, 1000px);
  min-height: 0;
}
.pdf-thumbs {
  position: relative;
  display: flex;
  flex: none;
  flex-direction: column;
  align-items: center;
  gap: 10px;
  width: 116px;
  padding: var(--gap) 0;
  overflow-y: auto;
  border-right: 1px solid var(--border, #d4dbe8);
  background: var(--bg-subtle, #eef2fa);
  box-sizing: border-box;
}
.pdf-thumb {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  padding: 0;
  border: 0;
  background: transparent;
  color: var(--text-muted, #5d6b82);
  font: inherit;
  font-size: 12px;
  cursor: pointer;
}
.pdf-thumb-paper {
  display: block;
  background: #ffffff;
  outline: 1px solid var(--border, #d4dbe8);
}
.pdf-thumb:hover .pdf-thumb-paper {
  outline: 2px solid var(--bg-selected-hover, #c3d6f7);
}
.pdf-thumb[aria-current="page"] .pdf-thumb-paper {
  outline: 3px solid var(--accent, #2563eb);
}
.pdf-thumb[aria-current="page"] {
  color: var(--accent, #2563eb);
  font-weight: 600;
}
.pdf-thumb canvas {
  display: block;
  width: 100%;
  height: 100%;
}
.pdf-scroller {
  position: relative;
  flex: 1;
  min-width: 0;
  overflow: auto;
  /* Room kept for a scrollbar that comes and goes, so fitting the width does not flip between two widths. */
  scrollbar-gutter: stable;
  background: var(--bg-deep, #e8edf6);
  box-sizing: border-box;
}
.pdf-status {
  margin: 0;
  padding: 2rem 1rem;
  text-align: center;
  color: var(--text-muted, #5d6b82);
}
.pdf-error {
  color: var(--err-text, #c0392b);
}

/* The comment box, beside what it is on (the slot of the page it is on). */
.pdf-note {
  position: absolute;
  z-index: 3;
  display: flex;
  align-items: flex-end;
  gap: 2px;
  padding: 4px;
  border: 1px solid var(--border, #d4dbe8);
  border-radius: 12px;
  background: var(--bg-panel, #ffffff);
  color: var(--text, #1b2430);
  box-shadow: 0 6px 20px rgba(0, 0, 0, 0.22);
  box-sizing: border-box;
}
.pdf-note:focus-within {
  border-color: var(--accent, #2563eb);
}
/* One line of text and the two buttons are the same 28px tall, so they line up; as the text
   grows, the buttons stay at the bottom. */
.pdf-note textarea {
  flex: 1;
  min-width: 0;
  box-sizing: border-box;
  height: 28px;
  /* How far the box grows with what is typed (growNoteBox); past it, it scrolls. */
  max-height: 160px;
  padding: 4px 6px;
  border: 0;
  outline: none;
  background: transparent;
  color: inherit;
  font: inherit;
  line-height: 20px;
  resize: none;
}
.pdf-note textarea::placeholder {
  color: var(--text-dim, #8492a8);
}
.pdf-note-close,
.pdf-send {
  display: grid;
  flex: none;
  place-items: center;
  width: 28px;
  height: 28px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  cursor: pointer;
}
.pdf-note-close {
  background: transparent;
  color: var(--text-muted, #5d6b82);
}
.pdf-note-close:hover {
  background: var(--bg-hover, #e2e9f6);
}
.pdf-send {
  background: var(--accent-bg, #2563eb);
  color: var(--on-accent, #ffffff);
}
.pdf-send:hover:not(:disabled) {
  background: var(--accent-bg-hover, #1d4ed8);
}
.pdf-send:disabled {
  background: var(--bg-hover, #e2e9f6);
  color: var(--text-dim, #8492a8);
  cursor: default;
}
</style>
