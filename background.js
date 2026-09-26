// MV3 service worker — aggregates logs per domain in chrome.storage.local
// and drives the offscreen document to create a downloadable Blob URL.

const logKey = (domain) => `nlr_logs::${domain}`;

// Per-domain queue so concurrent tabs/frames on the same domain don't race
// each other's read-modify-write to chrome.storage.local.
const domainQueues = new Map();
function enqueue(domain, task) {
    const prev = domainQueues.get(domain) || Promise.resolve();
    const next = prev.then(task, task);
    domainQueues.set(domain, next);
    return next;
}

async function appendLog(domain, entry) {
    await enqueue(domain, async () => {
        const key = logKey(domain);
        const res = await chrome.storage.local.get(key);
        const logs = res[key] || [];
        logs.push(entry);
        await chrome.storage.local.set({ [key]: logs });
    });
}

async function ensureOffscreenDocument() {
    const has = await chrome.offscreen.hasDocument();
    if (has) return;

    await chrome.offscreen.createDocument({
        url: "offscreen.html",
        reasons: ["BLOBS"],
        justification: "Create a Blob URL to download captured network logs as a file."
    });
}

async function downloadLogs(domain) {
    const key = logKey(domain);
    const res = await chrome.storage.local.get(key);
    const logs = res[key] || [];

    if (logs.length === 0) {
        return { ok: false, error: "No logs recorded for this domain yet." };
    }

    await ensureOffscreenDocument();

    // Offscreen documents can't access chrome.storage (Web Storage only), so
    // the JSON payload has to travel through the message itself.
    const blobResponse = await chrome.runtime.sendMessage({
        target: "offscreen",
        type: "NLR_CREATE_BLOB_URL",
        data: JSON.stringify(logs, null, 2)
    });

    if (!blobResponse?.url) {
        return { ok: false, error: blobResponse?.error || "Failed to prepare the download." };
    }

    const { url } = blobResponse;
    const filename = `network-logs-${domain}-${Date.now()}.json`;
    const downloadId = await chrome.downloads.download({ url, filename, saveAs: true });

    const onChanged = (delta) => {
        if (delta.id === downloadId && delta.state && delta.state.current !== "in_progress") {
            chrome.downloads.onChanged.removeListener(onChanged);
            chrome.runtime.sendMessage({ target: "offscreen", type: "NLR_REVOKE_BLOB_URL", url }).catch(() => {});
            chrome.offscreen.closeDocument().catch(() => {});
        }
    };
    chrome.downloads.onChanged.addListener(onChanged);

    return { ok: true };
}

chrome.runtime.onMessage.addListener((msg, sender, sendResponse) => {
    if (!msg || typeof msg.type !== "string") return false;

    if (msg.type === "NLR_LOG_ENTRY") {
        appendLog(msg.domain, msg.entry);
        return false;
    }

    if (msg.type === "NLR_GET_COUNT") {
        chrome.storage.local.get(logKey(msg.domain))
            .then((res) => sendResponse({ count: (res[logKey(msg.domain)] || []).length }))
            .catch((err) => sendResponse({ count: 0, error: String(err) }));
        return true; // async response
    }

    if (msg.type === "NLR_CLEAR_LOGS") {
        chrome.storage.local.remove(logKey(msg.domain))
            .then(() => sendResponse({ ok: true }))
            .catch((err) => sendResponse({ ok: false, error: String(err) }));
        return true;
    }

    if (msg.type === "NLR_DOWNLOAD_LOGS") {
        downloadLogs(msg.domain)
            .then(sendResponse)
            .catch((err) => sendResponse({ ok: false, error: String(err) }));
        return true;
    }

    return false;
});
