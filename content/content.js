// Content script to access localStorage

chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "getLocalStorage") {
        sendResponse({ data: localStorage });
    } else if (request.action === "setLocalStorage") {
        localStorage.clear();
        for (const [key, value] of Object.entries(request.data)) {
            localStorage.setItem(key, value);
        }
        sendResponse({ success: true });
    } else if (request.action === "clearLocalStorage") {
        localStorage.clear();
        sendResponse({ success: true });
    }
});
