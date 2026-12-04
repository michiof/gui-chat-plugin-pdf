// The text inside a box the user drew on a page, so a comment on the box says what it is about.
// A scanned page has no text; then the answer is "".

import type { PDFPageProxy } from "pdfjs-dist";
import type { Area } from "./comment";

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
  text: string;
}

type Matrix = [number, number, number, number, number, number];

function toMatrix(values: readonly number[]): Matrix {
  const [a = 1, b = 0, c = 0, d = 1, e = 0, f = 0] = values;
  return [a, b, c, d, e, f];
}

/** m × n, as PDF.js's Util.transform. */
function multiply(m: Matrix, n: Matrix): Matrix {
  return [
    m[0] * n[0] + m[2] * n[1],
    m[1] * n[0] + m[3] * n[1],
    m[0] * n[2] + m[2] * n[3],
    m[1] * n[2] + m[3] * n[3],
    m[0] * n[4] + m[2] * n[5] + m[4],
    m[1] * n[4] + m[3] * n[5] + m[5],
  ];
}

/** The page's text runs where the page shows them — turned by its /Rotate — in points from the
 *  top left of the page as shown. */
async function textBoxes(page: PDFPageProxy): Promise<{ boxes: Box[]; width: number; height: number }> {
  const viewport = page.getViewport({ scale: 1 });
  const toShown = toMatrix(viewport.transform);
  const content = await page.getTextContent();
  const boxes: Box[] = [];
  for (const item of content.items) {
    if (!("str" in item) || item.str === "") continue;
    // The run's text matrix as shown: (e, f) is the start of its baseline, (a, b) the way the text
    // runs, (c, d) the way up, as long as the font is tall.
    const [a, b, c, d, e, f] = multiply(toShown, toMatrix(item.transform));
    const run = Math.hypot(a, b) || 1;
    const dx = (a / run) * item.width;
    const dy = (b / run) * item.width;
    const xs = [e, e + dx, e + c, e + dx + c];
    const ys = [f, f + dy, f + d, f + dy + d];
    boxes.push({ left: Math.min(...xs), right: Math.max(...xs), top: Math.min(...ys), bottom: Math.max(...ys), text: item.str });
  }
  return { boxes, width: viewport.width, height: viewport.height };
}

/** The text whose runs sit inside `area`, line by line from the top. */
export async function textInArea(page: PDFPageProxy, area: Area): Promise<string> {
  const { boxes, width, height } = await textBoxes(page);
  const left = area.x * width;
  const right = (area.x + area.w) * width;
  const top = area.y * height;
  const bottom = (area.y + area.h) * height;
  const inside = boxes
    .filter((box) => {
      const cx = (box.left + box.right) / 2;
      const cy = (box.top + box.bottom) / 2;
      return cx >= left && cx <= right && cy >= top && cy <= bottom;
    })
    .sort((a, b) => a.bottom - b.bottom);
  // Runs whose baselines are within half a line of each other make one line, read left to right.
  const lines: Box[][] = [];
  for (const box of inside) {
    const line = lines[lines.length - 1];
    const first = line?.[0];
    if (line && first && Math.abs(box.bottom - first.bottom) < (first.bottom - first.top) / 2) line.push(box);
    else lines.push([box]);
  }
  return lines
    .map((line) => line.sort((a, b) => a.left - b.left).map((box) => box.text).join(""))
    .join(" ")
    .replace(/\s+/g, " ")
    .trim();
}
