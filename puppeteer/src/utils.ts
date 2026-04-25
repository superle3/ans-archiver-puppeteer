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

export async function* createBatchGenerator<V, R, N>(
    arr:
        | AsyncGenerator<V, R, N>[]
        | AsyncIterable<AsyncGenerator<V, R, N>, void, unknown>,
): AsyncGenerator<V, void, N> {
    const sourceIterator = !Array.isArray(arr)
        ? arr
        : (async function* () {
              yield* arr;
          })();
    const iter = sourceIterator[Symbol.asyncIterator]();
    type PushGenerator =
        | {
              type: "source";
              iter: typeof iter;
          }
        | {
              type: "generator";
              iter: AsyncGenerator<V, R, N>;
          };
    type PromiseGenerator = Map<
        number,
        Promise<
            | {
                  res: IteratorResult<AsyncGenerator<V, R, N>>;
                  type: "source";
                  iter: typeof iter;
                  index: number;
              }
            | {
                  res: IteratorResult<V, R>;
                  type: "generator";
                  iter: AsyncGenerator<V, R, N>;
                  index: number;
              }
        >
    >;
    const promises: PromiseGenerator = new Map();
    let promiseId = 0;
    const push_iter = (obj: PushGenerator) => {
        const index = promiseId;
        promiseId++;
        if (obj.type === "source") {
            const result = obj.iter.next().then((res) => ({
                ...obj,
                res,
                index,
            }));
            promises.set(index, result);
        } else if (obj.type === "generator") {
            const result = obj.iter.next().then((res) => ({
                ...obj,
                res,
                index,
            }));
            promises.set(index, result);
        }
    };
    push_iter({ iter, type: "source" });
    while (promises.size > 0) {
        const pending = Array.from(promises.values());
        const result = await Promise.race(pending);
        promises.delete(result.index);
        if (result.res.done) {
            continue;
        }
        push_iter(result);
        if (result.type === "source") {
            push_iter({ iter: result.res.value, type: "generator" });
        } else if (result.type === "generator") {
            yield result.res.value;
        }
    }
}
