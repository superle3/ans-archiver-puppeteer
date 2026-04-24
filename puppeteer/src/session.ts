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
    delay_ms: number = 10;
    last_request_time: number = 0;
    page: Page;

    constructor(base_url: string | URL, default_headers: HeadersInit = {}, page: Page) {
        this.base_url = typeof base_url === "string" ? new URL(base_url) : base_url;
        this.default_headers = default_headers;
        this.page = page;
    }

    async _fetch(...args: Parameters<typeof fetch>) {
        return await fetch(...args);
    }
    async fetch(...args: Parameters<typeof fetch>) {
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

    async evaluate(...args: Parameters<Page["evaluate"]>) {
        return await this.page.evaluate(...args);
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
