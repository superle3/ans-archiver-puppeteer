/// <reference types="eslint" />
import typescriptPlugin from "@typescript-eslint/eslint-plugin";
import { parser } from "typescript-eslint";

/** @type {import('eslint').Linter.Config} */
export default [
    {
        ignores: ["dist/**", "node_modules/**"],
        files: ["extension/src/**/*.ts", "puppeteer/src/**/*.ts"],
        languageOptions: {
            parser,
        },
        plugins: {
            "@typescript-eslint": typescriptPlugin,
        },
        rules: {
            "@typescript-eslint/no-unused-vars": [
                "error",
                {
                    varsIgnorePattern: "^_",
                },
            ],
            "@typescript-eslint/consistent-type-imports": "error",
        },
    },
];
