import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { sampleResults } from '../src/lib/demo.ts';
import { exportFileName, scanToText } from '../src/lib/export.ts';
import { forUpload, MAX_THUMB } from '../src/lib/history.ts';
import { mergeScans, queue } from '../src/lib/outbox.ts';
import { filterScans } from '../src/lib/search.ts';

const scan = (id, mode, over = {}) => ({
  id,
  mode,
  imageUri: '',
  createdAt: Date.UTC(2026, 11, 18, 9, 42),
  result: sampleResults[`sample-${mode}`],
  followUps: [],
  ...over,
});

describe('text export (made on the device)', () => {
  it('writes a receipt with items and totals', () => {
    const text = scanToText(scan('r', 'receipt', { followUps: [{ q: 'Tip?', a: '$5.00' }] }));
    assert.match(text, /^Brew Lab Cafe · \$40\.54/);
    assert.match(text, /1 × Oat milk latte {2}\$5\.40/);
    assert.match(text, /Total: \$40\.54/);
    assert.match(text, /Q: Tip\?\n {2}A: \$5\.00/);
    assert.match(text, /Glimpse \(concept app · Designed and Developed by Tajé Pierre André Thomas\)$/);
  });

  it('writes menus and plants', () => {
    const menu = scanToText(scan('m', 'menu'));
    assert.match(menu, /Restaurant: Trattoria Luna/);
    assert.match(menu, /Dishes:\n {2}• /);
    const plant = scanToText(scan('p', 'plant'));
    assert.match(plant, /Confidence: 91%/);
    assert.match(plant, /Pets: toxic/);
  });

  it('names the file safely', () => {
    assert.equal(exportFileName(scan('r', 'receipt')), 'glimpse-brew-lab-cafe-40-54.txt');
  });
});

describe('history on the phone', () => {
  it('keeps only the latest change per scan in the outbox', () => {
    let box = queue([], { kind: 'save', scan: scan('a', 'menu') });
    box = queue(box, { kind: 'save', scan: scan('b', 'menu') });
    box = queue(box, { kind: 'delete', id: 'a' });
    assert.deepEqual(
      box.map((x) => x.kind + ':' + (x.id ?? x.scan.id)),
      ['save:b', 'delete:a'],
    );
  });

  it('merges a download with what is still waiting', () => {
    const server = [scan('old', 'menu', { createdAt: 1 }), scan('gone', 'menu', { createdAt: 3 })];
    const local = [scan('new', 'plant', { createdAt: 5 })];
    const box = [
      { kind: 'save', scan: local[0] },
      { kind: 'delete', id: 'gone' },
    ];
    assert.deepEqual(
      mergeScans(server, local, box, 20).map((s) => s.id),
      ['new', 'old'],
    );
  });

  it('searches and filters scans on the phone', () => {
    const list = [scan('r', 'receipt'), scan('m', 'menu'), scan('p', 'plant')];
    assert.deepEqual(
      filterScans(list, 'croissant', '').map((s) => s.id),
      ['r'],
    );
    assert.deepEqual(
      filterScans(list, '', 'plant').map((s) => s.id),
      ['p'],
    );
    assert.equal(filterScans(list, 'croissant', 'menu').length, 0);
  });

  it('uploads a thumbnail only when it is small', () => {
    assert.equal(forUpload(scan('a', 'menu', { imageUri: 'data:image/jpeg;base64,QUJD' })).imageUri.length > 0, true);
    const big = 'data:image/jpeg;base64,' + 'A'.repeat(MAX_THUMB);
    assert.equal(forUpload(scan('a', 'menu', { imageUri: big })).imageUri, '');
    assert.equal(forUpload(scan('a', 'menu', { imageUri: 'file:///photo.jpg' })).imageUri, '');
  });
});
