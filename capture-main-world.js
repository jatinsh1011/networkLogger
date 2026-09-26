// Runs in the page's MAIN world so it can patch the page's real fetch/XHR/etc.
(() => {
    if (window.__nlrInstalled) return; // avoid double-patching on re-injection
    window.__nlrInstalled = true;

    const MARKER = "__NLR_LOG_ENTRY__";

    const post = (entry) => {
        try {
            window.postMessage({ __nlr: MARKER, entry: { ...entry, time: new Date().toISOString() } }, "*");
        } catch (e) {}
    };

    const formDataToObject = (fd) => {
        const obj = {};
        for (const [key, value] of fd.entries()) {
            // File inputs -> just log name/size/type, never the binary
            obj[key] = (value instanceof File)
                ? { __file: true, name: value.name, size: value.size, type: value.type }
                : value;
        }
        return obj;
    };

    // =========================
    // FETCH
    // =========================

    const originalFetch = window.fetch;

    window.fetch = async function (...args) {
        const start = Date.now();

        const request = args[0];
        const options = args[1] || {};

        const url = request?.url || request;
        const method = options.method || request?.method || "GET";

        let requestHeaders = {};

        try {
            if (options.headers instanceof Headers) {
                options.headers.forEach((value, key) => {
                    requestHeaders[key] = value;
                });
            } else {
                requestHeaders = options.headers || {};
            }
        } catch (e) {}

        const requestBody = options.body || null;

        try {
            const response = await originalFetch.apply(this, args);

            let responseBody = null;

            try {
                responseBody = await response.clone().text();
            } catch (e) {
                responseBody = "[Unable to read response]";
            }

            const responseHeaders = {};

            response.headers.forEach((value, key) => {
                responseHeaders[key] = value;
            });

            post({
                type: "fetch",
                method,
                url,
                requestHeaders,
                requestBody,
                status: response.status,
                statusText: response.statusText,
                responseHeaders,
                responseBody,
                duration: Date.now() - start
            });

            return response;

        } catch (error) {
            post({
                type: "fetch",
                method,
                url,
                requestHeaders,
                requestBody,
                error: String(error),
                duration: Date.now() - start
            });

            throw error;
        }
    };


    // =========================
    // XHR
    // =========================

    const originalOpen = XMLHttpRequest.prototype.open;
    const originalSend = XMLHttpRequest.prototype.send;
    const originalSetRequestHeader = XMLHttpRequest.prototype.setRequestHeader;

    XMLHttpRequest.prototype.open = function (method, url, ...rest) {
        this.__nlrCapture = {
            method,
            url,
            start: Date.now(),
            requestHeaders: {}
        };

        return originalOpen.call(this, method, url, ...rest);
    };

    XMLHttpRequest.prototype.setRequestHeader = function (key, value) {
        if (this.__nlrCapture) {
            this.__nlrCapture.requestHeaders[key] = value;
        }

        return originalSetRequestHeader.call(this, key, value);
    };

    XMLHttpRequest.prototype.send = function (body) {
        const xhr = this;

        if (!xhr.__nlrCapture) {
            return originalSend.call(this, body);
        }

        xhr.__nlrCapture.requestBody = body;

        xhr.addEventListener("loadend", function () {
            const capture = xhr.__nlrCapture;

            let responseBody = null;

            try {
                responseBody = xhr.responseText;
            } catch (e) {
                responseBody = "[Unable to read response]";
            }

            let responseHeaders = {};

            try {
                const rawHeaders = xhr.getAllResponseHeaders();

                rawHeaders
                    .trim()
                    .split(/[\r\n]+/)
                    .forEach(line => {
                        const parts = line.split(": ");
                        const key = parts.shift();
                        const value = parts.join(": ");

                        if (key) {
                            responseHeaders[key] = value;
                        }
                    });

            } catch (e) {}

            post({
                type: "xhr",
                method: capture.method,
                url: capture.url,
                requestHeaders: capture.requestHeaders,
                requestBody: capture.requestBody,
                status: xhr.status,
                statusText: xhr.statusText,
                responseHeaders,
                responseBody,
                duration: Date.now() - capture.start
            });
        });

        return originalSend.call(this, body);
    };


    // =========================
    // sendBeacon
    // =========================

    const originalSendBeacon = navigator.sendBeacon
        ? navigator.sendBeacon.bind(navigator)
        : null;

    if (originalSendBeacon) {
        navigator.sendBeacon = function (url, data) {
            let requestBody = data;

            try {
                if (data instanceof FormData) {
                    requestBody = formDataToObject(data);
                } else if (data instanceof Blob) {
                    requestBody = `[Blob type=${data.type} size=${data.size}]`;
                }
            } catch (e) {}

            post({
                type: "sendBeacon",
                method: "POST",
                url,
                requestBody
            });

            return originalSendBeacon(url, data);
        };
    }


    // =========================
    // FORM SUBMIT (real page-navigation POSTs)
    // =========================
    // form.submit() called from JS does NOT fire the 'submit' event, so both
    // the method and the event must be intercepted to catch every case. These
    // POSTs cause a full page navigation, so we log BEFORE the browser unloads
    // the page — the response itself can't be read client-side for a real nav.

    const captureFormSubmit = (form, via) => {
        try {
            const method = (form.method || "GET").toUpperCase();
            const url = form.action || location.href;
            const enctype = form.enctype || "application/x-www-form-urlencoded";

            let requestBody = null;
            try {
                requestBody = formDataToObject(new FormData(form));
            } catch (e) {
                requestBody = "[Unable to read form data]";
            }

            post({
                type: "navigation-form-submit",
                via, // "programmatic-submit" | "requestSubmit" | "submit-event"
                method,
                url,
                enctype,
                requestBody,
                pageUrlAtSubmit: location.href
            });
        } catch (e) {}
    };

    const originalFormSubmit = HTMLFormElement.prototype.submit;
    HTMLFormElement.prototype.submit = function (...args) {
        captureFormSubmit(this, "programmatic-submit");
        return originalFormSubmit.apply(this, args);
    };

    if (HTMLFormElement.prototype.requestSubmit) {
        const originalRequestSubmit = HTMLFormElement.prototype.requestSubmit;
        HTMLFormElement.prototype.requestSubmit = function (...args) {
            captureFormSubmit(this, "requestSubmit");
            return originalRequestSubmit.apply(this, args);
        };
    }

    document.addEventListener("submit", (evt) => {
        captureFormSubmit(evt.target, "submit-event");
    }, true);


    // =========================
    // RESOURCE + NAVIGATION TIMING (images, scripts, css, iframes, top-level nav)
    // =========================
    // Covers requests fetch/XHR/form-patches can't see. No request/response
    // body available for these — only url/type/timing — due to browser
    // security restrictions.

    try {
        const perfObserver = new PerformanceObserver((list) => {
            list.getEntries().forEach((entry) => {
                post({
                    type: "performance-" + entry.entryType, // "performance-resource" | "performance-navigation"
                    method: entry.entryType === "navigation" ? "GET/POST (navigation)" : "GET",
                    url: entry.name,
                    initiatorType: entry.initiatorType,
                    duration: entry.duration,
                    transferSize: entry.transferSize,
                    responseStatus: entry.responseStatus ?? null
                });
            });
        });

        perfObserver.observe({ type: "resource", buffered: true });
        perfObserver.observe({ type: "navigation", buffered: true });
    } catch (e) {}

    // Confirms this page load happened, useful when a POST causes a navigation
    post({
        type: "page-load",
        url: location.href,
        referrer: document.referrer
    });
})();
