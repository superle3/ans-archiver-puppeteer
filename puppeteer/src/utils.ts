/**
 * Sleeps for a given amount of seconds
 * @param ms amount of seconds to sleep
 * @returns the promise that needs to be awaited
 */
export function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
export const LogLevel = {
    DEBUG: 5,
    INFO: 10,
    WARN: 20,
    ERROR: 30,
} as const;

// TODO: maybe create something better but abstracting for now
export const logger = {
    info: (...data: unknown[]) => logger.level <= LogLevel.INFO && console.info(...data),
    warn: (...data: unknown[]) => logger.level <= LogLevel.WARN && console.warn(...data),
    error: (...data: unknown[]) =>
        logger.level <= LogLevel.ERROR && console.error(...data),
    debug: (...data: unknown[]) =>
        logger.level <= LogLevel.DEBUG && console.debug(...data),
    level: LogLevel.INFO as (typeof LogLevel)[keyof typeof LogLevel],
    setLevel(level: keyof typeof LogLevel) {
        logger.level = LogLevel[level];
    },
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
