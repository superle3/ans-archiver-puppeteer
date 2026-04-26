// import { createBatchGenerator, logger } from "../utils";
import type { FileInfo, HTMLFileInfo } from "../utils/types_utils";
import { download_pdf } from "./submission_pdf";
import * as v from "valibot";
import { createAnswerHtml } from "./download_questions";
import type { Session } from "../session/session";
import { logger } from "../utils/world";

export async function download_attempt(
    html: Document,
    url: URL,
    session: Session,
): Promise<FileInfo[]> {
    const pdf_urls: URL[] = [];
    html.querySelectorAll(
        'button[data-url][data-file-extension=".pdf"][data-file-type="pdf"]',
    ).forEach((element) => {
        const pdf_href = element.getAttribute("data-url")!;
        if (pdf_href) {
            pdf_urls.push(new URL(pdf_href));
        } else {
            logger.warn("PDF button without data-url found, skipping.");
        }
    });
    const pdf_tasks = pdf_urls.map((pdf_url) => download_pdf(pdf_url, html, session));
    const html_task = (async function (): Promise<HTMLFileInfo | null> {
        const file = {
            content: "",
            directory: "" as const,
            filename: "attempt" as const,
            type: "html" as const,
        };
        try {
            const html_clone = html.cloneNode(true) as Document;
            await extract_attempt_html_breakable(html_clone);
            file.content = html_clone.documentElement!.outerHTML;
            // Force a reflow by reading a layout property
            document.body.innerHTML = html_clone.body!.innerHTML;
            // Then manually copy attributes from the clone's body to the real body
            for (const attr of html_clone.body!.attributes) {
                document.body.setAttribute(attr.name, attr.value);
            }
            return file;
            // files.push(
            //     push_progress("attempt_html", new Promise((resolve) => resolve(file))),
            // );
        } catch (e) {
            console.error("fancy html extraction failed", e);
        }
        const attempt_el = html.querySelector(
            "div[data-current-user-id][data-assignment-id]",
        );
        if (!(attempt_el instanceof HTMLElement)) return null;
        const { main, page } = createAnswerHtml(html);
        attempt_el.style.cssText = "";
        main.append(attempt_el);
        const content_ids = html.querySelector("div[data-js-review-ids]");
        if (content_ids instanceof HTMLElement) {
            main.append(content_ids);
        }
        file.content = page.documentElement!.outerHTML;
        return file;
        // files.push(
        //     push_progress("attempt_html", new Promise((resolve) => resolve(file))),
        // );
    })();
    const tasks: Promise<FileInfo | null>[] = [...pdf_tasks, html_task];
    const results = await Promise.all(tasks);
    return results.filter((result): result is FileInfo => {
        if (result === null) {
            console.log(url);
            return false;
        } else if (result.type === "pdf") {
            console.log(result.filename);
        }
        return true;
    });
}

async function extract_attempt_html_breakable(html: Document) {
    const main = html.querySelector("main")!;
    const attempt_container = main.querySelector("div.split-screen__panel")!;
    const annot = main.querySelector("div.handle")!;
    attempt_container.parentElement!.replaceChildren(annot, attempt_container);
    const html_attempt = attempt_container.querySelector(
        "div > div[data-assignment-id][data-current-user-id]",
    )!;
    const annot_panel = attempt_container.querySelector("#annotations-panel")!;
    function parents(node: Node | null) {
        const nodes = [node];
        for (; node; node = node.parentNode) {
            nodes.unshift(node);
        }
        return nodes;
    }

    function commonAncestor(node1: Node, node2: Node) {
        const parents1 = parents(node1);
        const parents2 = parents(node2);

        if (parents1[0] != parents2[0]) throw "No common ancestor!";

        for (let i = 0; i < parents1.length; i++) {
            if (parents1[i] != parents2[i]) return parents1[i - 1];
        }
    }
    attempt_container.replaceChildren(commonAncestor(annot_panel, html_attempt)!);
    const header = main.querySelector("header")!;
    const title = header.querySelector("h1")!;
    let parentElement: HTMLElement = title;
    while (parentElement !== header) {
        parentElement.parentElement!.replaceChildren(parentElement);
        parentElement = parentElement.parentElement!;
    }
    const attempt = attempt_container.querySelector(
        "div[data-current-user-id][data-assignment-id]",
    )!;
    attempt.parentElement!.replaceChildren(attempt);
    await applyHighlights(html);
}

const _fetch_return = [
    {
        identifier: "30f3e1c0-f3e1-4c5a-8b6d-0e1f3e1c0f3e",
        can_delete: false,
        comments_user_ids: [1824532],
        content: "some comment",
        backward: false,
        start_offset: 14,
        end_offset: 27,
        common_ancestor_identifier: "134eb20e",
        color: "yellow",
        common_ancestor_node_type: "DIV",
        user_id: 1824532,
        id: null,
    },
];
const HighlightIdsSchema = v.pipe(v.string(), v.parseJson(), v.array(v.number()));
const HighlightResponseSchema = v.array(
    v.object({
        identifier: v.string(),
        can_delete: v.boolean(),
        comments_user_ids: v.array(v.union([v.number(), v.null()])),
        content: v.string(),
        backward: v.boolean(),
        start_offset: v.number(),
        end_offset: v.number(),
        common_ancestor_identifier: v.string(),
        color: v.string(),
        common_ancestor_node_type: v.string(),
        user_id: v.number(),
        id: v.union([v.number(), v.null()]),
    }),
);

