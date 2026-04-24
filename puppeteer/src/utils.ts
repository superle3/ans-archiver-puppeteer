/**
 * Sleeps for a given amount of seconds
 * @param ms amount of seconds to sleep
 * @returns the promise that needs to be awaited
 */
export function sleep(ms: number) {
    return new Promise((resolve) => setTimeout(resolve, ms));
}
