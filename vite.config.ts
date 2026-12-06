import { defineConfig } from "vite";
import vinext from "vinext";
import { cloudflare } from "@cloudflare/vite-plugin";
import { readFileSync } from "node:fs";
import { documents } from "./src/lib/docs";

export default defineConfig({
  define: {
    MOA_BUNDLED_ARTICLES: JSON.stringify(Object.fromEntries(documents.map(({ slug }) => [
      slug, readFileSync(new URL(`./docs/articles/${slug}.md`, import.meta.url), "utf8"),
    ]))),
  },
  plugins: [
    vinext(),
    cloudflare({
      viteEnvironment: {
        name: "rsc",
        childEnvironments: ["ssr"],
      },
    }),
  ],
});
