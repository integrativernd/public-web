import { defineConfig } from "cf/config";

export default defineConfig({
  worker: {
    name: "integrativernd-site",
    compatibilityDate: "2026-10-06",
    domains: ["integrativernd.com"],
    observability: {
      enabled: true,
    },
  },
});
