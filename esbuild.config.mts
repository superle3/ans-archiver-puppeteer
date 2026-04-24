/// <reference types="node" />
/// <reference types="esbuild" />
import { build, context, type BuildOptions } from "esbuild";
import { mkdirSync, globSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(root, "extension/dist");
const extension = process.argv[2] === "extension";
const puppeteer = process.argv[2] === "puppeteer";
const watch = process.argv.includes("--watch");

mkdirSync(outDir, { recursive: true });

const extensionBuildOptions = {
    entryPoints: [resolve(root, "extension/src/index.ts")],
    outfile: resolve(outDir, "extension.iife.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    legalComments: "none",
    minify: false,
    sourcemap: "inline",
} as const satisfies BuildOptions;

const puppeteerBuildOptions = {
    entryPoints: [
        resolve(root, "puppeteer/src/main.ts"),
        // ...globSync(resolve(root, "puppeteer/**/*.ts")),
    ],
    outdir: resolve(root, "puppeteer/dist/"),
    bundle: true,
    format: "esm",
    platform: "node",
    target: ["es2024"],
    legalComments: "none",
    minify: false,
    sourcemap: true,
    external: ["rangy", "domparser-rs", "puppeteer-core"],
} as const satisfies BuildOptions;

if (puppeteer) {
    await build(puppeteerBuildOptions);
    console.log(`Puppeteer script built at ${resolve(root, "main.mjs")}`);
    process.exit(0);
}
if (extension && watch) {
    const ctx = await context(extensionBuildOptions);
    await ctx.watch();
    console.log(`Watching extension bundle at ${resolve(outDir, "extension.iife.js")}`);
} else if (extension) {
    await build(extensionBuildOptions);
    console.log(`Extension bundle built at ${resolve(outDir, "extension.iife.js")}`);
}
