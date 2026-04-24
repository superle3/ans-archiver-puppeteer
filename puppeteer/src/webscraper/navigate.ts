import type { Session } from "../session";
import { BASE_URL } from "../utils";
import type { FileInfo } from "./submissions";
import { update_progress_bar, get_answers } from "./submissions";

// async function print_html_files(files: FileInfo[]) {
//     const html_files = files.filter((file) =>
//         file.filename.endsWith(".html"),
//     ) as HTMLFileInfo[];
//     const printed_files: Array<PdfFileInfo | void> = await Promise.all(
//         html_files.map(async (file) => {
//             try {
//                 const pdf_file = await print_document(file.content);
//                 if (pdf_file) {
//                     pdf_file.filename = file.filename.replace(
//                         ".html",
//                         ".pdf",
//                     ) as PdfFileInfo["filename"];
//                     pdf_file.directory = file.directory;
//                     return pdf_file;
//                 }
//             } catch {}
//         }),
//     );
//     return [...printed_files.filter((file) => !!file), ...files];
// }
//

async function fetch_html(url: URL, session: Session) {
    const response = await session.get(url);
    const content = await response.text();
    const parser = new DOMParser();
    return parser.parseFromString(content, "text/html");
}

async function download_grading(doc: Document, session: Session) {
    const results_href = doc.querySelector('a[href*="/results/"]')?.getAttribute("href");
    if (!results_href) {
        return [];
    }
    const url = new URL(results_href, BASE_URL);
    const html = await fetch_html(url, session);
    return await download_results(html, session);
}
function joinPath(...paths: string[]): string {
    return paths.map((path) => path.replace(/^\/|\/?$/, "")).join("/");
}
async function download_results(doc: Document, session: Session): Promise<FileInfo[]> {
    const el = doc.querySelector('a[href*="/grading/"]');
    if (!el) return [];
    const url = new URL(el.getAttribute("href")!, BASE_URL);
    const files = await download_answer(url, session);
    const dir = parse_title_from_results(doc);
    return files.map((file) => ({
        ...file,
        directory: joinPath(file.directory, dir),
    }));
}
export async function download_current_results(
    href: string,
    doc: Document,
    session: Session,
): Promise<FileInfo[]> {
    href = new URL(href).pathname;
    let files: FileInfo[] = [];
    if (href.startsWith("/results")) {
        return await download_results(doc, session);
    } else if (href.startsWith("/digital_test/results")) {
        return await download_from_description(doc, session);
    } else if (/assignments\/\d+(?!\/grading)/.test(href)) {
        return await download_from_description(doc, session);
    } else if (/assignments(?!\/\d+)/.test(href)) {
        return await download_from_assignments(doc, session);
    } else if (href.includes("grading/")) {
        return await download_grading(doc, session);
    } else if (href.endsWith("courses")) {
        return await download_from_courses(doc, session);
    } else if (href.startsWith("/digital_test/subsets")) {
        // not implemented
        return [];
    } else {
        console.error(`url not implemented href=${href}`);
        return [];
    }
    return [...files, ...files_with_pdfs];
}
async function download_from_courses(
    doc: Document,
    session: Session,
): Promise<FileInfo[]> {
    const courses: string[] = [];
    let new_doc: Document = doc;
    while (true) {
        new_doc.querySelectorAll('a[href^="/routing/courses/"]').forEach((el) => {
            const href = el.getAttribute("href");
            if (href) {
                courses.push(new URL(href, BASE_URL).href);
            }
        });
        const more_pages_href = new_doc
            .querySelector("*[data-js-pagy-load-more]")
            ?.querySelector('a[href*="courses"]')
            ?.getAttribute("href");
        if (!more_pages_href) {
            break;
        }
        const url = new URL(more_pages_href, BASE_URL);
        new_doc = await fetch_html(url, session);
    }
    const files = await Promise.all(
        Array.from(new Set(courses)).map(async (course) => {
            update_progress_bar("add", "courses");
            const html = await fetch_html(new URL(course), session);
            const result = await download_from_assignments(html, session);
            update_progress_bar("complete", "courses");
            return result;
        }),
    );
    return files.flat().filter((file) => !!file);
}
function parse_title_from_results(doc: Document): string {
    const breadcrumbs = doc.querySelectorAll("li.breadcrumb-item-wrapper");
    if (!breadcrumbs || breadcrumbs.length < 3) {
        return "no_title_found";
    }
    const course = breadcrumbs.item(1).querySelector(".breadcrumb-item")?.textContent;
    const assignment_name = breadcrumbs
        .item(2)
        .querySelector(".breadcrumb-item")?.textContent;
    if (!course || !assignment_name) {
        return "no_title_found";
    }
    return "/" + sanitize_directories([course, assignment_name]).join("/");
}
function sanitize_directory(dir: string): string {
    return dir.replace(/[\\\/:\?\*\"\<\>\|]/g, "_");
}
function sanitize_directories(dirs: string[]): string[] {
    return dirs.map((dir) => sanitize_directory(dir));
}

async function download_from_assignments(doc: Document, session: Session) {
    const files: Promise<(FileInfo | void)[]>[] = [];
    doc.querySelectorAll('a[href*="/go_to"').forEach((el) =>
        files.push(
            (async () => {
                update_progress_bar("add", "assignments");
                const href = el.getAttribute("href")!;
                const url = new URL(href, BASE_URL);
                const response = await session.get(url);
                const content = await response.text();
                const parser = new DOMParser();
                const new_doc = parser.parseFromString(content, "text/html");
                console.log(response.url);
                const files = await download_current_results(
                    response.url,
                    new_doc,
                    session,
                );
                update_progress_bar("complete", "assignments");
                return files;
            })(),
        ),
    );
    const await_files = await Promise.all(files);
    return await_files.flat().filter((file) => !!file);
}

async function download_from_description(doc: Document, session: Session) {
    const el = doc.querySelector('a[href*="/results/"');
    const href = el?.getAttribute("href");
    if (!href) {
        return [];
    }
    const results_href = new URL(href, BASE_URL);
    const response = await session.get(results_href);
    const content = await response.text();
    const parser = new DOMParser();
    const new_doc = parser.parseFromString(content, "text/html");
    return await download_current_results(results_href.href, new_doc, session);
}
// console.log(answers[0]);
async function download_answer(url: URL, session: Session) {
    return await get_answers(new URL(url.href), session);
}
