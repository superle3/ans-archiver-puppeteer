import type { FileInfo } from "../../../extension/src/utils/types_utils";
import type { Session } from "../session";

export declare function parse_courses_from_navigation(
    doc: Document,
    session: Session,
): AsyncGenerator<{ href: string; name: string }, void, unknown>;

export declare function get_courses_navigation(session: Session): Promise<URL>;

export declare function download_current_results(
    url: string,
    doc: unknown,
    session: Session,
): AsyncGenerator<FileInfo, void, unknown>;
