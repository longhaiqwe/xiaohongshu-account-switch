// Background script to process cookie management

// Helper to get cookies for a domain
async function getCookies(domain) {
    const cookies = await chrome.cookies.getAll({ domain: domain });
    return cookies;
}

// Helper to clear cookies for a domain
async function clearCookies(domain) {
    const cookies = await chrome.cookies.getAll({ domain: domain });
    for (const cookie of cookies) {
        let domain = cookie.domain;
        if (domain.startsWith('.')) {
            domain = domain.substring(1);
        }
        let url = "http" + (cookie.secure ? "s" : "") + "://" + domain + cookie.path;
        await chrome.cookies.remove({ url: url, name: cookie.name });
    }
}

// Helper to set cookies
async function setCookies(cookies) {
    for (const cookie of cookies) {
        // Determine the URL for the cookie
        let domain = cookie.domain;
        if (domain.startsWith('.')) {
            domain = domain.substring(1);
        }
        let url = "http" + (cookie.secure ? "s" : "") + "://" + domain + cookie.path;

        // Prepare the cookie implementation object
        // remove properties that are not supported by the implementation
        const newCookie = {
            url: url,
            name: cookie.name,
            value: cookie.value,
            domain: cookie.domain,
            path: cookie.path,
            secure: cookie.secure,
            httpOnly: cookie.httpOnly,
            sameSite: cookie.sameSite,
            expirationDate: cookie.expirationDate,
            storeId: cookie.storeId
        };

        // remove hostOnly if present as it's not settable, it's inferred from domain
        if (newCookie.hostOnly) delete newCookie.hostOnly;
        // session cookies don't have expirationDate
        if (!newCookie.expirationDate) delete newCookie.expirationDate;

        try {
            await chrome.cookies.set(newCookie);
        } catch (e) {
            console.error("Error setting cookie:", cookie.name, e);
        }
    }
}

// Listen for messages from popup
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
    if (request.action === "getCookies") {
        getCookies("xiaohongshu.com").then(cookies => sendResponse({ cookies: cookies }));
        return true; // Keep the message channel open for async response
    }

    if (request.action === "clearExpectedCookies") {
        clearCookies("xiaohongshu.com").then(() => sendResponse({ success: true }));
        return true;
    }

    if (request.action === "restoreCookies") {
        setCookies(request.cookies).then(() => sendResponse({ success: true }));
        return true;
    }
});
