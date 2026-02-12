document.addEventListener('DOMContentLoaded', () => {
    const accountNameInput = document.getElementById('account-name');
    const addAccountBtn = document.getElementById('add-account-btn');
    const accountList = document.getElementById('account-ul');
    const messageDiv = document.getElementById('message');

    // Constants
    const XIAOHONGSHU_DOMAIN = 'xiaohongshu.com';

    // Load saved accounts
    loadAccounts();

    // Event Listeners
    addAccountBtn.addEventListener('click', saveCurrentAccount);

    function showMessage(msg, isError = false) {
        messageDiv.textContent = msg;
        messageDiv.className = isError ? 'message error' : 'message';
        setTimeout(() => {
            messageDiv.textContent = '';
        }, 3000);
    }

    async function getActiveTab() {
        const tabs = await chrome.tabs.query({ active: true, currentWindow: true });
        return tabs[0];
    }

    async function saveCurrentAccount() {
        const name = accountNameInput.value.trim();
        if (!name) {
            showMessage('请输入账号备注名', true);
            return;
        }

        const tab = await getActiveTab();
        if (!tab || !tab.url.includes(XIAOHONGSHU_DOMAIN)) {
            showMessage('请先打开小红书网页', true);
            return;
        }

        // 1. Get Cookies (via background)
        const cookieResponse = await chrome.runtime.sendMessage({ action: "getCookies" });
        const cookies = cookieResponse.cookies;

        if (!cookies || cookies.length === 0) {
            showMessage('未检测到登录Cookie', true);
            return;
        }

        // 2. Get LocalStorage (via scripting API directly - more robust)
        try {
            const results = await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: () => {
                    return JSON.stringify({ ...localStorage });
                }
            });

            if (!results || !results[0] || !results[0].result) {
                // Even if empty, it should be {}
                // If null, something went wrong
            }

            const localStorageData = results[0].result ? JSON.parse(results[0].result) : {};

            const accountData = {
                id: Date.now(),
                name: name,
                cookies: cookies,
                localStorage: localStorageData,
                timestamp: new Date().toLocaleString()
            };

            // Save to chrome.storage.local
            const result = await chrome.storage.local.get(['accounts']);
            let accounts = result.accounts || [];

            // Check for duplicate names? Optional. For now allow.
            accounts.push(accountData);

            await chrome.storage.local.set({ accounts: accounts });

            accountNameInput.value = '';
            showMessage('账号保存成功!');
            loadAccounts();

        } catch (err) {
            console.error(err);
            showMessage('保存失败: 请刷新小红书页面后重试', true);
        }
    }

    async function loadAccounts() {
        const result = await chrome.storage.local.get(['accounts']);
        const accounts = result.accounts || [];

        accountList.innerHTML = '';

        if (accounts.length === 0) {
            accountList.innerHTML = '<li style="justify-content:center; color:#999;">暂无保存账号</li>';
            return;
        }

        accounts.forEach(acc => {
            const li = document.createElement('li');

            const infoDiv = document.createElement('div');
            infoDiv.className = 'account-info';
            infoDiv.innerHTML = `
                <span class="account-name">${acc.name}</span>
                <span class="account-details">${acc.timestamp}</span>
            `;

            const actionsDiv = document.createElement('div');
            actionsDiv.className = 'account-actions';

            const switchBtn = document.createElement('button');
            switchBtn.textContent = '切换';
            switchBtn.onclick = () => switchAccount(acc);

            const deleteBtn = document.createElement('button');
            deleteBtn.textContent = '删除';
            deleteBtn.className = 'danger';
            deleteBtn.onclick = () => deleteAccount(acc.id);

            actionsDiv.appendChild(switchBtn);
            actionsDiv.appendChild(deleteBtn);

            li.appendChild(infoDiv);
            li.appendChild(actionsDiv);
            accountList.appendChild(li);
        });
    }

    async function switchAccount(account) {
        if (!confirm(`确定要切换到 "${account.name}" 吗？当前未保存的登录状态可能会丢失。`)) return;

        const tab = await getActiveTab();
        if (!tab || !tab.url.includes(XIAOHONGSHU_DOMAIN)) {
            // If not on xiaohongshu, open it? For now require it.
            // Or better: open a new tab if not present.
            // For simplicity, verify we are on the page.
            showMessage('请先打开小红书网页', true);
            return;
        }

        showMessage('正在切换...');

        try {
            // 1. Clear current cookies
            await chrome.runtime.sendMessage({ action: "clearExpectedCookies" });

            // 2. Clear current LocalStorage
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                func: () => localStorage.clear()
            });

            // 3. Restore saved cookies
            await chrome.runtime.sendMessage({ action: "restoreCookies", cookies: account.cookies });

            // 4. Restore saved LocalStorage
            await chrome.scripting.executeScript({
                target: { tabId: tab.id },
                args: [account.localStorage],
                func: (data) => {
                    localStorage.clear();
                    if (data) {
                        for (const [key, value] of Object.entries(data)) {
                            localStorage.setItem(key, value);
                        }
                    }
                }
            });

            // 5. Reload page
            chrome.tabs.reload(tab.id);
            window.close(); // Close popup

        } catch (e) {
            console.error(e);
            showMessage('切换失败', true);
        }
    }

    async function deleteAccount(id) {
        if (!confirm('确定要删除这个账号存档吗？')) return;

        const result = await chrome.storage.local.get(['accounts']);
        let accounts = result.accounts || [];
        accounts = accounts.filter(acc => acc.id !== id);

        await chrome.storage.local.set({ accounts: accounts });
        loadAccounts();
    }
});
