import { cloudflareTest } from "@cloudflare/vitest-plugin";
import { defineConfig } from "vitest/config";

export default defineConfig({
  test: {
    projects: [
      { test: { name: "server", include: ["test/server/*.spec.ts"] } },
      {
        plugins: [cloudflareTest({ miniflare: { compatibilityDate: "2026-12-26" } })],
        test: { name: "cloudflare", include: ["test/server/*.spec.ts"] },
      },
      {
        test: {
          name: "review",
          include: ["test/{review,node}/*.spec.ts"],
          testTimeout: 20_000,
        },
      },
      { test: { name: "units", include: ["src/{settings,metrics-report}/test/*.spec.ts"] } },
      {
        resolve: { alias: { "@": new URL("src/dashboard", import.meta.url).pathname } },
        test: {
          name: "dashboard",
          include: ["test/dashboard/*.spec.ts"],
          environment: "jsdom",
          testTimeout: 20_000,
        },
      },
    ],
  },
});
