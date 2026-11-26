import type { Session } from "../session/session";
import type { HTMLFileInfo } from "../utils/types_utils";
import { logger } from "../utils/world";
import { download_html_urls } from "./download_html_urls";

export async function download_questions(
    html: Document,
    url: URL,
    session: Session,
): Promise<HTMLFileInfo[]> {
    url = new URL(url);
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
    const intermediate = question_links.map(async function (link: string) {
        if (link === current_id) {
            return html;
        } else {
            const url = new URL(link, url_no_id);
            const html = await session.fetch_html(url);
            return html;
        }
    });
    const results = await Promise.all(intermediate);
    const schemes = {
        "data-js-grading-panel": grading_scheme_v1,
        "data-js-review-panel": grading_scheme_v2,
    } as const;
    for (const question_html of results) {
        for (const [query, callback] of Object.entries(schemes)) {
            const grading_panel = question_html.querySelector(`div[${query}]`);
            if (!grading_panel) {
                continue;
            }
            callback(main, grading_panel);
            break;
        }
    }
    return [
        {
            filename: "grading_panel",
            content: page.documentElement.outerHTML,
            directory: "",
            type: "html",
        },
        // {
        //     filename: "grading_panel_base64",
        //     content: (await download_html_urls(page, session)).documentElement.outerHTML,
        //     directory: "",
        //     type: "html",
        // },
    ];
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
        headTag.replaceChildren(...originalHeadTag.children);
    }
    const crfs_token_node = headTag.querySelector('meta[name="csrf-token"][content]');
    if (crfs_token_node) {
        crfs_token_node.remove();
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
export function grading_scheme_v1(main: HTMLElement, grading_panel: Element) {
    grading_panel
        .querySelectorAll('[value][name="authenticity_token"]')
        .forEach((node) => {
            console.log(node);
            node.remove();
        });
    main.appendChild(grading_panel as unknown as Node);
}
export function grading_scheme_v2(main: HTMLElement, grading_panel: Element) {
    grading_panel
        .querySelectorAll('[value][name="authenticity_token"]')
        .forEach((node) => {
            console.log(node);
            node.remove();
        });
    main.appendChild(grading_panel as unknown as Node);
}
