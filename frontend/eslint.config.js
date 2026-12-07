/**
 * ESLint configuration for the frontend (eslint 9, flat config).
 *
 * Beyond `@typescript-eslint`'s recommended set, three rules encode the
 * gateway boundaries:
 *
 * 1. `src/components/**` and `src/pages/**` must not talk to the transport
 *    directly — no `axios`, no bare `fetch(` — because every request has to
 *    carry the session cookie, the active-account header and the single-flight
 *    refresh. Wallet SDK imports (and the wallet connector itself) are exempt:
 *    they talk to the wallet, not to this API.
 * 2. `services/apiClient` may only be imported from inside `src/services/**`.
 *    Pages and components consume a service module, never the client.
 * 3. `react-hooks` applies to React code only, which is `src/**`. Playwright
 *    fixtures export a `use` helper that is not a React hook.
 *
 * Zero warnings is a build gate (`npm run lint` uses `--max-warnings 0`), so
 * keep new code warning-clean rather than reaching for a disable comment.
 */
import js from "@eslint/js";
import globals from "globals";
import reactHooks from "eslint-plugin-react-hooks";
import tseslint from "typescript-eslint";

const TS_FILES = ["**/*.{ts,tsx}"];

export default [
  {
    ignores: [
      "dist/**",
      "node_modules/**",
      "test-results/**",
      "playwright-report/**",
      "coverage/**",
      "**/*.cjs",
      "**/*.js",
      "**/*.mjs",
      "**/*.jsx",
    ],
  },
  { ...js.configs.recommended, files: TS_FILES },
  ...tseslint.configs.recommended.map((config) => ({ ...config, files: TS_FILES })),
  {
    files: TS_FILES,
    languageOptions: {
      ecmaVersion: "latest",
      sourceType: "module",
      globals: { ...globals.browser, ...globals.node },
    },
    rules: {
      // `any` is used deliberately at the gateway's generic request/response
      // boundary; the rest of the tree is typed through the service modules.
      "@typescript-eslint/no-explicit-any": "off",
      // An underscore prefix marks a binding that exists for its position or
      // for a rest-sibling discard, not for its value.
      "@typescript-eslint/no-unused-vars": [
        "error",
        {
          argsIgnorePattern: "^_",
          varsIgnorePattern: "^_",
          caughtErrorsIgnorePattern: "^_",
          ignoreRestSiblings: true,
        },
      ],
    },
  },
  {
    files: ["src/**/*.{ts,tsx}"],
    plugins: { "react-hooks": reactHooks },
    rules: {
      "react-hooks/rules-of-hooks": "error",
      "react-hooks/exhaustive-deps": "warn",
    },
  },
  // Rule 2: the shared client is a services-only dependency.
  {
    files: ["src/**/*.{ts,tsx}"],
    ignores: ["src/services/**"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          patterns: [
            {
              group: ["*/services/apiClient", "services/apiClient", "**/services/apiClient"],
              message:
                "Import the service module instead of `services/apiClient`: the client is the transport boundary owned by `src/services`.",
            },
          ],
        },
      ],
    },
  },
  // Rule 1: no direct transport calls from UI code, wallet SDKs exempt.
  {
    files: ["src/components/**/*.{ts,tsx}", "src/pages/**/*.{ts,tsx}"],
    ignores: [
      "src/components/**/walletConnector*",
      "src/components/**/wallet/**",
      "src/pages/**/wallet/**",
    ],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          paths: [
            {
              name: "axios",
              message:
                "Call a service module in `src/services` instead: it sends the session cookie, the active-account header and refreshes on 401.",
            },
          ],
          patterns: [
            {
              group: ["axios", "axios/*"],
              message:
                "Call a service module in `src/services` instead: it sends the session cookie, the active-account header and refreshes on 401.",
            },
          ],
        },
      ],
      // Ban bare fetch() calls; wallet SDK usage imports stay allowed.
      "no-restricted-syntax": [
        "error",
        {
          selector: "CallExpression[callee.type='Identifier'][callee.name='fetch']",
          message:
            "Use the service layer (or `fetchStream` from `src/services/sseStream` for streams): raw fetch() skips the session cookie, the active-account header and the single-flight refresh.",
        },
      ],
    },
  },
];
