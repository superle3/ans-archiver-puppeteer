import type { Page } from "puppeteer-core";
import puppeteer from "puppeteer-core";
import { spawn } from "child_process";
import { initialize_page, initialize_session } from "./browser/puppeteer_objects";
import { BASE_URL, sleep } from "./utils";
import path from "path";
import fs from "fs";
import fsPromise from "fs/promises";

const LOGIN_URL = "https://ans.app/users/sign_in";
const main = async () => {
    let result: undefined | Response = undefined;
    try {
        console.log("Checking for active debugging session...");
        result = await fetch("http://localhost:9222");
        console.log("Active debugging session found!");
        const isActive = await fetch("http://127.0.0.1:9222");
        console.log(isActive.status);
        if (!isActive.ok) {
            console.log(isActive.status);
            throw new Error("No active debugging session");
        }
    } catch (_e) {
        console.log("No active debugging session found, launching Chrome...");
        console.log("spawning: ", process.env.CHROME_EXECUTABLE_PATH || "chrome");
        const res = await spawn(
            process.env.CHROME_EXECUTABLE_PATH || "chrome",
            ["--remote-debugging-port=9222"],
            {
                detached: true,
                stdio: "ignore",
            },
        );
        await sleep(1000);
        console.log(res.spawnargs);
    }
    console.log(2, result);
    const browser = await puppeteer.connect({
        browserURL: "http://127.0.0.1:9222",
    });
    const page = await initialize_page(browser);

    await page.bringToFront();
    await page.goto(LOGIN_URL, { waitUntil: "networkidle0" });
    await retry_auth(page, 12);

    console.log("Login successful!");
    const session = initialize_session();
    await page.evaluate(async () => {
        console.log((window as any).ans_archiver);
        const temp_url: URL = await (window as any).ans_archiver.get_courses_navigation();
        // const url = new URL(temp_url.origin + temp_url.pathname);
        const url_content = await (window as any).ans_archiver.fetch_html(temp_url);
        (window as any).ans_archiver_file_downloader = (
            window as any
        ).ans_archiver.download_current_results(temp_url.toString(), url_content);
    });
    async function* download_current_results() {
        while (true) {
            const result = await page.evaluate(() => {
                return (window as any).ans_archiver_file_downloader.next();
            });
            if (result.done) {
                break;
            }
            yield result.value;
        }
    }
    const base_dir = path.join(process.cwd(), "downloads");
    const directories: Set<string> = new Set();
    for await (const file of download_current_results()) {
        const filename = file.filename.endsWith("." + file.type)
            ? file.filename
            : file.filename + "." + file.type;
        const file_path = path.join(base_dir, file.directory, filename);
        const open_green = "\x1b[32m";
        const reset_color = "\x1b[0m";
        console.log(`${open_green}Saving file to "${file_path}${reset_color}"`);
        const dir = path.dirname(file_path);
        let course_dir = path.parse(file.directory).dir;
        const root = path.parse(file.directory).root;
        while (true) {
            if (root === path.parse(course_dir).dir) {
                directories.add(course_dir);
                break;
            }
            course_dir = path.dirname(course_dir);
        }
        if (!fs.existsSync(dir)) {
            fs.mkdirSync(dir, { recursive: true });
        }
        if (file.type === "html") {
            continue;
            fs.writeFileSync(file_path, file.content);
        } else if (file.type === "pdf") {
            const pdfBuffer = Buffer.from(file.content, "base64");
            fs.writeFileSync(file_path, pdfBuffer);
            fs.writeFileSync(
                file_path.slice(0, file.type.length * -1) + "json",
                JSON.stringify(file.annotations),
            );
        }
    }
    session.stats();
    // await page.close();
    await browser.disconnect();
    process.exit(0);
};
main();

async function retry_auth(page: Page, retries = 3): Promise<void> {
    for (let i = 0; i < retries; i++) {
        try {
            const res_url = await page.evaluate(async (url) => {
                const response = await fetch(url);
                return response.url;
            }, BASE_URL.toString());
            if (res_url.includes(LOGIN_URL)) {
                continue;
            } else {
                const extension_path = "./extension/dist/extension.iife.js";
                const extension_code = await fsPromise.readFile(extension_path, "utf-8");
                await page.evaluate(extension_code);
                return;
            }
        } catch (_e) {
            console.log(`Authentication failed, retrying... (${i + 1}/${retries})`);
        }
        await sleep(5000);
    }
    throw new Error("Authentication failed after multiple attempts");
}
