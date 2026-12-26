import assert from 'node:assert/strict';
import { beforeEach, describe, it } from 'node:test';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { sampleResults, samples } from '../src/lib/demo.ts';
import spec from '../src/lib/spec.json';
import { GlimpseProvider } from '../src/lib/store.tsx';
import { scanTitle } from '../src/lib/titles.ts';
import * as SecureStore from './support/mocks/expo-secure-store.mjs';
import { render, reset } from './support/mocks/react.mjs';

describe('bundled samples', () => {
  it('have a result for every sample, with every field the schema requires', () => {
    for (const s of samples) {
      const result = sampleResults[s.id];
      assert.ok(result, `${s.id} result`);
      for (const key of spec.schemas[s.mode].required) assert.ok(key in result, `${s.id} is missing ${key}`);
    }
    assert.deepEqual(samples.map((s) => s.mode).sort(), ['menu', 'plant', 'receipt']);
  });

  it('add up on the sample receipt', () => {
    const r = sampleResults['sample-receipt'];
    const items = r.items.reduce((s, it) => s + it.quantity * it.price, 0);
    assert.ok(Math.abs(items - r.subtotal) < 0.01, `items ${items} vs subtotal ${r.subtotal}`);
    assert.ok(Math.abs(r.subtotal + r.tax + r.tip - r.total) < 0.01);
  });

  it('give each scan a readable title', () => {
    const scan = (id) => ({ mode: samples.find((s) => s.id === id).mode, result: sampleResults[id] });
    const r = sampleResults['sample-receipt'];
    assert.equal(scanTitle(scan('sample-receipt')), `${r.merchant} · ${r.currency}${r.total.toFixed(2)}`);
    assert.match(scanTitle(scan('sample-menu')), / · \d+ dishes$/);
    assert.equal(scanTitle(scan('sample-plant')), sampleResults['sample-plant'].common_name);
    assert.equal(scanTitle({ mode: 'receipt', result: { merchant: '', currency: '$', total: 3 } }), 'Receipt · $3.00');
  });
});

describe('scan history store', () => {
  const flush = () => new Promise((r) => setTimeout(r, 0));
  async function mount() {
    reset();
    const store = () => render(GlimpseProvider, { children: null }).props.value;
    store();
    await flush();
    return store;
  }
  const scan = (id) => ({
    id,
    mode: 'plant',
    imageUri: 'x',
    createdAt: 1,
    result: sampleResults['sample-plant'],
    followUps: [],
  });

  beforeEach(async () => {
    AsyncStorage.__reset();
    await SecureStore.deleteItemAsync('glimpse_api_key');
  });

  it('keeps the API key in SecureStore, trimmed, and clears it when blank', async () => {
    const store = await mount();
    await store().saveApiKey('  sk-ant-example  ');
    assert.equal(store().apiKey, 'sk-ant-example');
    assert.equal(SecureStore.__peek('glimpse_api_key'), 'sk-ant-example');
    await store().saveApiKey('   ');
    assert.equal(store().apiKey, '');
    assert.equal(SecureStore.__peek('glimpse_api_key'), null);
  });

  it('keeps the newest 20 scans and their follow-ups', async () => {
    const store = await mount();
    for (let i = 1; i <= 22; i++) store().addScan(scan(`s${i}`));
    let s = store();
    assert.equal(s.scans.length, 20);
    assert.equal(s.scans[0].id, 's22');
    assert.equal(s.scans.at(-1).id, 's3');
    s.addFollowUp('s22', 'Is it toxic?', 'Yes, to cats.');
    s = store();
    assert.deepEqual(s.scans[0].followUps, [{ q: 'Is it toxic?', a: 'Yes, to cats.' }]);
    await flush();
    assert.equal(JSON.parse(await AsyncStorage.getItem('glimpse:v1')).scans.length, 20);
  });

  it('remembers full images for the session and forgets them on delete', async () => {
    const store = await mount();
    const img = { base64: 'AAAA', mediaType: 'image/jpeg' };
    store().addScan(scan('a'), img);
    assert.equal(store().imageFor('a'), img);
    store().removeScan('a');
    const s = store();
    assert.equal(s.imageFor('a'), undefined);
    assert.equal(s.scans.length, 0);
  });
});
