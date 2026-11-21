import { renderPanel, type PanelState } from './panel';
import { getToken } from './auth';
import { decideMode } from './mode';
import { defineWord, translateText } from './api';

export type Lookup = (text: string) => Promise<PanelState>;

const INLINE_CSS = `
.pe-inline{width:340px;max-width:calc(100vw - 24px);border-radius:14px;overflow:hidden;box-shadow:0 12px 40px rgba(0,0,0,.28);font-family:system-ui,-apple-system,sans-serif;background:#fff;color:#0f172a;border:1px solid #e2e8f0}
.pe-inline-bar{display:flex;align-items:center;justify-content:space-between;padding:6px 10px;background:#0f172a;color:#fff;font-size:12px;font-weight:600}
.pe-inline-bar button{background:transparent;border:none;color:#fff;font-size:18px;line-height:1;cursor:pointer;padding:0 4px}
.pe-inline .pe-panel{border-radius:0;box-shadow:none;background:inherit;color:inherit;padding:10px}
.pe-inline .pe-header{display:none}
.pe-inline .pe-tabs{display:flex;gap:8px;margin-bottom:6px;font-size:12px}
.pe-inline .pe-tab-active{font-weight:700;border-bottom:2px solid #10b981}
.pe-inline .pe-tab-disabled{opacity:.45}
.pe-inline .pe-source{font-size:13px;font-weight:600;margin-bottom:4px}
.pe-inline .pe-result{font-size:13px;white-space:pre-wrap;max-height:240px;overflow:auto;line-height:1.5}
.pe-inline .pe-footer{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-top:8px;font-size:12px}
.pe-inline .pe-save,.pe-inline .pe-open{cursor:pointer}
@media (prefers-color-scheme:dark){.pe-inline{background:#0f172a;color:#e2e8f0;border-color:#334155}}
`;

function ensureStyles(doc: Document): void {
  if (doc.getElementById('proenglish-inline-styles')) return;
  const style = doc.createElement('style');
  style.id = 'proenglish-inline-styles';
  style.textContent = INLINE_CSS;
  doc.head.appendChild(style);
}

const defaultLookup: Lookup = async (text) => {
  const token = await getToken();
  const signedIn = Boolean(token);
  const mode = decideMode(text, signedIn);
  let result: Record<string, unknown>;
  try {
    result = mode === 'define' && token
      ? (await defineWord(text, token)) as Record<string, unknown>
      : (await translateText(text)) as unknown as Record<string, unknown>;
  } catch {
    result = { translation: 'Không thể dịch lúc này. Vui lòng thử lại.' };
    return { source: text, result, signedIn, mode: 'translate' };
  }
  return { source: text, result, signedIn, mode };
};

/** Mount a Google-Translate-style card anchored just below the selected text. */
export async function mountInline(
  doc: Document,
  anchor: { x: number; y: number },
  text: string,
  lookup: Lookup = defaultLookup,
): Promise<HTMLElement | null> {
  const existing = doc.querySelector('.pe-inline');
  if (existing) existing.remove();
  ensureStyles(doc);

  const card = doc.createElement('div');
  card.className = 'pe-inline';
  card.style.position = 'fixed';
  card.style.left = `${anchor.x + 8}px`;
  card.style.top = `${anchor.y + 8}px`;
  card.style.zIndex = '2147483647';

  const bar = doc.createElement('div');
  bar.className = 'pe-inline-bar';
  const title = doc.createElement('span');
  title.textContent = 'ProEnglish';
  const close = doc.createElement('button');
  close.setAttribute('data-action', 'close');
  close.setAttribute('aria-label', 'Đóng');
  close.textContent = '×';
  close.addEventListener('click', () => card.remove());
  bar.append(title, close);
  card.appendChild(bar);

  const body = doc.createElement('div');
  card.appendChild(body);
  doc.body.appendChild(card);

  renderPanel(body, {
    source: text,
    result: {},
    signedIn: false,
    mode: 'translate',
  });
  const state = await lookup(text);
  if (card.isConnected) renderPanel(body, state);
  return card;
}
