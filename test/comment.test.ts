// The message a comment sends to the agent is this plugin's output: these pin its wording.
import { describe, expect, it } from "vitest";
import { anchorOf, commentMessage, describeArea, describeText, marksFromRects, MAX_QUOTE_CHARS } from "../src/comment";

describe("the message the agent gets", () => {
  it("is the comment, then which PDF and what in it", () => {
    expect(commentMessage("Make this shorter.", "artifacts/pdf/a.pdf", 'page 1 of 5, on the text "x"')).toBe(
      'Make this shorter.\n\n(Comment on artifacts/pdf/a.pdf, page 1 of 5, on the text "x".)',
    );
  });

  it("names the page of selected text, and the text", () => {
    const marks = [{ page: 2, x: 0, y: 0, w: 0.5, h: 0.25 }];
    expect(describeText({ quote: "これは presentPdf", marks }, 5)).toBe('page 2 of 5, on the text "これは presentPdf"');
  });

  it("names the pages a selection runs across", () => {
    const marks = [3, 2, 3].map((page) => ({ page, x: 0, y: 0, w: 0.5, h: 0.25 }));
    expect(describeText({ quote: "a b", marks }, 5)).toBe('pages 2–3 of 5, on the text "a b"');
  });

  it("cuts a long quote", () => {
    const quote = "x".repeat(MAX_QUOTE_CHARS + 20);
    const marks = [{ page: 1, x: 0, y: 0, w: 1, h: 1 }];
    expect(describeText({ quote, marks }, 1)).toBe(`page 1 of 1, on the text "${"x".repeat(MAX_QUOTE_CHARS)}…"`);
  });

  it("names a drawn box by where it is on the page, and the text inside it", () => {
    const mark = { page: 1, x: 0.074, y: 0.205, w: 0.856, h: 0.085 };
    expect(describeArea(mark, 5, "Item Value Note")).toBe(
      'page 1 of 5, on the box drawn from about 7% to 93% from the left and 21% to 29% from the top, around the text "Item Value Note"',
    );
  });

  it("leaves the text out for a box with none in it (a scan, a figure)", () => {
    const mark = { page: 4, x: 0.5, y: 0.5, w: 0.25, h: 0.25 };
    expect(describeArea(mark, 4, "")).toBe("page 4 of 4, on the box drawn from about 50% to 75% from the left and 50% to 75% from the top");
  });
});

describe("the selection's boxes as marks", () => {
  // Two pages, one under the other, with a 10 px gap.
  const frames = [
    { left: 0, top: 0, width: 100, height: 200 },
    { left: 0, top: 210, width: 100, height: 200 },
  ];

  it("puts each box on the page under its middle, as fractions of that page", () => {
    expect(marksFromRects([{ left: 25, top: 260, width: 50, height: 50 }], frames, 10)).toEqual([
      { page: 2, x: 0.25, y: 0.25, w: 0.5, h: 0.25 },
    ]);
  });

  it("leaves out boxes under a pixel and boxes on no page", () => {
    const rects = [
      { left: 10, top: 10, width: 0.5, height: 10 },
      { left: 10, top: 201, width: 10, height: 8 },
    ];
    expect(marksFromRects(rects, frames, 10)).toEqual([]);
  });

  it("keeps at most `max`", () => {
    const rects = Array.from({ length: 5 }, () => ({ left: 0, top: 0, width: 50, height: 50 }));
    expect(marksFromRects(rects, frames, 3)).toHaveLength(3);
  });
});

describe("where the comment box goes", () => {
  it("goes by the part of the selection on the page where it ends", () => {
    const marks = [
      { page: 1, x: 0.5, y: 0.75, w: 0.25, h: 0.125 },
      { page: 2, x: 0.25, y: 0.125, w: 0.5, h: 0.125 },
      { page: 2, x: 0.125, y: 0.25, w: 0.25, h: 0.125 },
    ];
    expect(anchorOf({ kind: "text", quote: "x", marks })).toEqual({ page: 2, x: 0.125, top: 0.125, bottom: 0.375 });
  });

  it("goes by a drawn box", () => {
    expect(anchorOf({ kind: "area", mark: { page: 3, x: 0.5, y: 0.25, w: 0.25, h: 0.5 } })).toEqual({ page: 3, x: 0.5, top: 0.25, bottom: 0.75 });
  });

  it("has nowhere to go without a mark", () => {
    expect(anchorOf({ kind: "text", quote: "x", marks: [] })).toBeNull();
  });
});
