import { defineConfig } from "@playwright/test";
import { PASSWORD, PORT } from "./e2e/instance.ts";

// Runs against the built CMS on a throwaway backend; `npm run build` first. e2e/serve.sh needs PostgreSQL and uv.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: !!process.env.CI,
  reporter: process.env.CI ? "github" : "list",
  use: { baseURL: `http://127.0.0.1:${PORT}` },
  webServer: {
    command: `bash e2e/serve.sh ${PORT} ${PASSWORD}`,
    url: `http://127.0.0.1:${PORT}/healthz`,
    reuseExistingServer: false,
  },
});
