import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const APP = ["app", "agent", "components", "server", "shared", "config"];
const files = (...folders) => folders.map((folder) => `${folder}/**/*.{ts,tsx}`);

const noMock = {
  regex: "(^|/)mock(/|$)",
  message: "The app never imports sample data. It must work with mock/ deleted.",
};
const noOtherTables = {
  regex: "^@/server/.*/tables$|^\\.\\./(.*/)?tables$",
  message: "Each part owns its tables. Call that part's functions instead.",
};
const noServerCode = {
  regex: "^@/(server|agent|config)(/|$)|^(\\.\\./)+(server|agent|config)(/|$)",
  message: "Browser code and shared shapes can't import server code or settings.",
};

const restrict = (...patterns) => ({ "no-restricted-imports": ["error", { patterns }] });

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  { files: files(...APP), rules: restrict(noMock, noOtherTables) },
  { files: files("components", "shared", "app/shell"), rules: restrict(noMock, noOtherTables, noServerCode) },
  {
    files: files(...APP),
    ignores: ["config/env.ts"],
    rules: {
      "no-restricted-properties": [
        "error",
        { object: "process", property: "env", message: "Read settings through config/env.ts." },
      ],
    },
  },
  globalIgnores([".next/**", "out/**", "next-env.d.ts", "archive/**", ".claude/**", "components/generated/**"]),
]);
