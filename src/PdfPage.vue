<script setup lang="ts">
// One page of the card: its picture, its selectable text, what the open comment is on, and — in the
// slot — the comment box when the comment is on this page. A component of its own so that typing a
// comment, or drawing a box, redraws this page and not every page of the document.
import { computed, ref } from "vue";
import { cornersToArea, type Area, type Corners, type Highlight } from "./comment";

const props = defineProps<{
  index: number;
  /** The page's size on the screen, in CSS pixels. */
  width: number;
  height: number;
  scale: number;
  /** What the open comment is on, on this page. */
  marks: readonly Highlight[];
  /** The box being drawn, when it is on this page. */
  drawing: Corners | null;
  noteOpen: boolean;
}>();

const el = ref<HTMLElement | null>(null);
const canvas = ref<HTMLCanvasElement | null>(null);
const text = ref<HTMLElement | null>(null);
defineExpose({ el, canvas, text });

const drawn = computed(() => (props.drawing ? cornersToArea(props.drawing) : null));

function boxStyle(area: Area): Record<string, string> {
  return { left: `${area.x * 100}%`, top: `${area.y * 100}%`, width: `${area.w * 100}%`, height: `${area.h * 100}%` };
}
</script>

<template>
  <div
    ref="el"
    class="pdf-page"
    :data-index="index"
    :style="{ width: `${Math.round(width)}px`, height: `${Math.round(height)}px`, '--total-scale-factor': String(scale) }"
  >
    <canvas ref="canvas" />
    <div ref="text" class="pdf-text" />
    <span
      v-for="(mark, m) in marks"
      :key="m"
      :class="mark.kind === 'area' ? 'pdf-area' : 'pdf-mark'"
      :style="boxStyle(mark)"
      aria-hidden="true"
    />
    <span v-if="drawn" class="pdf-area" :style="boxStyle(drawn)" aria-hidden="true" />
    <slot v-if="noteOpen" />
  </div>
</template>

<style scoped>
.pdf-page {
  --scale-round-x: 1px;
  --scale-round-y: 1px;
  position: relative;
  margin: 0 auto var(--page-gap, 4px);
  background: #ffffff;
}
.pdf-page:last-child {
  margin-bottom: 0;
}
.pdf-page > canvas {
  display: block;
  width: 100%;
  height: 100%;
}
/* Selected text: a fill over each line. */
.pdf-mark {
  position: absolute;
  z-index: 1;
  background: color-mix(in srgb, var(--accent, #2563eb) 28%, transparent);
  mix-blend-mode: multiply;
  pointer-events: none;
}
/* A drawn box: its outline. */
.pdf-area {
  position: absolute;
  z-index: 1;
  border: 2px dashed var(--accent, #2563eb);
  background: color-mix(in srgb, var(--accent, #2563eb) 10%, transparent);
  box-sizing: border-box;
  pointer-events: none;
}
</style>

<style>
/* PDF.js's text layer: the page's text as transparent spans over the drawn page, so it can be
   selected. Not scoped, because PDF.js creates the spans; the card's shadow root keeps it in. These
   are the rules of pdfjs-dist/web/pdf_viewer.css that the layer needs, written out flat. */
.pdf-text {
  --min-font-size: 1;
  --text-scale-factor: calc(var(--total-scale-factor) * var(--min-font-size));
  --min-font-size-inv: calc(1 / var(--min-font-size));
  position: absolute;
  inset: 0;
  z-index: 0;
  overflow: clip;
  opacity: 1;
  line-height: 1;
  text-align: initial;
  letter-spacing: normal;
  word-spacing: normal;
  -webkit-text-size-adjust: none;
  text-size-adjust: none;
  forced-color-adjust: none;
  transform-origin: 0 0;
  caret-color: CanvasText;
  /* Off the text, a drag draws a box. */
  cursor: crosshair;
}
/* PDF.js lays a rotated page's text out as the page was before its /Rotate, at that size, and
   leaves turning it into place to these rules. */
.pdf-text[data-main-rotation="90"] {
  transform: rotate(90deg) translateY(-100%);
}
.pdf-text[data-main-rotation="180"] {
  transform: rotate(180deg) translate(-100%, -100%);
}
.pdf-text[data-main-rotation="270"] {
  transform: rotate(270deg) translateX(-100%);
}
.pdf-text span,
.pdf-text br {
  position: absolute;
  color: transparent;
  white-space: pre;
  cursor: text;
  transform-origin: 0% 0%;
  -webkit-user-select: text;
  user-select: text;
}
.pdf-text > :not(.markedContent),
.pdf-text .markedContent span:not(.markedContent) {
  --font-height: 0;
  --scale-x: 1;
  --rotate: 0deg;
  z-index: 1;
  font-size: calc(var(--text-scale-factor) * var(--font-height));
  transform: rotate(var(--rotate)) scaleX(var(--scale-x)) scale(var(--min-font-size-inv));
}
.pdf-text .markedContent {
  display: contents;
}
.pdf-text span[role="img"] {
  -webkit-user-select: none;
  user-select: none;
  cursor: default;
}
.pdf-text ::selection {
  background: color-mix(in srgb, var(--accent, #2563eb) 30%, transparent);
  color: transparent;
}
.pdf-text br::selection {
  background: transparent;
}
.pdf-text .endOfContent {
  position: absolute;
  inset: 100% 0 0;
  z-index: 0;
  display: block;
  cursor: default;
  -webkit-user-select: none;
  user-select: none;
}
.pdf-text.selecting .endOfContent {
  top: 0;
}
</style>
