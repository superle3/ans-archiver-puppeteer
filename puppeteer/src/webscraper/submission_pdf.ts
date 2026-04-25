import { BASE_URL, logger } from "../utils";
import type { Session } from "../session";
import type { Annotation, PdfFileInfo } from "./submissions";
import { AnnotationSchema } from "./submissions";
import * as v from "valibot";

export async function* download_pdf(
    pdf_url: URL,
    html: Document,
    session: Session,
): AsyncGenerator<PdfFileInfo> {
    const filename =
        pdf_url.searchParams.get("filename")?.replace(/\.pdf$/, "") ?? "attempt_scan";
    const [raw_pdf_content, annotations] = await Promise.all([
        session.get_blob(pdf_url),
        get_annotations_from_html(html, pdf_url, session),
    ]);
    yield {
        filename,
        directory: "",
        content: raw_pdf_content,
        annotations,
    };
}
async function get_annotations_from_html(
    doc: Document,
    url: URL,
    session: Session,
): Promise<Annotation> {
    /*
     <button type="button" class="mdc-tab mdc-tab--active" role="tab" aria-selected="true" tabindex="0" data-js-file-tab="" data-upload-id="73145982" data-url="https://a63fc9274b185e0d98c4317d5fe620ab.objectstore.eu/ans/42-815264-374691%2Fexams%2F5839214-64731528.pdf?temp_url_sig=6d27c8fa0e414cbb9a82551d2aef76043cb14e77&amp;temp_url_expires=1812047395&amp;filename=5839214-64731528-e718bd42.pdf" data-file-type="pdf" data-file-extension=".pdf" data-downloadable="false" data-pages-with-annotations="[2,7,11,16,21,24,29,31]" data-rotation="0" data-mdc-auto-init="MDCTab" data-action="click-&gt;annotations-panel#clearPanel click-&gt;annotations-panel#showButton click-&gt;annotations#refreshPanel" data-page="[7,16,29]" data-position-start="41.7326"><span class="mdc-tab__content"><h2 class="f6 mdc-tab__text-label--truncate">Result</h2></span><span class="mdc-tab-indicator"><span class="mdc-tab-indicator__content mdc-tab-indicator__content--underline"></span></span><span class="mdc-tab__ripple"></span></button>

        */
    const annotation_html = doc.querySelector(
        `button[data-pages-with-annotations][data-url="${url.href}"][data-upload-id]`,
    );
    const empty = { content: [], upload_id: -1 };
    if (!annotation_html) {
        console.error("empty");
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
        const annotation_data = v.safeParse(AnnotationSchema, await response.json());
        if (annotation_data.success) {
            annotation_data.output.content.forEach((el) => {
                if (el.type !== "drawing" && el.type !== "point") {
                    logger.info(
                        `Unknown annotation type: ${el["type"]}, it won't be added. Add an issue if you want it to be supported!, fromURL=${url}`,
                    );
                    logger.debug(JSON.stringify(el, null, 2));
                }
            });
            return annotation_data.output;
        } else {
            console.error("validating failed", annotation_data.issues);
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
