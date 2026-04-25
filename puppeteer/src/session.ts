import type { Page } from "puppeteer-core";

type SerializedResponse = {
    body: string;
    headers: [string, string][];
    ok: boolean;
    status: number;
    statusText: string;
    url: string;
};

class PageResponse {
    body: string;
    headers: Headers;
    ok: boolean;
    status: number;
    statusText: string;
    url: string;

    constructor(response: SerializedResponse) {
        this.body = response.body;
        this.headers = new Headers(response.headers);
        this.ok = response.ok;
        this.status = response.status;
        this.statusText = response.statusText;
        this.url = response.url;
    }

    async text() {
        return this.body;
    }

    async json() {
        return JSON.parse(this.body) as unknown;
    }

    async arrayBuffer() {
        return new TextEncoder().encode(this.body).buffer;
    }
}

export class Session {
    base_url: URL;
    default_headers: HeadersInit;
    ready: Promise<void> = Promise.resolve();
    delay_ms: number = 1;
    last_request_time: number = 0;
    page: Page;
    requests = 0;
    start_time = performance.now();

    constructor(base_url: string | URL, default_headers: HeadersInit = {}, page: Page) {
        this.base_url = typeof base_url === "string" ? new URL(base_url) : base_url;
        this.default_headers = default_headers;
        this.page = page;
    }

    async fetch_html(url: URL) {
        const response = await this.get(url);
        const content = await response.text();
        const parser = new DOMParser();
        return parser.parseFromString(content, "text/html");
    }

    async parseColor(input: string) {
        return await this.page.evaluateHandle((input: string) => {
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

    stats() {
        const elapsed_time = (performance.now() - this.start_time) / 1000;
        console.log(`Total requests: ${this.requests}`);
        console.log(`Elapsed time: ${elapsed_time.toFixed(2)} seconds`);
        console.log(
            `Average time per request: ${(elapsed_time / this.requests).toFixed(2)} seconds`,
        );
        // requests/second
        console.log(`Requests per second: ${(this.requests / elapsed_time).toFixed(2)}`);
    }

    async _fetch(...args: Parameters<typeof fetch>) {
        return await fetch(...args);
    }
    async fetch(...args: Parameters<typeof fetch>) {
        this.requests++;
        // const redOpen = "\x1b[31m";
        // const redClose = "\x1b[0m";
        // console.log(`${redOpen}${this.requests++}${redClose}`);
        const [url, requestInit] = args;
        const response = await this.page.evaluate(
            async ([requestUrl, requestOptions]) => {
                const pageResponse = await fetch(requestUrl, requestOptions);
                const body = await pageResponse.text();

                return {
                    body,
                    headers: [...pageResponse.headers.entries()],
                    ok: pageResponse.ok,
                    status: pageResponse.status,
                    statusText: pageResponse.statusText,
                    url: pageResponse.url,
                } satisfies SerializedResponse;
            },
            [url.toString(), requestInit] as const,
        );

        return new PageResponse(response);
    }
    async get(endpoint: string | URL, options: RequestInit = {}) {
        return await this.request(endpoint, { ...options, method: "GET" });
    }
    async get_blob(endpoint: string | URL, options: RequestInit = {}) {
        return await this.page.evaluate(
            async ([requestUrl, requestOptions]) => {
                const response = await fetch(requestUrl, requestOptions);
                const blob = await response.blob();
                return blob;
            },
            [endpoint.toString(), options] as const,
        );
    }

    async request(endpoint: string | URL, options: RequestInit = {}) {
        this.ready = this.ready.then(() => {
            const wait_time = Math.max(
                this.last_request_time + this.delay_ms - performance.now(),
                0,
            );
            return new Promise((resolve) => {
                setTimeout(resolve, wait_time);
            });
        });
        await this.ready;
        this.last_request_time = performance.now();
        const url = new URL(endpoint, this.base_url);
        const merge_headers = new Headers(this.default_headers);
        if (options.headers) {
            Object.entries(options.headers).forEach(([key, value]) => {
                merge_headers.set(key, value);
            });
        }
        const response = await this.fetch(url, {
            ...options,
            headers: Object.fromEntries(merge_headers.entries()),
        });
        return response;
    }
}
