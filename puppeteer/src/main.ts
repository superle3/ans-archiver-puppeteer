import puppeteer from "puppeteer-core";
import { exec } from "child_process";
import { readFile } from "node:fs/promises";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { sleep } from "./utils.js";

const isActive = await fetch("http://127.0.0.1:9222");
if (!isActive.ok) {
    console.log(isActive.status);
    await exec(`${process.env.CHROME_EXECUTABLE_PATH} --remote-debugging-port=9222`);
}
const browser = await puppeteer.connect({
    browserURL: "http://127.0.0.1:9222",
});

const BASE_URL = "https://ans.app";
const LOGIN_URL = "https://ans.app/users/sign_in";

const currentDir = dirname(fileURLToPath(import.meta.url));
const injectedBundlePath = resolve(currentDir, "../../extension/dist/extension.iife.js");
const injectedBundle = await readFile(injectedBundlePath, "utf8");

const page = await browser.newPage();
await page.bringToFront();
await page.goto(LOGIN_URL, { waitUntil: "networkidle0" });
await browser.waitForTarget(
    (target) => target.url().startsWith(BASE_URL) && target.url() !== LOGIN_URL,
);

console.log("Login successful!");
await page.addScriptTag({ content: injectedBundle });
await page.openDevTools();
await sleep(5000);

await page.close();
await browser.disconnect();
process.exit(0);
