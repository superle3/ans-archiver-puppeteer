//@ts-check
import { defineConfig } from "eslint/config";
import globals from "globals";
import { parser, configs } from "typescript-eslint";
import js from "@eslint/js";

const files = ["puppeteer/src/**/*.ts"];
export default defineConfig(
    {
        ignores: ["dist/**", "node_modules/**"],
        files,
        extends: [configs.recommended, js.configs.recommended, configs.strict],
    },
    {
        files,
        languageOptions: {
            parser,
            globals: {
                ...globals.node,
                ...globals.browser,
                ...globals.es2021,
            },
        },
        rules: {
            "no-unused-vars": "off",
            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    varsIgnorePattern: "^_",
                    caughtErrorsIgnorePattern: "^_",
                    argsIgnorePattern: "^_",
                    enableAutofixRemoval: {
                        imports: true,
                    },
                },
            ],
            "@typescript-eslint/consistent-type-imports": "error",
            "@typescript-eslint/no-non-null-assertion": "off",
            "@typescript-eslint/no-explicit-any": "off",
        },
        extends: [configs.recommended, configs.strict],
    },
);
