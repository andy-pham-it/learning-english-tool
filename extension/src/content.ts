// Injected into every page. Shows a small floating "Dịch" button next to a text
// selection; clicking it asks the background to open the action popup with the text.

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
    void chrome.runtime.sendMessage({ type: 'openPanel', text });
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
  if (target?.id !== BUTTON_ID) removeButton();
});
