/**
 * Sleeps for a given amount of seconds
 * @param ms amount of seconds to sleep
 * @returns the promise that needs to be awaited
 */
export function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
// TODO: maybe create something better but abstracting for now
export const logger = {
    info: console.log,
    warn: console.warn,
    error: console.error,
    debug: console.debug,
};
export const BASE_URL = new URL("https://ans.app");

export function safe_parse_int(int: string): number | null {
    try {
        return parseInt(int, 10);
    } catch {
        return null;
    }
}
export function joinPath(...paths: string[]): string {
    return paths.map((path) => path.replace(/^\/|\/?$/, "")).join("/");
}
