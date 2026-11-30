import js from "@eslint/js";
import tseslint from "typescript-eslint";

export default tseslint.config(
  {
    ignores: [
      "**/node_modules/**",
      "**/dist/**",
      "**/.next/**",
      "**/out/**",
      "**/build/**",
      "**/coverage/**",
      "**/playwright-report/**",
      "**/test-results/**",
      "**/*.tsbuildinfo",
      "apps/web/next-env.d.ts"
    ]
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    rules: {
      "@typescript-eslint/no-explicit-any": "error",
      "@typescript-eslint/consistent-type-imports": [
        "warn",
        { "prefer": "type-imports" }
      ],
      "@typescript-eslint/no-unused-vars": [
        "error",
        { "argsIgnorePattern": "^_", "varsIgnorePattern": "^_" }
      ]
    }
  },
  {
    files: ["packages/shared/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": [
                "@gravity-brawl/game-core",
                "@gravity-brawl/game-server",
                "@gravity-brawl/web",
                "phaser",
                "colyseus*",
                "react",
                "next*"
              ],
              "message": "packages/shared must remain dependency-free of downstream packages and runtime frameworks."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["packages/game-core/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": [
                "@gravity-brawl/game-server",
                "@gravity-brawl/web",
                "phaser",
                "colyseus*",
                "react",
                "next*"
              ],
              "message": "packages/game-core must stay pure and headless without DOM, Phaser, React, or Colyseus dependencies."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["apps/game-server/src/**/*.ts"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": [
                "@gravity-brawl/web",
                "**/apps/web/**",
                "phaser",
                "react",
                "react-dom",
                "next*"
              ],
              "message": "apps/game-server must not import browser, React, Next.js, or Phaser dependencies."
            }
          ]
        }
      ]
    }
  },
  {
    files: ["apps/web/src/**/*.{ts,tsx}"],
    rules: {
      "no-restricted-imports": [
        "error",
        {
          "patterns": [
            {
              "group": [
                "@gravity-brawl/game-server",
                "**/apps/game-server/**",
                "colyseus"
              ],
              "message": "apps/web must not import server room internals."
            }
          ]
        }
      ]
    }
  }
);
