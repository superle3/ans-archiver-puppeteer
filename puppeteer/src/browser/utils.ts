// Source - https://stackoverflow.com/a/61304202
// Posted by Anand Mahajan, modified by community. See post 'Timeline' for change history
// Retrieved 2026-04-26, License - CC BY-SA 4.0

import type { Page } from "puppeteer-core";
import { logger, sleep } from "../utils";

export const waitTillHTMLRendered = async (page: Page, timeout: number = 30000) => {
    const checkDurationMsecs = 1000;
    const maxChecks = timeout / checkDurationMsecs;
    let lastHTMLSize = 0;
    let checkCounts = 1;
    let countStableSizeIterations = 0;
    const minStableSizeIterations = 3;

    while (checkCounts++ <= maxChecks) {
        const html = await page.content();
        const currentHTMLSize = html.length;

        const bodyHTMLSize = await page.evaluate(() => document.body.innerHTML.length);

        logger.debug(
            "last: ",
            lastHTMLSize,
            " <> curr: ",
            currentHTMLSize,
            " body html size: ",
            bodyHTMLSize,
        );

        if (lastHTMLSize != 0 && currentHTMLSize == lastHTMLSize)
            countStableSizeIterations++;
        else countStableSizeIterations = 0; //reset the counter

        if (countStableSizeIterations >= minStableSizeIterations) {
            logger.debug("Page fully rendered.");
            break;
        }

        lastHTMLSize = currentHTMLSize;
        await sleep(checkDurationMsecs);
    }
};
