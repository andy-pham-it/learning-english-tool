import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { mountInline } from './inline';
import type { PanelState } from './panel';

test('mountInline anchors a closeable card below the selection and fills it with lookup results', async () => {
  const dom = new JSDOM('<body><p id="p">serendipity</p></body>');
  const doc = dom.window.document;
  const anchor = { x: 120, y: 200 };

  const states: PanelState[] = [];
  await mountInline(doc, anchor, 'serendipity', async (text) => {
    const state: PanelState = { source: text, result: { translation: 'sự tình cờ' }, signedIn: false, mode: 'translate' };
    states.push(state);
    return state;
  });

  const card = doc.querySelector('.pe-inline');
  assert.ok(card, 'inline card should be mounted');
  assert.equal((card as HTMLElement).style.left, '128px');
  assert.equal((card as HTMLElement).style.top, '208px');
  assert.equal(card!.querySelector('#source')?.textContent, 'serendipity');
  assert.equal(card!.querySelector('#result')?.textContent, 'sự tình cờ');
  assert.ok(card!.querySelector('[data-action=close]'), 'close button should exist');

  card!.querySelector('[data-action=close]')!.dispatchEvent(new dom.window.MouseEvent('click', { bubbles: true }));
  assert.equal(doc.querySelector('.pe-inline'), null, 'close should remove the card');
  assert.equal(states.length, 1);
});
