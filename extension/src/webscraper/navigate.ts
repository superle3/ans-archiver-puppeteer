import type { FileInfo } from "../../../extension/src/utils/types_utils";
import type { Session } from "../session/session";
import { BASE_URL, createBatchGenerator, joinPath } from "../utils/world";
import { get_answers, update_progress_bar } from "./submissions";

async function* download_grading(doc: Document, session: Session) {
    const results_href = doc.querySelector('a[href*="/results/"]')?.getAttribute("href");
    if (!results_href) {
        return;
    }
    const url = new URL(results_href, BASE_URL);
    const html = await session.fetch_html(url);
    yield* download_results(html, session);
}
async function* download_results(doc: Document, session: Session) {
    const el = doc.querySelector('a[href*="/grading/"]');
    if (!el) return;
    const url = new URL(el.getAttribute("href")!, BASE_URL);
    const dir = parse_title_from_results(doc);
    for await (const file of download_answer(url, session)) {
        yield {
            ...file,
            directory: joinPath(file.directory, dir),
        };
    }
}

export async function get_courses_navigation(session: Session) {
    const html = await session.fetch_html(BASE_URL);
    const href = html
        .querySelector('a[data-cy="university-courses-link"]')
        ?.getAttribute("href");
    if (!href) {
        throw new Error("Courses link not found");
    }
    const url = new URL(href, BASE_URL);
    return url;
}

export async function* download_current_results(
    href: string,
    doc: Document,
    session: Session,
): AsyncGenerator<FileInfo, void, unknown> {
    href = new URL(href).pathname;
    if (href === "") {
        const url = await get_courses_navigation(session);
        const html = await session.fetch_html(url);
        yield* download_current_results(url.origin + url.pathname, html, session);
    } else if (href.startsWith("/results")) {
        yield* download_results(doc, session);
    } else if (href.startsWith("/digital_test/results")) {
        yield* download_from_description(doc, session);
    } else if (/assignments\/\d+(?!\/grading)/.test(href)) {
        yield* download_from_description(doc, session);
    } else if (/assignments(?!\/\d+)|\/routing\/courses\/\d+$/.test(href)) {
        yield* download_from_assignments(doc, session);
    } else if (href.includes("grading/")) {
        yield* download_grading(doc, session);
    } else if (href.endsWith("courses")) {
        yield* download_from_courses(doc, session);
    } else if (href.startsWith("/digital_test/subsets")) {
        // not implemented
    } else {
        console.trace();
        console.error(`url not implemented href=${href}`);
    }
}
const parse_courses_from_navigation = async function* (
    doc: Document,
    session: Session,
): AsyncGenerator<{ href: string; name: string }, void, unknown> {
    let new_doc: Document = doc;
    while (true) {
        for (const el of new_doc.querySelectorAll('a[href^="/routing/courses/"]')) {
            const href = el.getAttribute("href");
            const course_name = el.textContent?.trim() || "unknown_course";
            if (href) {
                yield { href: new URL(href, BASE_URL).href, name: course_name };
            }
        }
        const more_pages_href = new_doc
            .querySelector("*[data-js-pagy-load-more]")
            ?.querySelector('a[href*="courses"]')
            ?.getAttribute("href");
        if (!more_pages_href) {
            break;
        }
        const url = new URL(more_pages_href, BASE_URL);
        new_doc = await session.fetch_html(url);
    }
};
async function* download_from_courses(doc: Document, session: Session) {
    const courses = new Set<string>();
    const course_names: string[] = [];
    const courseGenerators = async function* () {
        for await (const {
            href: course,
            name: course_name,
        } of parse_courses_from_navigation(doc, session)) {
            course_names.push(course_name);
            if (courses.has(course)) {
                continue;
            }
            courses.add(course);
            yield (async function* () {
                update_progress_bar("add", "courses");
                try {
                    const html = await session.fetch_html(new URL(course));
                    yield* await download_from_assignments(html, session);
                } finally {
                    update_progress_bar("complete", "courses");
                }
            })();
        }
    };
    yield* createBatchGenerator(courseGenerators());
}
function parse_title_from_results(doc: Document): string {
    const breadcrumbs = doc.querySelectorAll("li.breadcrumb-item-wrapper");
    if (!breadcrumbs || breadcrumbs.length < 3) {
        return "no_title_found";
    }
    const course = breadcrumbs[1]?.querySelector(".breadcrumb-item")?.textContent;
    const assignment_name =
        breadcrumbs[2]?.querySelector(".breadcrumb-item")?.textContent;
    if (!course || !assignment_name) {
        return "no_title_found";
    }
    return "/" + sanitize_directories([course, assignment_name]).join("/");
}
function sanitize_directory(dir: string): string {
    return dir.replace(/[\\/:?*"<>|]/g, "_");
}
function sanitize_directories(dirs: string[]): string[] {
    return dirs.map((dir) => sanitize_directory(dir));
}

async function* download_from_assignments(doc: Document, session: Session) {
    const generators = Array.from(doc.querySelectorAll('a[href*="/go_to"]'));
    const gen2 = generators.map((el) =>
        (async function* () {
            update_progress_bar("add", "assignments");
            const href = el.getAttribute("href")!;
            const url = new URL(href, BASE_URL);
            const response = await session.get(url);
            const content = await response.text();
            const parser = new DOMParser();
            const new_doc = parser.parseFromString(content, "text/html");
            // not an assignment page, more like a test. doesn't need to get downloaded.
            if (!response.url.includes("/results/")) {
                return;
            }
            yield* download_current_results(response.url, new_doc, session);
            update_progress_bar("complete", "assignments");
        })(),
    );
    yield* createBatchGenerator(gen2);
}

async function* download_from_description(doc: Document, session: Session) {
    const el = doc.querySelector('a[href*="/results/"]');
    const href = el?.getAttribute("href");
    if (!href) {
        return;
    }
    const results_href = new URL(href, BASE_URL);
    const response = await session.get(results_href);
    const content = await response.text();
    const parser = new DOMParser();
    const new_doc = parser.parseFromString(content, "text/html");
    yield* download_current_results(results_href.href, new_doc, session);
}
async function* download_answer(url: URL, session: Session) {
    yield* get_answers(new URL(url.href), session);
}
