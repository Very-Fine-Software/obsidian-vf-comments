// The checks Obsidian's community-plugin review runs (eslint-plugin-obsidianmd).
// `npm run lint`. Not part of `npm test`.
import { defineConfig, globalIgnores } from "eslint/config";
import obsidianmd from "eslint-plugin-obsidianmd";

export default defineConfig([
  globalIgnores(["node_modules", "main.js", "build-tests", "esbuild.config.mjs", "version-bump.mjs", "scripts", "tests", "examples", "tools"]),
  ...obsidianmd.configs.recommended,
  {
    languageOptions: {
      parserOptions: {
        projectService: { allowDefaultProject: ["eslint.config.*"] },
      },
    },
  },
]);
