/// <reference types="node" />
/// <reference types="esbuild" />
import { build as ebuild, context, type BuildOptions, type Plugin } from "esbuild";
import { mkdirSync } from "node:fs";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(fileURLToPath(import.meta.url));
const outDir = resolve(root, "extension/dist");
const extension = process.argv[2] === "extension";
const puppeteer = process.argv[2] === "puppeteer";
const inlineScripts = process.argv[2] === "inline-scripts";
const watch = process.argv.includes("--watch");

mkdirSync(outDir, { recursive: true });
// create inline plugin for
// import("rangy/lib/rangy-core"),
// import("rangy/lib/rangy-classapplier"),

const inlinePlugin = {
    name: "inline",
    setup(build) {
        build.onResolve({ filter: /^inline-script:.*$/ }, (args) => {
            const moduleName = args.path.split("inline-script:").pop()!;
            const modulePath = resolve(root, moduleName + ".ts");
            console.log(moduleName, modulePath);
            return { path: modulePath, namespace: "inline" };
        });
        build.onLoad({ filter: /.*/, namespace: "inline" }, async (args) => {
            const inlineScript = await ebuild({
                ...inlineScriptsBuildOptions,
                write: false,
            });
            const contents =
                inlineScript.outputFiles?.map((f) => f.text).join("\n") || "";
            return { contents, loader: "text" };
        });
    },
} satisfies Plugin;

const extensionBuildOptions = {
    entryPoints: [resolve(root, "extension/src/index.ts")],
    outfile: resolve(outDir, "extension.iife.js"),
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2024"],
    legalComments: "none",
    minify: false,
    sourcemap: "inline",
    plugins: [inlinePlugin],
} as const satisfies BuildOptions;

const inlineScriptsBuildOptions = {
    entryPoints: [resolve(root, "extension/src/webscraper/applyHighlights.ts")],
    bundle: true,
    format: "iife",
    platform: "browser",
    target: ["es2024"],
    legalComments: "none",
    minify: false,
} as const satisfies BuildOptions;

const puppeteerBuildOptions = {
    entryPoints: [resolve(root, "puppeteer/src/main.ts")],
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
    await ebuild(puppeteerBuildOptions);
    console.log(`Puppeteer script built at ${resolve(root, "main.mjs")}`);
    process.exit(0);
}
if (extension && watch) {
    const ctx = await context(extensionBuildOptions);
    await ctx.watch();
    console.log(`Watching extension bundle at ${resolve(outDir, "extension.iife.js")}`);
} else if (extension) {
    await ebuild(extensionBuildOptions);
    console.log(`Extension bundle built at ${resolve(outDir, "extension.iife.js")}`);
} else if (inlineScripts) {
    await ebuild(inlineScriptsBuildOptions);
}
