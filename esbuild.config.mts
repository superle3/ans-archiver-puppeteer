/// <reference types="node" />
/// <reference types="esbuild" />
import { build, context, type BuildOptions } from "esbuild";
import { mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(root, "extension/dist");
const watch = process.argv.includes("--watch");

mkdirSync(outDir, { recursive: true });

const buildOptions = {
    entryPoints: [resolve(root, "extension/src/index.ts")],
    outfile: resolve(outDir, "extension.iife.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2020"],
    legalComments: "none",
    minify: false,
    sourcemap: true,
} as const satisfies BuildOptions;

if (watch) {
    const ctx = await context(buildOptions);
    await ctx.watch();
    console.log(`Watching extension bundle at ${resolve(outDir, "extension.iife.js")}`);
} else {
    await build(buildOptions);
    console.log(`Extension bundle built at ${resolve(outDir, "extension.iife.js")}`);
}
