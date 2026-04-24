import { page } from "../main";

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
