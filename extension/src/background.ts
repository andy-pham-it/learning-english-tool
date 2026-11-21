const CONTEXT_MENU_ID = 'proenglish-translate';
const PENDING_KEY = 'proenglishPending';

async function stashAndOpen(text: string, tabId?: number): Promise<void> {
  try {
    await chrome.storage.session.set({ [PENDING_KEY]: { text } });
  } catch (err) {
    console.error('[ProEnglish] failed to stash selection:', err);
    return;
  }
  if (tabId != null) {
    try {
      await chrome.action.openPopup?.();
    } catch (err) {
      console.warn('[ProEnglish] openPopup unavailable:', err);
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
  const text = String(info.selectionText ?? '').trim();
  void stashAndOpen(text, tab?.id);
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'openPanel' && typeof message.text === 'string') {
    const text = message.text;
    void chrome.storage.session
      .set({ [PENDING_KEY]: { text } })
      .catch((err) => console.warn('[ProEnglish] failed to stash selection:', err));
    // A service worker cannot open the action popup without a user gesture.
    // Open a normal tab with the text in the URL instead.
    void chrome.tabs
      .create({ url: chrome.runtime.getURL(`index.html?text=${encodeURIComponent(text)}`) })
      .catch((err) => console.error('[ProEnglish] failed to open panel tab:', err));
  }
});
