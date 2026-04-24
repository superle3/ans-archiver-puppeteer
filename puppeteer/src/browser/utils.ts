import { page } from "./puppeteer_objects";
import type { Session } from "../session";
import { DOMParser } from "domparser-rs";

export async function parseColor(input: string) {
    return await page.evaluateHandle((input: string) => {
        const div = document.createElement("div");
        div.style.color = input;
        const m = div.style.color.match(
            /^rgb\s*\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*\)$/i,
        );
        const [, r, g, b] = m ?? [];
        if (!r || !g || !b) {
            throw new Error("Colour " + input + " could not be parsed." + m);
        } else {
            return [r, g, b].map((x) => parseInt(x, 10));
        }
    }, input);
}
export async function fetch_html(url: URL, session: Session) {
    const content = await session.page.evaluate(async (url: string) => {
        const response = await fetch(url);
        const content = await response.text();
        return content;
    }, url.toString());
    const parser = new DOMParser();
    return parser.parseFromString(content, "text/html");
}
