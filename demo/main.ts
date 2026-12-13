// Mounts the built card the way MulmoTerminal does — in a shadow root, with its stylesheet inside —
// on a PDF it reads through a stand-in for the plugin's server (`dispatch`). What the card sends to
// the agent is listed on the left, where MulmoTerminal has the conversation.
import { createApp, h, ref } from "vue";
import { PLUGIN_RUNTIME_KEY } from "gui-chat-protocol/vue";
import { plugin } from "../dist/vue.js";
import css from "../dist/style.css?inline";
import pdfUrl from "./sample.pdf?url";

// MulmoTerminal sets the Canvas's measured height as --canvas-card-h, and the card fills it; here it
// is fixed, whatever the window, so recordings frame the same each time (600px under the 43px toolbar).
const CANVAS_CARD_HEIGHT = "643px";

async function sampleBase64(): Promise<string> {
  const bytes = new Uint8Array(await (await fetch(pdfUrl)).arrayBuffer());
  let binary = "";
  for (let i = 0; i < bytes.length; i += 0x8000) binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(binary);
}

function showSent(text: string): void {
  const item = document.createElement("pre");
  item.className = "sent";
  item.textContent = text;
  // As in a chat, the newest at the bottom.
  document.getElementById("sent")?.append(item);
}

const host = document.getElementById("card");
if (!host) throw new Error("no #card");
host.style.setProperty("--canvas-card-h", CANVAS_CARD_HEIGHT);
const shadow = host.attachShadow({ mode: "open" });
const style = document.createElement("style");
style.textContent = css;
shadow.appendChild(style);
// The frame MulmoTerminal puts around an installed plugin's card.
const mount = document.createElement("div");
Object.assign(mount.style, { background: "#ffffff", color: "#111827", borderRadius: "8px", overflow: "clip", display: "flow-root" });
shadow.appendChild(mount);

const locale = new URLSearchParams(location.search).get("lang") ?? "en";
const runtime = {
  locale: ref(locale),
  log: { debug() {}, info() {}, warn: (...args: unknown[]) => console.warn(...args), error: (...args: unknown[]) => console.error(...args) },
  pubsub: { subscribe: () => () => {} },
  openUrl() {},
  endpoints: {},
  dispatch: async (_args: unknown, read?: (raw: unknown) => unknown) => {
    const raw = { message: "", data: { base64: await sampleBase64() } };
    return read ? read(raw) : raw;
  },
};

const app = createApp({
  render: () =>
    h(plugin.viewComponent, {
      selectedResult: { data: { kind: "artifacts", path: "pdf/sample.pdf", page: 1, title: "sample.pdf" } },
      sendTextMessage: (text?: string) => {
        if (text) showSent(text);
      },
    }),
});
app.provide(PLUGIN_RUNTIME_KEY, runtime);
app.mount(mount);
