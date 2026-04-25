import puppeteer from "puppeteer-core";
import { exec, spawn } from "child_process";
import { download_current_results, get_courses_navigation } from "./webscraper/navigate";
import { fetch_html } from "./browser/utils";
import { initialize_page, initialize_session } from "./browser/puppeteer_objects";
import { BASE_URL, sleep } from "./utils";
import path from "path";
import fs from "fs";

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
    } catch (e) {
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
    const temp_url = await get_courses_navigation(session);
    const url = new URL(temp_url.origin + temp_url.pathname);
    const url_content = await fetch_html(url, session);
    const base_dir = path.join(process.cwd(), "downloads");
    const directories: Set<string> = new Set();
    for await (const file of download_current_results(
        url.toString(),
        url_content,
        session,
    )) {
        const file_path = path.join(base_dir, file.directory, file.filename);
        const open_green = "\x1b[32m";
        const reset_color = "\x1b[0m";
        console.log(`${open_green}Saving file to ${file_path}${reset_color}`);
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
        fs.writeFileSync(file_path, file.content);
    }
    console.log(Array.from(directories));
    session.stats();
    await page.close();
    await browser.disconnect();
    process.exit(0);
};
main();
