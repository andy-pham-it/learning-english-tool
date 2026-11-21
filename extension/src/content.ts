// Injected into every page. Shows a small floating "Dịch" button next to a text
// selection; clicking it mounts a Google-Translate-style inline card on the page.

import { mountInline } from './inline';

const BUTTON_ID = 'proenglish-selection-button';

function removeButton(): void {
  document.getElementById(BUTTON_ID)?.remove();
}

function showButton(text: string, x: number, y: number): void {
  removeButton();
  const btn = document.createElement('button');
  btn.id = BUTTON_ID;
  btn.textContent = 'Dịch';
  btn.setAttribute('type', 'button');
  Object.assign(btn.style, {
    position: 'fixed',
    left: `${x}px`,
    top: `${y}px`,
    zIndex: '2147483647',
    background: '#0f172a',
    color: '#fff',
    border: 'none',
    borderRadius: '8px',
    padding: '4px 10px',
    fontSize: '12px',
    cursor: 'pointer',
    boxShadow: '0 4px 12px rgba(0,0,0,.3)',
  });
  btn.addEventListener('mousedown', (event) => {
    event.preventDefault();
    void mountInline(document, { x, y }, text);
    removeButton();
  });
  document.body.appendChild(btn);
}

document.addEventListener('mouseup', (event: MouseEvent) => {
  const selection = window.getSelection();
  const text = selection?.toString().trim() ?? '';
  if (!text) {
    removeButton();
    return;
  }
  showButton(text, event.clientX + 8, event.clientY + 8);
});

document.addEventListener('mousedown', (event: MouseEvent) => {
  const target = event.target as HTMLElement | null;
  if (target?.id !== BUTTON_ID && !target?.closest?.('.pe-inline')) removeButton();
});

// Context-menu path: background forwards the selection here so it renders inline too.
chrome.runtime.onMessage.addListener((message: { type?: string; text?: string }) => {
  if (message?.type === 'showInline' && typeof message.text === 'string' && message.text.trim()) {
    const selection = window.getSelection();
    const range = selection?.rangeCount ? selection.getRangeAt(0).getBoundingClientRect() : null;
    void mountInline(document, { x: range?.right ?? 120, y: range?.bottom ?? 120 }, message.text.trim());
  }
});