async function applyHighlights(doc: Document) {
    const tracker = doc.querySelector("[data-js-responses-with-highlights]");
    const ids = v.parse(
        HighlightIdsSchema,
        tracker?.getAttribute("data-js-responses-with-highlights") || "[]",
    );
    const highlights = await Promise.all(
        ids.map(async (id) => {
            const response = await fetch(`https://ans.app/responses/${id}/highlights`);
            const content = await response.json();
            // console.log(content);
            return v.parse(HighlightResponseSchema, content);
        }),
    );
    const _user_id = document
        .querySelector("[data-current-user-id]")
        ?.getAttribute("data-current-user-id");
    const injected_script = (
        highlights: v.InferOutput<typeof HighlightResponseSchema>[],
        ids: v.InferOutput<typeof HighlightIdsSchema>,
        user_id: string,
    ) => {
        const addDataAttributesToElements = (
            anyElements: { dataset: unknown }[],
            dataAttributesArray: string[][],
        ) => {
            if (dataAttributesArray.length > 0) {
                for (let iter = 0; iter < anyElements.length; iter += 1) {
                    for (let iter1 = 0; iter1 < dataAttributesArray.length; iter1 += 1) {
                        if (anyElements[iter]?.dataset) {
                            // @ts-expect-error - todo in the future
                            anyElements[iter].dataset[dataAttributesArray[iter1][0]] =
                                // @ts-expect-error - todo in the future
                                dataAttributesArray[iter1][1];
                        }
                    }
                }
            }
        };
        async function getRangy() {
            const [rangy] = await Promise.all([
                // //@ts-expect-error - todo in the future
                // import("rangy/lib/rangy-core"),
                // //@ts-expect-error - todo in the future
                // import("rangy/lib/rangy-classapplier"),
                { default: 1 as any },
            ]);
            return rangy.default;
        }
        getRangy().then((rangy) => {
            const selection = rangy.getSelection();
            let classApplier;
            let elementSet;
            for (let i = 0; i < ids.length; i++) {
                const id = ids[i];
                const highlight = highlights[i];
                const container = document.querySelector(
                    `[data-highlightable-id="${id}"]`,
                );

                if (!container) {
                    console.warn(`No container for highlightable id ${id}`);
                    continue;
                }

                highlight?.forEach((hl) => {
                    const className = "highlight-identifier-" + hl.identifier;
                    const containerNode = container.querySelector(
                        `${hl.common_ancestor_node_type}[data-chnode='${hl.common_ancestor_identifier}']`,
                    );
                    const commentable =
                        hl.comments_user_ids.includes(null) ||
                        hl.comments_user_ids.includes(Number(user_id));
                    const clickAction = hl.can_delete
                        ? "click->highlights#openHighlightToolTip"
                        : "";
                    if (containerNode !== undefined) {
                        const bookmarkObject = {
                            backward: hl.backward,
                            rangeBookmarks: [
                                {
                                    start: hl.start_offset,
                                    end: hl.end_offset,
                                    containerNode,
                                },
                            ],
                        };
                        classApplier = rangy.createClassApplier(
                            "highlight-identifier-" + hl.identifier,
                            {
                                elementProperties: {
                                    className: `highlight-color-${hl.color}`,
                                },
                            },
                        );
                        selection.moveToBookmark(bookmarkObject);
                        classApplier.applyToSelection();
                        elementSet = container.getElementsByClassName(className);
                        // @ts-expect-error - todo in the future
                        addDataAttributesToElements(elementSet, [
                            ["highlightId", hl.identifier],
                            ["removable", hl.can_delete],
                            ["commentable", commentable],
                            ["highlightsTarget", "highlight"],
                            ["action", clickAction],
                            ["highlightsIdParam", hl.identifier],
                            ["color", hl.color],
                        ]);
                    }
                });
                //     const range = document.createRange();

                //     // "The Readable Way": Get all text nodes as a flat array
                //     const textNodes = [];
                //     const walker = document.createTreeWalker(
                //         container,
                //         NodeFilter.SHOW_TEXT,
                //     );
                //     while (walker.nextNode()) textNodes.push(walker.currentNode);

                //     // Find start and end positions by mapping lengths
                //     let charCount = 0;
                //     let startNode, endNode, startOffset, endOffset;

                //     for (const node of textNodes) {
                //         const nodeLength = node.textContent.length;

                //         // Logical "checkpoints" for Start
                //         if (!startNode && charCount + nodeLength >= hl.start_offset) {
                //             startNode = node;
                //             startOffset = hl.start_offset - charCount;
                //         }

                //         // Logical "checkpoints" for End
                //         if (!endNode && charCount + nodeLength >= hl.end_offset) {
                //             endNode = node;
                //             endOffset = hl.end_offset - charCount;
                //             break; // We found both, stop looking
                //         }

                //         charCount += nodeLength;
                //     }

                //     if (startNode && endNode) {
                //         range.setStart(startNode, startOffset);
                //         range.setEnd(endNode, endOffset);

                //         const mark = document.createElement("mark");
                //         mark.className = `highlight-color-${hl.color}`;
                //         // Instead of surroundContents
                //         mark.appendChild(range.extractContents());
                //         range.insertNode(mark);
                //         // range.surroundContents(mark);
                //     }
                // });
            }
        });
    };
    const script = doc.createElement("script");
    const raw_script = `(${injected_script.toString()})(${JSON.stringify(highlights)}, ${JSON.stringify(ids)})`;
    // console.log(raw_script);
    tracker?.appendChild(script);
}
