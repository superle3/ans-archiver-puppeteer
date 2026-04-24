declare global {
    var logger: {
        debug: (...msg: string[]) => void;
        info: (...msg: string[]) => void;
        verbose: (...msg: string[]) => void;
        error: (...msg: string[]) => void;
        warn: (...msg: string[]) => void;
    };
    var BASE_URL: URL;
}

export function initializeGlobals() {
    window.logger = {
        debug: console.debug,
        info: console.info,
        verbose: console.log,
        error: console.error,
        warn: console.warn,
    };
    window.BASE_URL = new URL("https://ans.app/");
}
