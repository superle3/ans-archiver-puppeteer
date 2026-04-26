/// <reference types="node" />
import { execSync } from "child_process";
import fs, { readdirSync } from "fs";
import { join } from "path";
const BASE_PATH = process.env.BASE_PATH || "./downloads";
const scan_dir = fs.readdirSync(BASE_PATH);

// walk through scan_dir
function* walk(
    dir: string,
): Generator<{ dir: string; filenames: string[]; dirnames: string[] }> {
    const entries = readdirSync(dir, { withFileTypes: true });
    const dirnames = entries
        .filter((entry) => entry.isDirectory())
        .map((entry) => entry.name);
    const filenames = entries
        .filter((entry) => entry.isFile())
        .map((entry) => entry.name);
    yield { dir, dirnames, filenames };
    for (const entry of dirnames) {
        const fullPath = join(dir, entry);
        yield* walk(fullPath); // Recursively yield from subdirectories
    }
}
for (const { dir, dirnames, filenames } of walk(BASE_PATH)) {
    const pdf_files = filenames.filter((file) => file.endsWith(".pdf"));
    const json_files = filenames.filter((file) => file.endsWith(".json"));
    const pdf_pairs = pdf_files
        .map((pdf) => {
            if (json_files.includes(pdf.slice(0, -4) + ".json")) {
                return { pdf, json: pdf.slice(0, -4) + ".json" };
            }
            return null;
        })
        .filter((pair) => pair !== null);
    for (const pair of pdf_pairs) {
        const pdf_path = join(dir, pair.pdf);
        const json_path = join(dir, pair.json);
        const json_content = fs.readFileSync(json_path, "utf-8");
        const annotations = JSON.parse(json_content);
        if (annotations.content.length === 0) {
            continue;
        }
        execSync(`python ./pdf_annotater/src/main.py "${pdf_path}" "${json_path}"`);
    }
}
