async function getActiveTabDomain() {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab?.url) return null;

    try {
        return new URL(tab.url).hostname;
    } catch (e) {
        return null; // chrome:// pages, new tab page, etc.
    }
}

async function refreshCount(domain) {
    const res = await chrome.runtime.sendMessage({ type: "NLR_GET_COUNT", domain });
    document.getElementById("count").textContent = `${res.count} entries recorded`;
}

async function init() {
    const domainEl = document.getElementById("domain");
    const toggleBtn = document.getElementById("toggleBtn");
    const downloadBtn = document.getElementById("downloadBtn");
    const clearBtn = document.getElementById("clearBtn");
    const statusEl = document.getElementById("status");

    const domain = await getActiveTabDomain();

    if (!domain) {
        domainEl.textContent = "Unsupported page";
        toggleBtn.disabled = true;
        downloadBtn.disabled = true;
        clearBtn.disabled = true;
        return;
    }

    domainEl.textContent = domain;
    await refreshCount(domain);

    const { recording } = await chrome.storage.local.get("recording");
    toggleBtn.textContent = recording ? "Stop Recording" : "Start Recording";
    toggleBtn.classList.toggle("recording", !!recording);

    toggleBtn.addEventListener("click", async () => {
        const current = await chrome.storage.local.get("recording");
        const next = !current.recording;
        await chrome.storage.local.set({ recording: next });

        toggleBtn.textContent = next ? "Stop Recording" : "Start Recording";
        toggleBtn.classList.toggle("recording", next);
        statusEl.textContent = next
            ? "Recording — new requests on open tabs are captured immediately."
            : "Recording stopped.";
    });

    downloadBtn.addEventListener("click", async () => {
        statusEl.textContent = "Preparing download…";
        try {
            const res = await chrome.runtime.sendMessage({ type: "NLR_DOWNLOAD_LOGS", domain });
            statusEl.textContent = res.ok ? "Download started." : (res.error || "Nothing to download.");
        } catch (err) {
            statusEl.textContent = `Download failed: ${err?.message || err}`;
        }
    });

    clearBtn.addEventListener("click", async () => {
        await chrome.runtime.sendMessage({ type: "NLR_CLEAR_LOGS", domain });
        statusEl.textContent = "Logs cleared.";
        await refreshCount(domain);
    });
}

init();
