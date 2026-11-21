import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM } from 'jsdom';
import { renderPanel } from './panel';
import { API_BASE } from './api';

function container(): HTMLElement {
  const dom = new JSDOM('<div id="app"></div>');
  return dom.window.document.getElementById('app')!;
}

test('hides Save when signed out', () => {
  const el = container();
  renderPanel(el, { source: 'serendipity', result: { translation: '意外的发现' }, signedIn: false, mode: 'translate' });
  assert.equal(el.querySelector('[data-action=save]'), null);
  assert.equal(el.querySelector('#source')?.textContent, 'serendipity');
});

test('shows Save for signed-in define and opens the web app at API_BASE', () => {
  const el = container();
  renderPanel(el, { source: 'serendipity', result: { vietnamese: 'sự tình cờ' }, signedIn: true, mode: 'define' });
  assert.ok(el.querySelector('[data-action=save]'));
  const openLink = el.querySelector('a[data-action=open-webapp]') as HTMLAnchorElement;
  assert.equal(openLink.href, API_BASE + '/');
});
