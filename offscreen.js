// Offscreen documents have DOM access, so this is the only place a Manifest V3
// service worker can get a Blob URL created for chrome.downloads.download().
// Note: offscreen documents cannot access chrome.storage (Web Storage only),
// so the payload must be sent through the message itself.
chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || msg.target !== "offscreen") return false;

    if (msg.type === "NLR_CREATE_BLOB_URL") {
        try {
            const blob = new Blob([msg.data], { type: "application/json" });
            sendResponse({ url: URL.createObjectURL(blob) });
        } catch (err) {
            sendResponse({ error: String(err) });
        }
        return false;
    }

    if (msg.type === "NLR_REVOKE_BLOB_URL") {
        try {
            URL.revokeObjectURL(msg.url);
        } catch (e) {}
        sendResponse({ ok: true });
        return false;
    }

    return false;
});
