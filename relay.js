// Runs in the isolated world (default content script) — has chrome.* access,
// bridges postMessage from capture-main-world.js to the background service worker.
const MARKER = "__NLR_LOG_ENTRY__";

let recording = false;

chrome.storage.local.get("recording", (res) => {
    recording = !!res.recording;
});

chrome.storage.onChanged.addListener((changes, area) => {
    if (area === "local" && changes.recording) {
        recording = !!changes.recording.newValue;
    }
});

window.addEventListener("message", (event) => {
    if (event.source !== window) return;

    const data = event.data;
    if (!data || data.__nlr !== MARKER) return;
    if (!recording) return;

    chrome.runtime.sendMessage({
        type: "NLR_LOG_ENTRY",
        domain: location.hostname,
        pageUrl: location.href,
        entry: data.entry
    }).catch(() => {
        // background may not be ready yet (e.g. right after install) — drop silently
    });
});
