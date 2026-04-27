import type { download_questions } from "../webscraper/download_questions";
import type {
    get_courses_navigation,
    download_current_results,
} from "../webscraper/navigate";
import type { download_attempt } from "../webscraper/submission_attempt";
import type { Annotation } from "../webscraper/submission_pdf";

export type HrefResponse = {
    href: typeof window.location.href;
    id: number;
};
export function isObject(obj: unknown): obj is object {
    return typeof obj === "object" && obj !== null;
}
export function hasKeys(
    obj: object,
    keys: string[],
): obj is {
    [k in (typeof keys)[number]]: unknown;
} {
    return keys.every((key) => key in obj);
}

export function isRecord(
    obj: unknown,
    keys: string[],
): obj is {
    [k in (typeof keys)[number]]: unknown;
} {
    return isObject(obj) && keys.every((key) => key in obj);
}

export type HTMLFileInfo = {
    filename: string;
    type: "html";
    content: string;
    directory: string;
};
export type FileInfo = HTMLFileInfo | PdfFileInfo;
export type PdfFileInfo = {
    filename: string;
    content: string;
    directory: string;
    annotations: Annotation;
    type: "pdf";
};
export function update_progress_bar(...args: any[]) {}

declare global {
    var ans_archiver: {
        download_attempt: (
            html: Document,
            url: URL,
        ) => ReturnType<typeof download_attempt>;
        download_questions: (
            html: Document,
            url: URL,
        ) => ReturnType<typeof download_questions>;
        get_courses_navigation: () => ReturnType<typeof get_courses_navigation>;
        download_current_results: (
            href: string,
            html: Document,
        ) => ReturnType<typeof download_current_results>;
        fetch_html: (url: URL) => Promise<Document>;
        puppetter_await_download_button: () => AsyncGenerator<FileInfo, void, unknown>;
    };
    var ans_archiver_file_downloader: AsyncGenerator<FileInfo, void, unknown>;
}
