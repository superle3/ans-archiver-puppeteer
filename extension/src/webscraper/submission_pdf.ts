import * as v from "valibot";
import type { Session } from "../session/session";
import type { PdfFileInfo } from "../utils/types_utils";
import { BASE_URL, logger } from "../utils/world";
import * as v from "valibot";
import * as v from "valibot";

export async function download_pdf(
    pdf_url: URL,
    html: Document,
    session: Session,
): Promise<PdfFileInfo> {
    const filename =
        pdf_url.searchParams.get("filename")?.replace(/\.pdf$/, "") ?? "attempt_scan";
    const [raw_pdf_content, annotations] = await Promise.all([
        session.get_blob(pdf_url),
        get_annotations_from_html(html, pdf_url, session),
    ]);
    const base64 = await new Promise((resolve: (base64: string) => void) => {
        const reader = new FileReader();
        reader.onload = () => {
            const result = reader.result as string;
            const base64 = result.split(",")[1] as string;
            resolve(base64);
        };
        reader.readAsDataURL(raw_pdf_content);
    });
    return {
        filename,
        directory: "",
        content: base64,
        annotations,
        type: "pdf",
    };
}
async function get_annotations_from_html(doc: Document, url: URL, session: Session) {
    /*
     <button type="button" class="mdc-tab mdc-tab--active" role="tab" aria-selected="true" tabindex="0" data-js-file-tab="" data-upload-id="73145982" data-url="https://a63fc9274b185e0d98c4317d5fe620ab.objectstore.eu/ans/42-815264-374691%2Fexams%2F5839214-64731528.pdf?temp_url_sig=6d27c8fa0e414cbb9a82551d2aef76043cb14e77&amp;temp_url_expires=1812047395&amp;filename=5839214-64731528-e718bd42.pdf" data-file-type="pdf" data-file-extension=".pdf" data-downloadable="false" data-pages-with-annotations="[2,7,11,16,21,24,29,31]" data-rotation="0" data-mdc-auto-init="MDCTab" data-action="click-&gt;annotations-panel#clearPanel click-&gt;annotations-panel#showButton click-&gt;annotations#refreshPanel" data-page="[7,16,29]" data-position-start="41.7326"><span class="mdc-tab__content"><h2 class="f6 mdc-tab__text-label--truncate">Result</h2></span><span class="mdc-tab-indicator"><span class="mdc-tab-indicator__content mdc-tab-indicator__content--underline"></span></span><span class="mdc-tab__ripple"></span></button>

        */
    const annotation_html = doc.querySelector(
        `button[data-pages-with-annotations][data-url="${url.href}"][data-upload-id]`,
    );
    const empty = { content: [], upload_id: -1 };
    if (!annotation_html) {
        logger.error("empty");
        return empty;
    }
    const pages_with_annotations: number[] = JSON.parse(
        annotation_html.getAttribute("data-pages-with-annotations")!,
    );
    if (!pages_with_annotations.length) {
        return empty;
    }
    const data_upload_id = annotation_html.getAttribute("data-upload-id")!;
    const request_url = new URL(`uploads/${data_upload_id}/annotations`, BASE_URL);
    const response = await session.get(request_url);
    try {
        const annotation_data = v.safeParse(AnnotationSchema, {
            annotations: await response.json(),
            document: doc.documentElement,
        } satisfies v.InferInput<typeof AnnotationSchema>);
        if (annotation_data.success) {
            annotation_data.output.content.forEach((el) => {
                if (el.type !== "drawing" && el.type !== "point") {
                    logger.info(
                        `Unknown annotation type: ${el["type"]}, it won't be added. Add an issue if you want it to be supported!, fromURL=${url}`,
                    );
                    logger.debug(JSON.stringify(el, null, 2));
                }
            });
            logger.info("annotations", annotation_data.output.content);

            return annotation_data.output;
        } else {
            logger.error("validating failed", annotation_data.issues);
            return empty;
        }
    } catch (e) {
        logger.error(
            `Failed to get annotations JSON for url=${request_url}, ${pages_with_annotations}, fromUrl=${url}`,
        );
        console.error(e);
        return empty;
    }
}
export const AnnotationSchema = v.pipe(
    v.object({
        annotations: v.record(v.string(), v.unknown()),
        document: v.instance(Element),
    }),
    v.transform(({ annotations, document }) => {
        const parsed_annotations = v.parse(AnnotationDataSchema, annotations);
        const transformed_annotations = parsed_annotations.content.map((el) => {
            if (el.type === "point") {
                const uuid = el.uuid;
                const turbo_frame = document.querySelector(
                    `turbo-frame#annotation_${uuid}`,
                );
                const content = turbo_frame?.querySelector("article")?.textContent ?? "";
                return { ...el, text: content };
            } else if (el.type === "drawing") {
                const parsed_color = parseColor(el.color);
                return {
                    ...el,
                    color: parsed_color,
                };
            } else {
                return el;
            }
        });
        return { ...parsed_annotations, content: transformed_annotations };
    }),
);
export type Annotation = v.InferOutput<typeof AnnotationSchema>;

export const AnnotationDataSchema = v.looseObject({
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
function parseColor(input: string) {
    const div = document.createElement("div");
    div.style.color = input;
    const color = div.style.color;
    div.remove();
    const m = color
        .replace(/^rgba?\(([^)]+)\)$/, "$1")
        .split(",")
        .map((x, i) => {
            if (i < 3) {
                const parsed = parseInt(x.trim(), 10) / 255;
                return isNaN(parsed) ? 0 : parsed;
            } else {
                return parseFloat(x.trim());
            }
        });
    if (!m || m.length < 3) {
        throw new Error("Colour " + input + " could not be parsed." + m);
    } else {
        return m;
    }
}
