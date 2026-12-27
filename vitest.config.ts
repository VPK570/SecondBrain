import { defineConfig } from "vitest/config";
import path from "path";

export default defineConfig({
  // tsconfig.json leaves JSX for Next.js to convert. The tests run without Next.js.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    environment: "happy-dom",
    globals: true,
    setupFiles: ["./src/test-setup.ts"],
    exclude: ["tests/e2e/**", "**/node_modules/**", "mobile/**"],
    coverage: {
      provider: "v8",
      reporter: ["text", "lcov"],
      include: ["src/**/*.ts", "src/**/*.tsx"],
      exclude: ["src/test-setup.ts", "**/*.test.ts", "**/*.test.tsx"],
    },
  },
  resolve: {
    alias: {
      "@": path.resolve(__dirname, "src"),
    },
  },
});
