import type { Session } from "../session/session";
import type { Annotation } from "./submission_pdf";

// eslint-disable-next-line @typescript-eslint/no-explicit-any
type PyMuPDFDocument = any;

export async function annotate_pdf_pymudf(
    doc: PyMuPDFDocument,
    annotation_data: Annotation,
    html: Document,
    session: Session,
) {
    const content = annotation_data.content;
    const point_comments = content.filter((annotation) => annotation.type === "point");
    const drawings = content.filter((annotation) => annotation.type === "drawing");
    const page_numbers = new Set(content.map((comment) => comment.page).filter((t) => t));
    const pages = Object.fromEntries(
        Array.from(page_numbers).map((page) => [page, doc.getPage(page - 1)]),
    );

    for (const comment of point_comments) {
        const turbo_frame = html.querySelector(
            `turbo-frame[id="annotation_${comment.uuid}"]`,
        );
        if (!turbo_frame) {
            console.error(`turbo-frame not found for`, comment);
            continue;
        }
        const article = turbo_frame.querySelector("article");
        if (!article) {
            console.error(`article not found for`, comment);
            continue;
        }
        const page_count = comment.page;
        const { x, y } = comment;
        const page = pages[page_count];
        const text = article.textContent.trim().replace(/(["\\])/g, "\\$1");
        page.addTextAnnotation({ x, y }, text);
    }
    for (const drawing of drawings) {
        const page_count = drawing.page;
        const _width = drawing.width / 2;

        const parsed_color = session.parseColor(drawing.color);
        const color_rec = {
            r: parsed_color[0] / 255,
            g: parsed_color[1] / 255,
            b: parsed_color[2] / 255,
        };
        const page = pages[page_count];
        const lines = drawing.lines;
        for (let i = 0; i < lines.length - 1; i++) {
            const point1 = { x: lines[i][0], y: lines[i][1] };
            const point2 = { x: lines[i + 1][0], y: lines[i + 1][1] };
            page.drawLine(point1, point2, color_rec, drawing.width);
        }
    }
    return doc;
}
