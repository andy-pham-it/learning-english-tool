import { API_BASE, defineWord, saveEntry, translateText } from './api';
import { getToken } from './auth';
import { decideMode, type DictMode } from './mode';

export interface PanelState {
  source: string;
  result: Record<string, unknown>;
  signedIn: boolean;
  mode: DictMode;
}

/** Render the result panel into a container. Pure DOM — no fetch, so it is unit-testable. */
export function renderPanel(container: HTMLElement, state: PanelState): void {
  container.innerHTML = '';
  const doc = container.ownerDocument;

  const root = doc.createElement('div');
  root.className = 'pe-panel';

  const header = doc.createElement('div');
  header.className = 'pe-header';
  header.textContent = 'ProEnglish Dictionary';
  root.appendChild(header);

  const tabs = doc.createElement('div');
  tabs.className = 'pe-tabs';
  const textTab = doc.createElement('span');
  textTab.className = 'pe-tab pe-tab-active';
  textTab.textContent = 'Text';
  const imageTab = doc.createElement('span');
  imageTab.className = 'pe-tab pe-tab-disabled';
  imageTab.setAttribute('aria-disabled', 'true');
  imageTab.textContent = 'Image';
  tabs.append(textTab, imageTab);
  root.appendChild(tabs);

  const source = doc.createElement('div');
  source.id = 'source';
  source.className = 'pe-source';
  source.textContent = state.source;
  root.appendChild(source);

  const result = doc.createElement('div');
  result.id = 'result';
  result.className = 'pe-result';
  result.textContent = formatResult(state.result, state.mode);
  root.appendChild(result);

  const footer = doc.createElement('div');
  footer.className = 'pe-footer';

  if (state.signedIn && state.mode === 'define') {
    const save = doc.createElement('button');
    save.setAttribute('data-action', 'save');
    save.className = 'pe-save';
    save.textContent = 'Lưu vào từ điển';
    save.addEventListener('click', async () => {
      const token = await getToken();
      if (!token) return;
      try {
        await saveEntry(state.source, state.result, token);
        save.textContent = 'Đã lưu ✓';
        (save as HTMLButtonElement).disabled = true;
      } catch {
        save.textContent = 'Lưu thất bại — thử lại';
      }
    });
    footer.appendChild(save);
  }

  const open = doc.createElement('a');
  open.setAttribute('data-action', 'open-webapp');
  open.className = 'pe-open';
  open.href = API_BASE + '/';
  open.target = '_blank';
  open.rel = 'noopener noreferrer';
  open.textContent = 'Mở trong web app';
  footer.appendChild(open);

  root.appendChild(footer);
  container.appendChild(root);
}

function formatResult(result: Record<string, unknown>, mode: DictMode): string {
  if (mode === 'translate') {
    const t = result['translation'];
    return typeof t === 'string' ? t : '';
  }
  const vi = result['vietnamese'];
  const phonetic = result['phonetic'];
  const parts: string[] = [];
  if (typeof vi === 'string' && vi) parts.push(vi);
  if (typeof phonetic === 'string' && phonetic) parts.push(phonetic);
  return parts.join('  ·  ');
}

/** Entry point for the action popup: load the pending selection, resolve auth, render. */
export async function load(): Promise<void> {
  const app = document.getElementById('app');
  if (!app) return;

  const pending = await chrome.storage.session.get('proenglishPending');
  const text = String(pending?.['proenglishPending']?.text ?? '').trim();
  if (!text) {
    renderPanel(app, { source: '', result: {}, signedIn: false, mode: 'translate' });
    return;
  }

  const token = await getToken();
  const signedIn = Boolean(token);
  const mode = decideMode(text, signedIn);

  renderPanel(app, { source: text, result: {}, signedIn, mode });

  try {
    const result = mode === 'define' && token
      ? (await defineWord(text, token)) as Record<string, unknown>
      : (await translateText(text)) as unknown as Record<string, unknown>;
    renderPanel(app, { source: text, result, signedIn, mode });
  } catch {
    renderPanel(app, {
      source: text,
      result: { translation: 'Không thể dịch lúc này. Vui lòng thử lại.' },
      signedIn,
      mode: 'translate',
    });
  }
}

if (typeof document !== 'undefined' && typeof chrome !== 'undefined') {
  document.addEventListener('DOMContentLoaded', () => { void load(); });
}
