import puppeteer from "puppeteer-core";
import { exec } from "child_process";
import { download_current_results, get_courses_navigation } from "./webscraper/navigate";
import { fetch_html } from "./browser/utils";
import { initialize_page, initialize_session } from "./browser/puppeteer_objects";
import { BASE_URL } from "./utils";
import path from "path";
import fs from "fs";

const isActive = await fetch("http://127.0.0.1:9222");
if (!isActive.ok) {
    console.log(isActive.status);
    await exec(`${process.env.CHROME_EXECUTABLE_PATH} --remote-debugging-port=9222`);
}
const browser = await puppeteer.connect({
    browserURL: "http://127.0.0.1:9222",
});

const LOGIN_URL = "https://ans.app/users/sign_in";
const page = await initialize_page(browser);

await page.bringToFront();
await page.goto(LOGIN_URL, { waitUntil: "networkidle0" });
await browser.waitForTarget(
    (target) =>
        target.url().startsWith(BASE_URL.toString()) && target.url() !== LOGIN_URL,
);

console.log("Login successful!");
const session = initialize_session();
const url = await get_courses_navigation(session);
const url_content = await fetch_html(url, session);
const files = await download_current_results(url.toString(), url_content, session);
console.log(files.map((f) => path.join(f.directory, f.filename)).join("\n"));
const base_dir = path.join(process.cwd(), "downloads");
files.forEach((file) => {
    const file_path = path.join(base_dir, file.directory, file.filename);
    console.log(`Saving file to ${file_path}`);
    const dir = path.dirname(file_path);
    if (!fs.existsSync(dir)) {
        fs.mkdirSync(dir, { recursive: true });
    }
    fs.writeFileSync(file_path, file.content);
});

await page.close();
await browser.disconnect();
process.exit(0);
