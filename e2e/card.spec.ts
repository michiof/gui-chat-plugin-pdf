// The card in a real browser, on the demo page: what the unit tests cannot see. Selecting text and
// drawing a box, the messages they send, what redraws while typing and drawing, a touch the browser
// takes over, zooming, the card's height and the room around the pages, and a page with /Rotate.
// The message's wording is tested in test/ too.
import { readFileSync } from "node:fs";
import { expect, test, type Locator, type Page } from "@playwright/test";

/** demo/sample.pdf with its first page turned by /Rotate 90
 *  (`qpdf --deterministic-id --rotate=+90:1 demo/sample.pdf e2e/fixtures/rotated.pdf`). */
const ROTATED = readFileSync(new URL("./fixtures/rotated.pdf", import.meta.url));

/** Console lines that are not the card's: PDF.js on the sample's fonts, Vue's dev build, and the
 *  zoom check's own pixel reads. */
const NOT_THE_CARD = /TT: undefined function|Feature flags|willReadFrequently/;

type Point = [number, number];

interface Card {
  page: Page;
  card: Locator;
  first: Locator;
  logs: string[];
}

async function openCard(page: Page, { rotated = false } = {}): Promise<Card> {
  const logs: string[] = [];
  page.on("console", (message) => {
    if ((message.type() === "warning" || message.type() === "error") && !NOT_THE_CARD.test(message.text())) {
      logs.push(`[${message.type()}] ${message.text()}`);
    }
  });
  page.on("pageerror", (error) => logs.push(`[pageerror] ${error.message}`));
  if (rotated) {
    // Only the PDF itself: `sample.pdf?url` is the demo's module that names it.
    await page.route(
      (url) => url.pathname.endsWith("/sample.pdf") && url.search === "",
      (route) => route.fulfill({ body: ROTATED, contentType: "application/pdf" }),
    );
  }
  await page.goto("/");
  const card = page.locator("#card");
  const first = card.locator(".pdf-page").first();
  await first.locator(".pdf-text span").first().waitFor();
  return { page, card, first, logs };
}

async function boxOf(locator: Locator) {
  const box = await locator.boundingBox();
  if (!box) throw new Error("not on the screen");
  return box;
}

const sent = (page: Page) => page.$$eval("#sent .sent", (items) => items.map((item) => item.textContent ?? ""));

async function drag(page: Page, from: Point, to: Point, steps = 12) {
  await page.mouse.move(...from);
  await page.mouse.down();
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / steps, from[1] + ((to[1] - from[1]) * i) / steps);
  }
  await page.mouse.up();
}

/** Selects "これは … PDF" on the first page by dragging across it. */
async function selectFirstLine({ page, first }: Card) {
  const spans = first.locator(".pdf-text span");
  const a = await boxOf(spans.filter({ hasText: /^これは$/ }).first());
  const b = await boxOf(spans.filter({ hasText: /^PDF$/ }).first());
  await drag(page, [a.x + 1, a.y + a.height / 2], [b.x + b.width - 1, b.y + b.height / 2]);
}

/** Writes in the box that opened on a selection, once it has the focus, and sends it. */
async function send({ page, card }: Card, text: string) {
  await expect(card.locator(".pdf-note textarea")).toBeFocused();
  await page.keyboard.type(text);
  await page.keyboard.press("Enter");
}

/** Counts, from now on, the renders of the card and of each page component. Reads Vue's dev build
 *  internals, which the demo page (a Vite dev server) has. */
async function countRenders(page: Page) {
  await page.evaluate(() => {
    type Instance = { render: (...args: unknown[]) => unknown; parent: Instance };
    const root = document.querySelector("#card")?.shadowRoot;
    if (!root) throw new Error("no card");
    const pages = [...root.querySelectorAll(".pdf-page")].map((el) => (el as unknown as { __vueParentComponent: Instance }).__vueParentComponent);
    const view = pages[0]?.parent;
    if (!view) throw new Error("no page");
    const counts = { view: 0, pages: pages.map(() => 0) };
    (window as unknown as { __renders: typeof counts }).__renders = counts;
    const wrap = (instance: Instance, bump: () => void) => {
      const render = instance.render;
      instance.render = function (this: unknown, ...args: unknown[]) {
        bump();
        return render.apply(this, args);
      };
    };
    wrap(view, () => counts.view++);
    pages.forEach((instance, i) => wrap(instance, () => (counts.pages[i] = (counts.pages[i] ?? 0) + 1)));
  });
}

const renders = (page: Page) => page.evaluate(() => (window as unknown as { __renders: { view: number; pages: number[] } }).__renders);

