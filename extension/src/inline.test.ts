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

test('mountInline clamps the card inside the viewport when anchored near the bottom-right', async () => {
  const dom = new JSDOM('<body><p>paragraph</p></body>');
  const doc = dom.window.document;
  // JSDOM defaults to 1024x768. Anchor near the corner, like a paragraph
  // selected at the bottom of the page.
  const anchor = { x: 1000, y: 750 };

  await mountInline(doc, anchor, 'paragraph', async (text) => ({
    source: text,
    result: { translation: 'đoạn văn' },
    signedIn: false,
    mode: 'translate',
  }));

  const card = doc.querySelector('.pe-inline') as HTMLElement;
  assert.ok(card);
  const left = parseInt(card.style.left, 10);
  const top = parseInt(card.style.top, 10);
  assert.ok(left + 340 <= dom.window.innerWidth, `left ${left} + 340 exceeds viewport`);
  assert.ok(top + 260 <= dom.window.innerHeight, `top ${top} + 260 exceeds viewport`);
  assert.ok(left >= 0 && top >= 0, 'card should stay in positive coordinates');
});
