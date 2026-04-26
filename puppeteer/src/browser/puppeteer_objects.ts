import type { Browser, Page } from "puppeteer-core";
import { BASE_URL } from "../utils";
import { Session } from "../session";
import fs from "fs/promises";

export let page: Page;
export async function initialize_page(browser: Browser) {
    page = await browser.newPage();
    return page;
}

let session: Session;
export function initialize_session() {
    session = new Session(BASE_URL, {}, page);
    return session;
}
