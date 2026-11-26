import type { Browser, Page } from "puppeteer-core";
import "../../extension/src/utils/types_utils";
import puppeteer from "puppeteer-core";
import { spawn } from "child_process";
import { initialize_page } from "./browser/puppeteer_objects";
import { BASE_URL, logger, sleep } from "./utils";
import path from "path";
import fs from "fs";
import fsPromise from "fs/promises";
import type { FileInfo, HTMLFileInfo } from "../../extension/src/utils/types_utils";
import { waitTillHTMLRendered } from "./browser/utils";

const LOGIN_URL = "https://ans.app/users/sign_in";
const main = async () => {
    try {
        logger.info("Checking for active debugging session...");
        logger.info("Active debugging session found!");
        const isActive = await fetch("http://127.0.0.1:9222");
        if (!isActive.ok) {
            throw new Error("No active debugging session");
        }
    } catch (_e) {
        logger.info("No active debugging session found, launching Chrome...");
        logger.info("spawning: ", process.env.CHROME_EXECUTABLE_PATH || "chrome");
        await spawn(
            process.env.CHROME_EXECUTABLE_PATH || "chrome",
            ["--remote-debugging-port=9222"],
            {
                detached: true,
                stdio: "ignore",
            },
        );
        await sleep(1000);
    }
    const browser = await puppeteer.connect({
        browserURL: "http://127.0.0.1:9222",
    });
    const page = await initialize_page(browser);

    await page.bringToFront();
    await page.goto(LOGIN_URL, { waitUntil: "networkidle0" });
    await retry_auth(page, 12);

    logger.info("Login successful!");
    const base_dir = path.join(process.cwd(), "downloads");
    const directories: Set<string> = new Set();
    const tasks: Promise<void>[] = [];
    for await (const file of download_current_results(page)) {
        const task = (async () => {
            const promises: Promise<void>[] = [];
            const filename = file.filename.endsWith("." + file.type)
                ? file.filename
                : file.filename + "." + file.type;
            const file_path = path.join(
                base_dir,
                file.directory.replaceAll(" ", "_"),
                filename.replaceAll(" ", "_"),
            );
            const open_green = "\x1b[32m";
            const reset_color = "\x1b[0m";
            logger.info(`${open_green}Saving file to "${file_path}${reset_color}"`);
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
            await fs.mkdirSync(dir, { recursive: true });
            if (file.type === "html") {
                const newFile: HTMLFileInfo = {
                    content: file.content,
                    directory: path.join(base_dir, file.directory.replaceAll(" ", "_")),
                    filename: path.parse(filename).name,
                    type: "html",
                };
                promises.push(print_html_to_pdf(newFile, browser));
            } else if (file.type === "pdf") {
                const pdfBuffer = Buffer.from(file.content, "base64");
                promises.push(fsPromise.writeFile(file_path, pdfBuffer));
                promises.push(
                    fsPromise.writeFile(
                        file_path.slice(0, file.type.length * -1) + "json",
                        JSON.stringify(file.annotations),
                    ),
                );
            }
            await Promise.all(promises);
        })();
        tasks.push(task);
    }
    await Promise.all(tasks);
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
            logger.info(`Authentication failed, retrying... (${i + 1}/${retries})`);
        }
        await sleep(5000);
    }
    throw new Error("Authentication failed after multiple attempts");
}

let print_html_to_pdf_promise = Promise.resolve();
async function print_html_to_pdf(html: HTMLFileInfo, browser: Browser) {
    const filename_without_ext = path.parse(html.filename).name;
    const pdf_path = path.join(html.directory, filename_without_ext + ".pdf");
    const html_path = path.join(html.directory, filename_without_ext) + ".html";
    if (
        await Promise.all([
            fs.promises
                .access(html_path)
                .then(() => true)
                .catch(() => false),
            fs.promises
                .access(pdf_path)
                .then(() => true)
                .catch(() => false),
        ]).then((arr) => arr.every((exists) => exists))
    ) {
        const content = await fs.promises.readFile(html_path, "utf-8");
        if (content === html.content) {
            logger.info("PDF already exists for:", pdf_path);
            return;
        }
    }
    await fs.promises.writeFile(html_path, html.content);
    await new Promise<void>((resolve) => {
        print_html_to_pdf_promise = print_html_to_pdf_promise.then(async () => {
            const page = await browser.newPage({
                background: true,
            });
            try {
                await page.setContent(html.content, { waitUntil: "domcontentloaded" });
                await waitTillHTMLRendered(page, 30000);
                const pdfBuffer = await page.pdf({
                    waitForFonts: true,
                    printBackground: true,
                    preferCSSPageSize: true,
                });
                logger.info("PDF generated for:", pdf_path);
                const dirpath = path.dirname(pdf_path);
                fs.mkdirSync(dirpath, { recursive: true });
                fs.writeFileSync(pdf_path, pdfBuffer);
            } finally {
                await page.close();
                resolve();
            }
        });
    });
}

async function* download_current_results(page: Page): AsyncGenerator<FileInfo> {
    let year: null | "all" | number = null;
    const YEAR = process.env.YEAR;
    if (YEAR === "all") {
        year = "all";
    } else if (typeof YEAR === "string" && /^\d+$/.test(YEAR)) {
        year = parseInt(YEAR, 10);
    } else if (YEAR !== undefined) {
        throw new Error("Invalid YEAR environment variable");
    }
    if (year !== null) {
        await page.evaluate(async (arg_year: typeof year) => {
            const temp_url: URL = await window.ans_archiver.get_courses_navigation();
            let url: URL;
            if (arg_year === "all") {
                url = new URL(temp_url.origin + temp_url.pathname);
            } else if (typeof arg_year === "number") {
                url = new URL(temp_url.origin + temp_url.pathname);
                const search = url.searchParams;
                const current_year = new Date().getFullYear();
                for (const [key, value] of search.entries()) {
                    if (
                        key.toLowerCase().includes("year") &&
                        value === current_year.toString()
                    ) {
                        url.searchParams.set(key, arg_year.toString());
                        break;
                    }
                }
            } else {
                url = temp_url;
            }
            const url_content = await window.ans_archiver.fetch_html(url);
            window.ans_archiver_file_downloader =
                window.ans_archiver.download_current_results(
                    temp_url.toString(),
                    url_content,
                );
        }, year);
    } else {
        logger.info(
            "YEAR environment variable not set, downloading results based on the download buttons on the page...",
        );
        await page.evaluate(async () => {
            window.ans_archiver_file_downloader =
                window.ans_archiver.puppetter_await_download_button();
        });
    }
    while (true) {
        const result = await page.evaluate(() => {
            return window.ans_archiver_file_downloader.next();
        });
        if (result.done) {
            logger.info("No more files to download.");
            page.close();
            break;
        }
        yield result.value;
    }
}
