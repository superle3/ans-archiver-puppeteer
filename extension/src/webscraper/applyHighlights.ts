import * as v from "valibot";
import type { HighlightResponseSchema, HighlightIdsSchema } from "./submission_attempt";

var injected_script = (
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
            //@ts-ignore
            import("rangy/lib/rangy-core"),
            //@ts-ignore
            import("rangy/lib/rangy-classapplier"),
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
            const container = document.querySelector(`[data-highlightable-id="${id}"]`);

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
        }
    });
};

window.injected_script = injected_script;

const originalFetch = window.fetch;
window.fetch = (...args) => {
    console.log(args);
    return originalFetch(...args);
};
