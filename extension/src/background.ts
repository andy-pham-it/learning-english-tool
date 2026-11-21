const CONTEXT_MENU_ID = 'proenglish-translate';

async function showInline(text: string, tabId?: number): Promise<void> {
  if (!text) return;
  try {
    await chrome.storage.session.set({ proenglishPending: { text } });
  } catch (err) {
    console.warn('[ProEnglish] failed to stash selection:', err);
  }
  if (tabId != null) {
    try {
      await chrome.tabs.sendMessage(tabId, { type: 'showInline', text });
    } catch (err) {
      console.warn('[ProEnglish] inline injection failed:', err);
    }
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({
    id: CONTEXT_MENU_ID,
    title: 'Dịch với ProEnglish',
    contexts: ['selection'],
  });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId !== CONTEXT_MENU_ID) return;
  void showInline(String(info.selectionText ?? '').trim(), tab?.id);
});

chrome.runtime.onMessage.addListener((message, sender) => {
  if (message?.type === 'openPanel' && typeof message.text === 'string') {
    void showInline(message.text.trim(), sender.tab?.id);
  }
});
