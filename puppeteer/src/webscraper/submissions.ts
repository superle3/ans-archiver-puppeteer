import * as v from "valibot";
import type { Session } from "../session";
import { BASE_URL, createBatchGenerator } from "../utils";
import { logger } from "../utils";
import type { Element } from "domparser-rs";
import { DOMParser } from "domparser-rs";
import { download_attempt } from "./submission_attempt";

export type ProgressTypes = "add" | "complete";
export async function* get_submission(
    url: URL,
    session: Session,
): AsyncGenerator<FileInfo> {
    const response = await session.get(url);
    const content = await response.text();
    const parser = new DOMParser();
    const html = parser.parseFromString(content, "text/html");
    const href = html.querySelector('a[href*="/grading/view"]')?.getAttribute("href");
    if (!href) {
        logger.debug("error");
        return;
    }
    const assignment_link = new URL(href, BASE_URL);
    yield* get_answers(assignment_link, session);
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
    content: Blob;
    directory: string;
    annotations: Annotation;
};
export const upgrade_types = {
    attempt_pdf: "Attemps as pdfs",
    attempt_html: "Attemps as html",
    questions: "Questions",
    courses: "Courses",
    assignments: "Assignments",
} as const;

export async function push_progress<T>(
    identifier: keyof typeof upgrade_types,
    promise: Promise<T>,
) {
    update_progress_bar("add", identifier);
    const result = await promise;
    update_progress_bar("complete", identifier);
    return result;
}

const progress_callback =
    (_type: ProgressTypes, _element?: HTMLElement) => (_obj: { detail: string }) => {
        return;
    };

export function update_progress_bar(
    type: ProgressTypes,
    identifier: keyof typeof upgrade_types,
) {
    progress_callback(type)({ detail: upgrade_types[identifier] });
}

export async function* get_answers(url: URL, session: Session): AsyncGenerator<FileInfo> {
    const url_no_query = new URL(url.pathname, url.origin);
    const response = await session.get(url_no_query);
    const parser = new DOMParser();
    const content = await response.text();
    const html = parser.parseFromString(content, "text/html");
    // const question_task = push_progress(
    //     "questions",
    //     download_questions(html, url_no_query, session),
    // );
    const question_task = download_questions(html, url_no_query, session);
    const answer_task = download_attempt(html, url_no_query, session);
    yield* createBatchGenerator([question_task, answer_task]);
}

export const AnnotationSchema = v.looseObject({
    upload_id: v.number(),
    content: v.array(
        v.variant("type", [
            v.object({
                class: v.literal("Annotation"),
                uuid: v.string(),
                page: v.number(),
                can_edit: v.boolean(),
                can_comment: v.boolean(),
                type: v.literal("drawing"),
                width: v.number(),
                color: v.string(),
                lines: v.array(v.tuple([v.number(), v.number()])),
            }),
            v.object({
                class: v.literal("Annotation"),
                uuid: v.string(),
                page: v.number(),
                can_edit: v.boolean(),
                can_comment: v.boolean(),
                type: v.literal("point"),
                x: v.number(),
                y: v.number(),
            }),
        ]),
    ),
});
export type Annotation = v.InferOutput<typeof AnnotationSchema>;
async function* download_questions(
    html: Document,
    url: URL,
    session: Session,
): AsyncGenerator<HTMLFileInfo, void, unknown> {
    const current_id = url.pathname.match(/\/(\d+)\/?$/)![1];
    const url_no_id = new URL(url.pathname.replace(/\/\d+\/?$/, "/"), url.origin);
    const questions = html.querySelectorAll('div[data-cy="submission-button"]');
    const { page, main } = createAnswerHtml(html);
    const question_links: string[] = [];
    questions.forEach((element) => {
        const link = element
            .querySelector("a[data-submission-id]")
            ?.getAttribute("data-submission-id") as string;
        question_links.push(link);
    });
    const parser = new DOMParser();
    const intermediate = question_links.map(async function* (link: string) {
        if (link === current_id) {
            yield html;
        } else {
            const url = new URL(link, url_no_id);
            const response = await session.get(url);
            yield parser.parseFromString(await response.text(), "text/html");
        }
    });
    const results = createBatchGenerator(intermediate);
    const schemes = {
        "data-js-grading-panel": grading_scheme_v1,
        "data-js-review-panel": grading_scheme_v2,
    } as const;
    for await (const question_html of results) {
        for (const [query, callback] of Object.entries(schemes)) {
            const grading_panel = question_html.querySelector(`div[${query}]`);
            if (!grading_panel) {
                continue;
            }
            callback(main, grading_panel);
            break;
        }
    }
    yield {
        filename: "grading_panel",
        content: page.documentElement!.outerHTML,
        directory: "",
        type: "html",
    };
}

export function createAnswerHtml(htmlDoc: Document) {
    // Create new document structure
    const htmlPage = new DOMParser().parseFromString(
        "<!DOCTYPE html><html><head></head><body></body></html>",
        "text/html",
    );
    const htmlTag = htmlPage.querySelector("html")!;

    const headTag = htmlPage.querySelector("head")!;
    const bodyTag = htmlPage.querySelector("body")!;

    const mainTag = htmlPage.createElement("main");

    bodyTag.appendChild(mainTag);

    // Copy original head contents
    const originalHeadTag = htmlDoc.querySelector("head");
    if (!originalHeadTag) {
        logger.warn(
            "Javascript and css assets not found, page may not render correctly.",
        );
    } else {
        originalHeadTag?.children.forEach((child) => headTag.appendChild(child));
    }
    const utf8_encode = htmlPage.createElement("meta") as unknown as Element;
    utf8_encode.setAttribute("charset", "utf-8");
    headTag.appendChild(utf8_encode);

    // Append inline styles
    const styleTag = htmlPage.createElement("style");
    styleTag.textContent = `
        body { 
            padding: 2rem; 
        }
        @media print {
            body {
                padding: 2cm;
            }
        }
        @media (max-width: 420px) {
            body {
                padding: 0 2rem;
            }
        }
    `;
    headTag.appendChild(styleTag);

    // Copy original body attributes
    const originalBodyTag = htmlDoc.querySelector("body");
    if (!originalBodyTag) {
        logger.warn(
            "body tag not found, attributes may be missing and page may not render correctly.",
        );
    } else {
        for (const name of originalBodyTag.getAttributeNames()) {
            const value = originalBodyTag.getAttribute(name)!;
            bodyTag.setAttribute(name, value);
        }
    }
    const i18n_temp_div = htmlPage.createElement("div");
    i18n_temp_div.setAttribute("data-js-i18n", "");
    i18n_temp_div.setAttribute("data-default-locale", "nl");
    i18n_temp_div.setAttribute("data-locale", "nl");
    const i18n = htmlDoc.querySelector("div[data-js-i18n]") ?? i18n_temp_div;
    bodyTag.appendChild(i18n as unknown as Element);

    // Return object matching AnswerHtml structure
    return {
        html: htmlTag,
        body: bodyTag,
        main: mainTag as unknown as HTMLElement,
        head: headTag,
        page: htmlPage,
    };
}
function grading_scheme_v1(main: HTMLElement, grading_panel: Element) {
    main.appendChild(grading_panel as unknown as Node);
}
function grading_scheme_v2(main: HTMLElement, grading_panel: Element) {
    main.appendChild(grading_panel as unknown as Node);
}