test.describe("the card on the demo page", () => {
  let card: Card;

  test.beforeEach(async ({ page }) => {
    card = await openCard(page);
  });

  test.afterEach(() => {
    expect(card.logs, "warnings or errors on the page").toEqual([]);
  });

  test("the card is as tall as the host's --canvas-card-h, and follows it; without it, the body is min(75vh, 1000px)", async ({ page }) => {
    const pdfCard = card.card.locator(".pdf-card");
    const body = card.card.locator(".pdf-body");
    const setHeight = (value: string | null) =>
      page.evaluate((height) => {
        const host = document.getElementById("card");
        if (height === null) host?.style.removeProperty("--canvas-card-h");
        else host?.style.setProperty("--canvas-card-h", height);
      }, value);
    const fillsCard = async () => {
      const [outer, inner] = [await boxOf(pdfCard), await boxOf(body)];
      return Math.abs(outer.y + outer.height - (inner.y + inner.height));
    };

    expect((await boxOf(pdfCard)).height).toBeCloseTo(643, 0);
    expect(await fillsCard()).toBeLessThan(0.5);
    // MulmoTerminal writes a new height when the Canvas is resized.
    await setHeight("500px");
    await expect.poll(async () => (await boxOf(pdfCard)).height).toBeCloseTo(500, 0);
    expect(await fillsCard()).toBeLessThan(0.5);
    // A host that sets no height.
    await setHeight(null);
    const viewport = page.viewportSize();
    if (!viewport) throw new Error("no viewport");
    await expect.poll(async () => (await boxOf(body)).height).toBeCloseTo(Math.min(viewport.height * 0.75, 1000), 0);
  });

  test("fitted to the width, a page takes the whole width, with no room above it and 4px to the next", async () => {
    const scroller = card.card.locator(".pdf-scroller");
    const area = await scroller.evaluate((el) => {
      const rect = el.getBoundingClientRect();
      return { x: rect.x, y: rect.y, width: el.clientWidth };
    });
    const [first, second] = [await boxOf(card.first), await boxOf(card.card.locator(".pdf-page").nth(1))];
    expect(Math.abs(first.x - area.x)).toBeLessThan(1);
    expect(Math.abs(first.width - area.width)).toBeLessThan(1);
    expect(Math.abs(first.y - area.y)).toBeLessThan(1);
    expect(second.y - (first.y + first.height)).toBeCloseTo(4, 0);
  });

  test("a plain click on a page opens nothing", async ({ page }) => {
    const paper = await boxOf(card.first);
    await page.mouse.click(paper.x + paper.width * 0.5, paper.y + paper.height * 0.9);
    await expect(card.card.locator(".pdf-note")).toHaveCount(0);
  });

  test("selecting text opens the box, focused; typing redraws only that page; Enter sends", async ({ page }) => {
    await selectFirstLine(card);
    await expect(card.card.locator(".pdf-note")).toHaveCount(1);
    await expect(card.card.locator(".pdf-note textarea")).toBeFocused();
    await expect(card.first.locator(".pdf-mark").first()).toBeVisible();

    await countRenders(page);
    await page.keyboard.type("Shorter", { delay: 20 });
    const typing = await renders(page);
    expect(typing.view, "renders of the card").toBe(0);
    expect(typing.pages[0], "renders of the page with the box").toBeGreaterThan(0);
    expect(typing.pages.slice(1), "renders of the other pages").toEqual(typing.pages.slice(1).map(() => 0));

    await page.keyboard.type(", please.");
    await page.keyboard.press("Enter");
    await expect.poll(() => sent(page)).toEqual([
      'Shorter, please.\n\n(Comment on artifacts/pdf/sample.pdf, page 1 of 5, on the text "これは presentPdf を試すためのダミーの PDF".)',
    ]);
    await expect(card.card.locator(".pdf-note")).toHaveCount(0);
  });

  test("drawing a box redraws only its page; the message carries the text inside; messages stack", async ({ page }) => {
    await selectFirstLine(card);
    await send(card, "First.");
    await expect.poll(async () => (await sent(page)).length).toBe(1);

    const spans = card.first.locator(".pdf-text span");
    const paper = await boxOf(card.first);
    const item = await boxOf(spans.filter({ hasText: /^Item$/ }).first());
    const dash = await boxOf(spans.filter({ hasText: /^—$/ }).last());
    const from: Point = [paper.x + paper.width * 0.07, item.y - 14];
    const to: Point = [paper.x + paper.width * 0.93, dash.y + dash.height + 14];

    await countRenders(page);
    await page.mouse.move(...from);
    await page.mouse.down();
    const atPress = (await renders(page)).view;
    for (let i = 1; i <= 40; i++) await page.mouse.move(from[0] + ((to[0] - from[0]) * i) / 40, from[1] + ((to[1] - from[1]) * i) / 40);
    const drawing = await renders(page);
    await page.mouse.up();
    expect(drawing.view - atPress, "renders of the card while the box is drawn").toBe(0);
    expect(drawing.pages[0], "renders of the page with the box").toBeGreaterThan(20);
    expect(drawing.pages.slice(1), "renders of the other pages").toEqual(drawing.pages.slice(1).map(() => 0));

    await expect(card.first.locator(".pdf-area")).toHaveCount(1);
    await send(card, "Add a unit column.");
    await expect.poll(async () => (await sent(page)).length).toBe(2);
    const messages = await sent(page);
    expect(messages[0]).toMatch(/^First\./);
    expect(messages[1]).toMatch(
      /^Add a unit column\.\n\n\(Comment on artifacts\/pdf\/sample\.pdf, page 1 of 5, on the box drawn from about 7% to 93% from the left and \d+% to \d+% from the top, around the text "Item Value Note A 10 — B 20 —"\.\)$/,
    );
  });

  test("a press the browser takes over (pointercancel) leaves nothing drawn", async ({ page }) => {
    const paper = await boxOf(card.first);
    await page.mouse.move(paper.x + paper.width * 0.05, paper.y + paper.height * 0.5);
    await page.mouse.down();
    await page.mouse.move(paper.x + paper.width * 0.3, paper.y + paper.height * 0.6, { steps: 5 });
    await page.evaluate(() => window.dispatchEvent(new PointerEvent("pointercancel")));
    await page.mouse.up();
    // A press elsewhere, on the toolbar.
    const zoomIn = await boxOf(card.card.getByRole("button", { name: "Zoom in" }));
    await page.mouse.click(zoomIn.x - 200, zoomIn.y + zoomIn.height / 2);
    await expect(card.card.locator(".pdf-note")).toHaveCount(0);
    await expect(card.first.locator(".pdf-area")).toHaveCount(0);
  });

  test("zooming keeps the old picture until the new one is drawn", async ({ page }) => {
    const result = await page.evaluate(async () => {
      const root = document.querySelector("#card")?.shadowRoot;
      const canvas = root?.querySelector<HTMLCanvasElement>(".pdf-page canvas");
      const zoomIn = [...(root?.querySelectorAll("button") ?? [])].find((b) => b.getAttribute("aria-label") === "Zoom in");
      if (!canvas || !zoomIn) throw new Error("no canvas or zoom button");
      // Dark pixels in a band across the top of the page, where the title and first lines are.
      const inked = () => {
        const ctx = canvas.getContext("2d");
        if (!ctx || canvas.width === 0) return false;
        const data = ctx.getImageData(0, Math.floor(canvas.height * 0.1), canvas.width, Math.max(1, Math.floor(canvas.height * 0.12))).data;
        for (let i = 0; i < data.length; i += 16) if ((data[i + 3] ?? 0) > 0 && (data[i] ?? 255) < 128) return true;
        return false;
      };
      let blanks = 0;
      let samples = 0;
      zoomIn.click();
      const start = performance.now();
      while (performance.now() - start < 1500) {
        await new Promise((resolve) => requestAnimationFrame(resolve));
        samples++;
        if (!inked()) blanks++;
      }
      return { blanks, samples };
    });
    expect(result.samples).toBeGreaterThan(10);
    expect(result.blanks, "frames where the first page was blank").toBe(0);
  });
});

