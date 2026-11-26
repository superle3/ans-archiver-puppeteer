import type { Session } from "../session/session";
import type { FileInfo } from "../../../extension/src/utils/types_utils";
import { logger, BASE_URL, createBatchGenerator } from "../utils/world";
import { download_questions } from "./download_questions";
import { download_attempt } from "./submission_attempt";
import { progresElement, progress_callback } from "../index";

export type ProgressTypes = "add" | "complete";
export async function* get_submission(
    url: URL,
    session: Session,
): AsyncGenerator<FileInfo> {
    const html = await session.fetch_html(url);
    const href = html.querySelector('a[href*="/grading/view"]')?.getAttribute("href");
    if (!href) {
        logger.debug("error");
        return;
    }
    const assignment_link = new URL(href, BASE_URL);
    yield* get_answers(assignment_link, session);
}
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

export function update_progress_bar(
    type: ProgressTypes,
    identifier: keyof typeof upgrade_types,
) {
    progress_callback(type, progresElement)({ detail: upgrade_types[identifier] });
}

export async function* get_answers(url: URL, session: Session): AsyncGenerator<FileInfo> {
    const url_no_query = new URL(url.pathname, url.origin);
    const html = await session.fetch_html(url_no_query);
    const html_str = html.documentElement.outerHTML;
    const html_doc = new DOMParser().parseFromString(html_str, "text/html");
    const question_task = push_progress(
        "questions",
        download_questions(html, url_no_query, session),
    );
    const answer_task = download_attempt(html_doc, url_no_query, session);
    const tasks: Promise<FileInfo[] | FileInfo | null>[] = [question_task, answer_task];
    const iter = race_tasks(tasks);
    for await (const task of iter) {
        if (!task) {
            continue;
        }
        if (Array.isArray(task)) {
            yield* task;
        } else {
            yield task;
        }
    }
}

async function* race_tasks<T>(tasks: Promise<T>[]): AsyncGenerator<T> {
    const results = new Map(
        tasks.map((v, i) => [i, v.then((result) => [i, result] as const)]),
    );
    while (results.size > 0) {
        const [i, winner] = await Promise.race(results.values());
        results.delete(i);
        yield winner;
    }
}
