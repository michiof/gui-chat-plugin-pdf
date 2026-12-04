import { defineConfig } from "vitest/config";

// The tests cover the pure parts: the message the agent gets and the path check. They run in Node,
// without the card or PDF.js.
export default defineConfig({
  test: { include: ["test/**/*.test.ts"] },
});
