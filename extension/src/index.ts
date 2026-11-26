import { downloadZip } from "client-zip";
import { Session } from "./session/session";
import { BASE_URL, joinPath, logger } from "./utils/world";
import { download_attempt } from "./webscraper/submission_attempt";
import { download_questions } from "./webscraper/download_questions";
import { download_current_results, get_courses_navigation } from "./webscraper/navigate";
import type { FileInfo } from "./utils/types_utils";

function main(href: string, puppeteer: boolean) {
    setTimeout(() => {
        try {
            main_timeout(href, puppeteer);
        } catch (e) {
            console.log(e);
        }
    }, 100);
}

const cssInjection = `#download_button_ans_archiver {
    anchor-name: --ans-archiver;
}

#download_progress_ans_archiver {
    position-anchor: --ans-archiver;
    position: absolute;
    position-area: bottom span-all;
    border-color: green;
}

div#download_progress_ans_archiver > ul {
    list-style-position: inside;
}
div#download_progress_ans_archiver > ul > li {
    display: list-item;
}
`;
const DOWNLOAD_BUTTON_ID = "download_button_ans_archiver";
const PROGRESS_ELEMENT_ID = "download_progress_ans_archiver";
const BUTTON_CONTAINER_ID = "button_container_ans_archiver";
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
        if (!progresElement) return;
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

function main_timeout(href: string, puppeteer: boolean) {
    if (
        !(
            href.includes("results") ||
            href.includes("grading/view") ||
            href.includes("grading/go_to") ||
            /\/assignments\/\d+(?!\/grading)/.test(href) ||
            /\/assignments(?!\/\d+)/.test(href) ||
            /\/courses\??/.test(href) ||
            href === BASE_URL.toString()
        )
    ) {
        return;
    }
    const buttonContainerCached = document.getElementById(BUTTON_CONTAINER_ID);
    if (buttonContainerCached) {
        buttonContainerCached.remove();
    }
    const buttonContainer = document.createElement("div");
    buttonContainer.setAttribute("id", BUTTON_CONTAINER_ID);
    const style = document.createElement("style");
    style.textContent = cssInjection;
    buttonContainer.appendChild(style);
    const toolbar = document.querySelector('section[role="toolbar"]')!;
    toolbar.appendChild(buttonContainer);
    const downloadButton = document.createElement("button");
    downloadButton.setAttribute(
        "class",
        "mdc-top-app-bar__action-item mdc-button mdc-button--white ml-2 ",
    );
    downloadButton.setAttribute("id", DOWNLOAD_BUTTON_ID);
    downloadButton.setAttribute("popovertarget", PROGRESS_ELEMENT_ID);
    // downloadButton.setAttribute("popovertargetaction", "show");
    downloadButton.appendChild(document.createTextNode("Download"));
    buttonContainer.appendChild(downloadButton);
    const progressBar = document.createElement("div");
    progressBar.setAttribute("id", PROGRESS_ELEMENT_ID);
    progressBar.setAttribute("popover", "auto");
    downloadButton.append(progressBar);
    progresElement = progressBar;
    let downloading = false;
    if (puppeteer) {
        const exit = document.createElement("button");
        exit.textContent = "Exit Puppeteer Mode";
        exit.className = "mdc-button mdc-button--white ml-2";
        exit.addEventListener("click", () => {
            window.dispatchEvent(new CustomEvent("exit_puppeteer_mode"));
            locationStateWatcher.normal();
            window.close();
        });
        buttonContainer.appendChild(exit);
    }
    downloadButton.addEventListener("click", async () => {
        if (downloading) {
            return;
        }
        progresses = {};
        progressBar.style.display = "inline";
        downloading = true;
        const session = new Session(BASE_URL);
        if (puppeteer) {
            for await (const file of download_current_results(href, document, session)) {
                window.dispatchEvent(
                    new CustomEvent("file_downloaded", { detail: file }),
                );
            }
            downloading = false;
            progressBar.replaceChildren();
            return;
        } else {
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
        }
    });
}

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
class LocationStateWatcher {
    private oldHref: string;
    private readonly pushStateListener = () => this.pushState(false);
    private readonly popStateListener = () => this.popState(false);
    private readonly pushStateListenerPuppeteer = () => this.pushState(true);
    private readonly popStateListenerPuppeteer = () => this.popState(true);
    constructor() {
        this.oldHref = window.location.href;
        window.addEventListener("pushState1", this.pushStateListener);
        window.addEventListener("popstate", this.popStateListener);
    }

    public puppeteer() {
        window.removeEventListener("pushState1", this.pushStateListener);
        window.removeEventListener("popstate", this.popStateListener);
        window.addEventListener("pushState1", this.pushStateListenerPuppeteer);
        window.addEventListener("popstate", this.popStateListenerPuppeteer);
        main(this.oldHref, true);
    }

    public normal() {
        window.removeEventListener("pushState1", this.pushStateListenerPuppeteer);
        window.removeEventListener("popstate", this.popStateListenerPuppeteer);
        window.addEventListener("pushState1", this.pushStateListener);
        window.addEventListener("popstate", this.popStateListener);
        main(this.oldHref, false);
    }

    private pushState(puppeteer: boolean) {
        const href = window.location.href;
        if (this.oldHref === href) return;
        this.oldHref = href;
        logger.info(href);
        main(href, puppeteer);
    }
    private popState(puppeteer: boolean) {
        const href = window.location.href;
        logger.info(href);
        main(href, puppeteer);
    }
}
const locationStateWatcher = new LocationStateWatcher();
async function* puppetter_await_download_button(): AsyncGenerator<
    FileInfo,
    void,
    unknown
> {
    locationStateWatcher.puppeteer();
    const abort = new AbortController();
    let exit = false;
    window.addEventListener("exit_puppeteer_mode", () => {
        exit = true;
        abort.abort();
    });
    const createPromiseForFile = () =>
        new Promise<FileInfo>((resolve, reject) => {
            window.addEventListener(
                "file_downloaded",
                (event) => {
                    resolve((event as CustomEvent<FileInfo>).detail);
                },
                { signal: abort.signal, once: true },
            );
            abort.signal.addEventListener("abort", () => {
                reject(new Error("Aborted"));
            });
        });
    let file = createPromiseForFile();
    while (!exit) {
        const temp_file = file;
        file = file.then(createPromiseForFile);
        try {
            yield await temp_file;
        } catch (e) {
            return;
        }
    }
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
    puppetter_await_download_button,
};