test.describe("a page with /Rotate 90", () => {
  test("its text layer covers it, sits on the drawn text, and a box around the title carries it", async ({ page }) => {
    const card = await openCard(page, { rotated: true });
    const paper = await boxOf(card.first);
    const layer = await boxOf(card.first.locator(".pdf-text"));
    expect(paper.width, "shown landscape").toBeGreaterThan(paper.height);
    for (const key of ["x", "y", "width", "height"] as const) expect(Math.abs(layer[key] - paper[key]), `text layer ${key}`).toBeLessThan(2);

    const title = await boxOf(card.first.locator(".pdf-text span", { hasText: /Sample/ }).first());
    expect(title.x - paper.x, "the title is on the right, turned").toBeGreaterThan(paper.width * 0.6);
    expect(title.height).toBeGreaterThan(title.width);
    const ink = await page.evaluate(
      ({ title, paper }) => {
        const canvas = document.querySelector("#card")?.shadowRoot?.querySelector<HTMLCanvasElement>(".pdf-page canvas");
        const ctx = canvas?.getContext("2d");
        if (!canvas || !ctx) throw new Error("no canvas");
        const sx = canvas.width / paper.width;
        const sy = canvas.height / paper.height;
        const data = ctx.getImageData(
          Math.max(0, Math.floor((title.x - paper.x) * sx)),
          Math.max(0, Math.floor((title.y - paper.y) * sy)),
          Math.max(1, Math.floor(title.width * sx)),
          Math.max(1, Math.floor(title.height * sy)),
        ).data;
        let dark = 0;
        for (let i = 0; i < data.length; i += 4) if ((data[i + 3] ?? 0) > 0 && (data[i] ?? 255) < 100) dark++;
        return dark / (data.length / 4);
      },
      { title, paper },
    );
    expect(ink, "share of dark pixels under the title's text").toBeGreaterThan(0.05);

    await drag(page, [title.x - 12, title.y - 12], [title.x + title.width + 12, title.y + title.height + 12]);
    await send(card, "Rotated title");
    await expect.poll(() => sent(page)).toEqual([expect.stringMatching(/around the text "Sample page 1"\.\)$/)]);
    expect(card.logs, "warnings or errors on the page").toEqual([]);
  });
});
