const CONTEXT_MENU_ID = 'proenglish-translate';
const PENDING_KEY = 'proenglishPending';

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
  void chrome.storage.session.set({ [PENDING_KEY]: { text } });
  if (tab?.id != null) void chrome.action.openPopup?.();
});

chrome.runtime.onMessage.addListener((message) => {
  if (message?.type === 'openPanel' && typeof message.text === 'string') {
    void chrome.storage.session.set({ [PENDING_KEY]: { text: message.text } });
    void chrome.action.openPopup?.();
  }
});
