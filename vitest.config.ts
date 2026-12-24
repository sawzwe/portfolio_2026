import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

// Plain unit tests for shared/ and server/utils. No Nuxt runtime.
export default defineConfig({
  resolve: { alias: { "#shared": fileURLToPath(new URL("./shared", import.meta.url)) } },
  test: { include: ["tests/**/*.test.ts"] },
});
