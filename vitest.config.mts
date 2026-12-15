import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  test: {
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["src/**/*.test.ts"],
          environment: "node",
        },
      },
      {
        extends: true,
        test: {
          name: "rls",
          include: ["supabase/tests/**/*.test.ts"],
          environment: "node",
          // RLS tests share one database; run them one file at a time.
          fileParallelism: false,
          testTimeout: 20_000,
        },
      },
    ],
  },
});
