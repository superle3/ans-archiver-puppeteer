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
