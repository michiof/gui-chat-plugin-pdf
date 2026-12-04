// What a comment is on, and how it is put to the agent. Pure — no DOM, no PDF.js — so the message
// the agent reads, which is this plugin's output, is tested on its own (test/comment.test.ts).

/** Part of a page, as fractions of its width and height from the top left. */
export interface Area {
  x: number;
  y: number;
  w: number;
  h: number;
}

/** Part of a page, on its 1-based page. */
export interface Mark extends Area {
  page: number;
}

/** A mark as the page shows it: a fill over selected text, or the outline of a drawn box. */
export interface Highlight extends Area {
  kind: "text" | "area";
}

/** A box being drawn, from where the drag started to where the pointer is, as fractions of its page. */
export interface Corners {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
}

/** What a comment is on: selected text (one mark per line it covers), or one box drawn on a page. */
export type Selected = { kind: "text"; quote: string; marks: Mark[] } | { kind: "area"; mark: Mark };

/** Where a comment's box goes: on `page`, from `x` across, below `bottom` (or above `top`). */
export interface NoteAnchor {
  page: number;
  x: number;
  top: number;
  bottom: number;
}

/** A box on the screen, in pixels. */
export interface Rect {
  left: number;
  top: number;
  width: number;
  height: number;
}

/** The longest text quoted to the agent, so one comment cannot carry a whole document. */
export const MAX_QUOTE_CHARS = 500;

export function marksOf(selected: Selected): Mark[] {
  return selected.kind === "text" ? selected.marks : [selected.mark];
}

export function cornersToArea(box: Corners): Area {
  return { x: Math.min(box.x0, box.x1), y: Math.min(box.y0, box.y1), w: Math.abs(box.x1 - box.x0), h: Math.abs(box.y1 - box.y0) };
}

/** The selected text's boxes on the screen, as marks on the pages under their middles (`frames[i]`
 *  is page i+1 on the screen). Boxes under a pixel, and boxes on no page, are left out. */
export function marksFromRects(rects: Iterable<Rect>, frames: readonly (Rect | null)[], max: number): Mark[] {
  const marks: Mark[] = [];
  for (const rect of rects) {
    if (rect.width < 1 || rect.height < 1) continue;
    const cx = rect.left + rect.width / 2;
    const cy = rect.top + rect.height / 2;
    const index = frames.findIndex(
      (frame) => frame !== null && cx >= frame.left && cx <= frame.left + frame.width && cy >= frame.top && cy <= frame.top + frame.height,
    );
    const frame = frames[index];
    if (!frame) continue;
    marks.push({
      page: index + 1,
      x: (rect.left - frame.left) / frame.width,
      y: (rect.top - frame.top) / frame.height,
      w: rect.width / frame.width,
      h: rect.height / frame.height,
    });
    if (marks.length >= max) break;
  }
  return marks;
}

/** The comment box goes by what it is on, on the page where that ends. */
export function anchorOf(selected: Selected): NoteAnchor | null {
  const marks = marksOf(selected);
  const last = marks[marks.length - 1];
  if (!last) return null;
  const onPage = marks.filter((mark) => mark.page === last.page);
  return {
    page: last.page,
    x: Math.min(...onPage.map((mark) => mark.x)),
    top: Math.min(...onPage.map((mark) => mark.y)),
    bottom: Math.max(...onPage.map((mark) => mark.y + mark.h)),
  };
}

function clip(text: string): string {
  return text.length > MAX_QUOTE_CHARS ? `${text.slice(0, MAX_QUOTE_CHARS)}…` : text;
}

/** Selected text, in words for the agent: the page (or pages) and the text. */
export function describeText(selected: { quote: string; marks: readonly Mark[] }, totalPages: number): string {
  const pages = [...new Set(selected.marks.map((mark) => mark.page))].sort((a, b) => a - b);
  const first = pages[0] ?? 1;
  const last = pages[pages.length - 1] ?? first;
  const span = first === last ? `page ${first}` : `pages ${first}–${last}`;
  return `${span} of ${totalPages}, on the text "${clip(selected.quote)}"`;
}

/** A drawn box, in words for the agent: where it is on its page, and the text inside it ("" if none). */
export function describeArea(mark: Mark, totalPages: number, text: string): string {
  const percent = (value: number) => Math.round(value * 100);
  const where =
    `page ${mark.page} of ${totalPages}, on the box drawn from about ${percent(mark.x)}% to ${percent(mark.x + mark.w)}% from the left ` +
    `and ${percent(mark.y)}% to ${percent(mark.y + mark.h)}% from the top`;
  return text === "" ? where : `${where}, around the text "${clip(text)}"`;
}

/** The message the agent gets: the comment, then which PDF and what in it. */
export function commentMessage(comment: string, where: string, about: string): string {
  return `${comment}\n\n(Comment on ${where}, ${about}.)`;
}
