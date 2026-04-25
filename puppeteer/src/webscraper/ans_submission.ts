import { BASE_URL } from "../utils";
import { logger } from "../utils";
import type { Session } from "../session";
import { get_submission, type FileInfo } from "./submissions";

type CourseInfo = {
    name: string;
    url: URL;
};

export async function get_assignments_from_course(
    course_info: CourseInfo,
    session: Session,
    course_url: URL,
): Promise<Promise<FileInfo>[]> {
    logger.debug(
        `Getting assignments for course ${course_info.name} from ${course_info.url}`,
    );
    const results = await session.get(course_info.url);
    const parser = new DOMParser();
    const html = parser.parseFromString(await results.text(), "text/html");
    const assignment_infos = Array.from(html.getElementsByTagName("a"))
        .map((element): null | URL => {
            const href = element.getAttribute("href");
            if (!href) return null;
            if (!href.startsWith(course_url.toString())) return null;
            if (!href.endsWith("go_to")) return null;
            return new URL(href, BASE_URL);
        })
        .filter((el) => el !== null);

    const assignments = assignment_infos.map(async (url, i) => {
        const response = await session.get(url);
        const html = parser.parseFromString(await response.text(), "text/html");
        return {
            i,
            html,
            info: assignment_infos[i],
        };
    });

    logger.debug(
        `Found ${assignment_infos.length} assignments for course ${course_info.name}`,
    );
    const tasks = assignments.map(
        async (promise): Promise<Promise<FileInfo>[] | null> => {
            const { html } = await promise;
            let assignment_result: URL | undefined = undefined;
            html.querySelectorAll("a").forEach((element) => {
                const href = element.getAttribute("href");
                if (!href || href.startsWith("/results/")) return;
                assignment_result = new URL(href, BASE_URL);
            });
            if (!assignment_result) {
                return null;
            }
            return await get_submission(assignment_result, session);
        },
    );
    return tasks;
}
