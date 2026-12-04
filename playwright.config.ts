// The browser checks in e2e/: the built card on the demo page (yarn demo), in Chromium.
// Run `yarn build` first: the demo page loads the card from dist/.
import { defineConfig, devices } from "@playwright/test";

const PORT = 5199;

export default defineConfig({
  testDir: "e2e",
  forbidOnly: Boolean(process.env.CI),
  reporter: process.env.CI ? [["github"], ["list"]] : "list",
  use: {
    ...devices["Desktop Chrome"],
    baseURL: `http://localhost:${PORT}`,
    viewport: { width: 1280, height: 900 },
  },
  webServer: {
    command: "yarn demo --strictPort",
    url: `http://localhost:${PORT}`,
    reuseExistingServer: !process.env.CI,
  },
});
