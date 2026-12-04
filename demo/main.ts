// Mounts the built card the way MulmoTerminal does — in a shadow root, with its stylesheet inside —
// on a PDF it reads through a stand-in for the plugin's server (`dispatch`). What the card sends to
// the agent is listed on the left, where MulmoTerminal has the conversation.
import { createApp, h, ref } from "vue";
import { PLUGIN_RUNTIME_KEY } from "gui-chat-protocol/vue";
import { plugin } from "../dist/vue.js";
import css from "../dist/style.css?inline";
import pdfUrl from "./sample.pdf?url";

// The card's height follows the viewport in the host; here it is fixed so recordings frame the same.
const DEMO_CSS = ".pdf-body { height: 600px; }";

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
const shadow = host.attachShadow({ mode: "open" });
const style = document.createElement("style");
style.textContent = css + DEMO_CSS;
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
