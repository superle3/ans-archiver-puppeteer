import { downloadZip } from "client-zip";
import { Session } from "./session/session";
import { BASE_URL, joinPath } from "./utils/world";
import { download_attempt } from "./webscraper/submission_attempt";
import { download_questions } from "./webscraper/download_questions";
import { download_current_results, get_courses_navigation } from "./webscraper/navigate";

function main(href: string) {
    return;
    setTimeout(() => {
        try {
            main_timeout(href);
        } catch (e) {
            console.log(e);
        }
    }, 100);
}
const DOWNLOAD_BUTTON_ID = "download_button_ans_archiver";
const PROGRESS_ELEMENT_ID = "download_progress_ans_archiver";
type ProgressTypes = "add" | "complete";
let progresses: Record<
    string,
    {
        [K in ProgressTypes]: number;
    }
> = {};
export let progresElement: HTMLElement;
export const progress_callback =
    (type: ProgressTypes, el: Element) => (event: { detail: string }) => {
        const detail = event.detail as string;
        progresses[detail] = progresses[detail] ?? {
            add: 0,
            complete: 0,
        };
        progresses[detail][type] += 1;
        const html =
            "<ul>" +
            Object.entries(progresses)
                .map(([key, value]) => {
                    return `<li> ${key}: ${value.complete}/${value.add}</li>`;
                })
                .join("") +
            "</ul>";
        el.innerHTML = html;
    };

function main_timeout(href: string) {
    if (
        !(
            href.includes("results") ||
            href.includes("grading/view") ||
            href.includes("grading/go_to") ||
            /\/assignments\/\d+(?!\/grading)/.test(href) ||
            /\/assignments(?!\/\d+)/.test(href) ||
            /\/courses\??/.test(href)
        )
    ) {
        return;
    }
    let downloadButton = document.getElementById(DOWNLOAD_BUTTON_ID);
    if (!downloadButton) {
        const toolbar = document.querySelector('section[role="toolbar"]')!;
        downloadButton = document.createElement("button");
        downloadButton.setAttribute(
            "class",
            "mdc-top-app-bar__action-item mdc-button mdc-button--white ml-2 ",
        );
        downloadButton.setAttribute("id", DOWNLOAD_BUTTON_ID);
        downloadButton.setAttribute("popovertarget", PROGRESS_ELEMENT_ID);
        // downloadButton.setAttribute("popovertargetaction", "show");
        downloadButton.appendChild(document.createTextNode("Download"));
        toolbar.appendChild(downloadButton);
    }
    let progressBar = document.getElementById(PROGRESS_ELEMENT_ID);
    if (!progressBar) {
        progressBar = document.createElement("div");
        progressBar.setAttribute("id", PROGRESS_ELEMENT_ID);
        progressBar.setAttribute("popover", "auto");
        downloadButton.append(progressBar);
        // progressBar.showPopover();
    }
    progresElement = progressBar;
    let downloading = false;
    downloadButton.addEventListener("click", async () => {
        if (downloading) {
            return;
        }
        progresses = {};
        // progressBar.style.display = "inline";
        downloading = true;
        const session = new Session(BASE_URL);
        const fetched_files = await Array.fromAsync(
            download_current_results(href, document, session),
        );
        // const all_files = await print_html_files(fetched_files);

        const zipfile = await downloadZip(
            fetched_files
                .filter((file) => !!file)
                .map((file) => ({
                    name: joinPath(file.directory, file.filename),
                    input: file.content,
                })),
        ).blob();
        const link = document.createElement("a");
        const link_href = URL.createObjectURL(zipfile);
        link.href = link_href;
        link.download = "archive.zip";
        link.click();
        link.remove();
        URL.revokeObjectURL(link_href);
        downloading = false;
        progressBar.hidePopover();
    });
}
// window.addEventListener("popstate", () => {
//     const href = window.location.href;
//     logger.info(href);
//     main(href);
// });

function watchHistoryEvents() {
    const { pushState, replaceState } = window.history;

    window.history.pushState = function (...args) {
        pushState.apply(window.history, args);
        window.dispatchEvent(new Event("pushState1"));
    };

    window.history.replaceState = function (...args) {
        replaceState.apply(window.history, args);
        window.dispatchEvent(new Event("replaceState1"));
    };

    window.addEventListener("popstate", () => console.log("popstate event"));
    window.addEventListener("replaceState1", () => console.log("replaceState event"));
    window.addEventListener("pushState1", () => console.log("pushState event"));
}
watchHistoryEvents();
let oldHref = window.location.href;
// window.addEventListener("pushState1", () => {
//     const href = window.location.href;
//     if (oldHref === href) return;
//     oldHref = href;
//     logger.info(href);
//     main(href);
// });
declare global {
    var ans_archiver: {
        download_attempt: typeof download_attempt;
        download_questions: typeof download_questions;
        get_courses_navigation: typeof get_courses_navigation;
        download_current_results: typeof download_current_results;
        fetch_html: (url: URL) => Promise<Document>;
    };
}

const session = new Session(BASE_URL);
window.ans_archiver = {
    download_attempt: (html: Document, url: URL) => download_attempt(html, url, session),
    download_questions: (html: Document, url: URL) =>
        download_questions(html, url, session),
    get_courses_navigation: () => get_courses_navigation(session),
    download_current_results: (href: string, html: Document) =>
        download_current_results(href, html, session),
    fetch_html: (url) => session.fetch_html(url),
};
