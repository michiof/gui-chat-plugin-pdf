// The demo page: the built card (dist/) beside a list of what it sends to the agent, with no host
// around it. Build the plugin first (`yarn build`), then `yarn demo` and open http://localhost:5199/.
import { defineConfig } from "vite";

export default defineConfig({
  root: "demo",
  server: { port: 5199, strictPort: true, fs: { allow: [".."] } },
});
