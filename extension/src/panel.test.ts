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
  renderPanel(el, {
    source: 'serendipity',
    result: {
      word: 'serendipity',
      phonetic: '/ˌserənˈdɪpəti/',
      entries: [{ partOfSpeech: 'noun', definitions: [{ en: 'the occurrence of finding something good by chance', vi: 'sự tình cờ may mắn', example: 'Finding this cafe was pure serendipity.', exampleVi: 'Tìm thấy quán này thật là tình cờ.' }], synonyms: ['chance'], antonyms: ['design'] }],
      collocations: ['pure serendipity'],
    },
    signedIn: true,
    mode: 'define',
  });
  assert.ok(el.querySelector('[data-action=save]'));
  const resultText = el.querySelector('#result')?.textContent ?? '';
  assert.ok(resultText.includes('sự tình cờ may mắn'), 'renders definition vi');
  assert.ok(resultText.includes('Finding this cafe was pure serendipity.'), 'renders example en');
  assert.ok(resultText.includes('noun'), 'renders part of speech');
  const openLink = el.querySelector('a[data-action=open-webapp]') as HTMLAnchorElement;
  assert.equal(openLink.href, API_BASE + '/');
});
