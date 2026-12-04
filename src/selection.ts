// The user's text selection inside the card. The card lives in a shadow root, where the document's
// selection does not show the nodes it spans: getComposedRanges does (current Chrome, Safari and
// Firefox), and Chrome's older ShadowRoot.getSelection covers the browsers before it.

type ComposedRanges = (...args: unknown[]) => StaticRange[];

function composedRange(selection: Selection, shadow: ShadowRoot): Range | null {
  const composed = (selection as unknown as { getComposedRanges?: ComposedRanges }).getComposedRanges;
  if (typeof composed === "function") {
    let ranges: StaticRange[];
    try {
      ranges = composed.call(selection, { shadowRoots: [shadow] });
    } catch {
      // The first versions took the shadow roots as plain arguments.
      ranges = composed.call(selection, shadow);
    }
    const found = ranges[0];
    if (!found || found.collapsed) return null;
    const range = document.createRange();
    range.setStart(found.startContainer, found.startOffset);
    range.setEnd(found.endContainer, found.endOffset);
    return range;
  }
  const legacy = (shadow as unknown as { getSelection?: () => Selection | null }).getSelection?.();
  return legacy && legacy.rangeCount > 0 && !legacy.isCollapsed ? legacy.getRangeAt(0) : null;
}

/** The selected range, when there is one and it lies inside `within`. */
export function selectedRange(within: Node): Range | null {
  const selection = document.getSelection();
  if (!selection) return null;
  const shadow = within.getRootNode();
  const range =
    shadow instanceof ShadowRoot
      ? composedRange(selection, shadow)
      : selection.rangeCount > 0 && !selection.isCollapsed
        ? selection.getRangeAt(0)
        : null;
  return range && within.contains(range.commonAncestorContainer) ? range : null;
}

/** The selected text on one line: PDF.js ends each line with a <br>, which plain toString drops. */
export function rangeText(range: Range): string {
  const copy = range.cloneContents();
  for (const br of copy.querySelectorAll("br")) br.replaceWith("\n");
  return (copy.textContent ?? "").replace(/\s+/g, " ").trim();
}

/** The boxes of the selected text itself (not of the elements around it), in viewport pixels. */
export function textRects(range: Range): DOMRect[] {
  const root = range.commonAncestorContainer;
  if (root.nodeType === Node.TEXT_NODE) return [...range.getClientRects()];
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  const rects: DOMRect[] = [];
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (!range.intersectsNode(node)) continue;
    const part = document.createRange();
    part.selectNodeContents(node);
    if (node === range.startContainer) part.setStart(node, range.startOffset);
    if (node === range.endContainer) part.setEnd(node, range.endOffset);
    rects.push(...part.getClientRects());
  }
  return rects;
}
