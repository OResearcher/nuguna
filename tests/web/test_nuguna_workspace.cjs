const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');

const web = path.resolve(__dirname, '../../easyread/web');
const read = file => fs.readFileSync(path.join(web, file), 'utf8');
const style = file => '<link rel="stylesheet" href="/web/css/' + file + '">';

for (const page of ['library', 'reader', 'tabs']) {
  test(page + ' loads the new workspace styles from local, exportable links', () => {
    const html = read(page + '.html');
    const foundation = html.indexOf(style('nuguna-foundation.css'));
    const workspace = html.indexOf(style('nuguna-' + page + '.css'));
    assert.ok(foundation > html.indexOf(style('base.css')), 'Common tokens follow base.css');
    assert.ok(workspace > foundation, 'Only the workspace stylesheet overrides old components');
    assert.equal(html.includes('nuguna-chrome.css'), false);
    assert.ok(read('css/nuguna-' + page + '.css').length > 100);
  });
}

test('library keeps search and import together and links to the current reading flow', () => {
  const html = read('library.html');
  const toolbar = html.slice(html.indexOf('class="topbar"'), html.indexOf('class="list-head"'));
  for (const id of ['q', 'importBtn', 'librarySidebarBtn']) assert.match(toolbar, new RegExp('id="' + id + '"'));
  for (const mode of ['list', 'gallery']) assert.match(toolbar, new RegExp('data-desk-layout="' + mode + '"'));
  assert.match(html, /id="ngResume"/);
  assert.doesNotMatch(html, /ng-paper-art|ng-mast/, 'The collection opens directly, without a marketing banner');
  for (const key of ['all', 'reading', 'unread', 'done', 'starred']) assert.match(html, new RegExp('data-desk-view="' + key + '"'));
  assert.match(html, /id="ngResumeMeter"/);
  const library = read('js/library/app.js');
  assert.match(library, /#ngResume, #list \[data-open-paper\]/, 'Both direct routes preserve the return location');
  assert.match(library, /data-paper-detail aria-controls="detail"/, 'Details is independently reachable');
});

test('reader retains a single on-screen reading-mode switch and a separate tool band', () => {
  const html = read('reader.html');
  const bar = html.slice(html.indexOf('id="bar"'), html.indexOf('</header>'));
  for (const mode of ['original', 'translation', 'both']) {
    assert.equal(bar.split('data-view="' + mode + '"').length, 2);
  }
  assert.match(bar, /data-reader-find/);
  assert.match(bar, /data-act="notes"/);
  assert.match(bar, /class="ng-reading-band"/);
});

test('reader top bar opens Ask AI directly, next to notes', () => {
  const html = read('reader.html');
  const group = html.slice(html.indexOf('ng-reader-command-group'));
  const notes = group.indexOf('data-act="notes"');
  const chat = group.search(/<button[^>]*data-act="chat"/);
  assert.ok(notes >= 0, 'The command group keeps the notes button');
  assert.ok(chat > notes, 'Ask AI follows the notes button in the command group');
  const button = group.slice(chat, group.indexOf('>', chat) + 1);
  assert.match(button, /aria-controls="readerDock"/);
  assert.match(button, /\shidden[\s>]/, 'Ask AI stays hidden until chat is allowed');
  assert.match(read('js/reader/panels.js'), /act === "chat"[\s\S]{0,120}PR\.toggleChat/);
  assert.match(read('js/reader/reader-dock.js'), /\[data-act="chat"\][\s\S]{0,400}aria-expanded|aria-expanded[\s\S]{0,400}\[data-act="chat"\]/);
});
