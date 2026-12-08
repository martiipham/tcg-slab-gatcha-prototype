import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  escapeHtml, manifestFromInventory, validateFloorResults, validateFmvResults,
  renderFloorReadout, renderFmvReadout, runVerification,
} from '../apps/demo/panels.mjs';
import { commit, deriveIndex } from '../src/fairness.mjs';

// Importing the module in Node performs no DOM work: start() runs only when a document exists.
const fixture = (name) => JSON.parse(readFileSync(new URL(`../examples/${name}`, import.meta.url), 'utf8'));
const inventory = fixture('scenarios.json').inventory;
const economics = fixture('economics-results.json');
const fmv = fixture('fmv-results.json');
const manifest = manifestFromInventory(inventory);
const SEED = '00'.repeat(32);

async function honestFields(overrides = {}) {
  const { index } = await deriveIndex({ serverSeedHex: SEED, clientSeed: 'collector-1', nonce: 4, itemCount: manifest.length });
  return {
    revealedSeed: SEED, commitment: await commit(SEED), clientSeed: 'collector-1', nonce: '4', expectedIndex: String(index), ...overrides,
  };
}

test('every element the panel script uses exists in the demo page', () => {
  const html = readFileSync(new URL('../apps/demo/index.html', import.meta.url), 'utf8');
  const script = readFileSync(new URL('../apps/demo/panels.mjs', import.meta.url), 'utf8');
  const ids = [...script.matchAll(/\$\('#([a-z-]+)'\)/g)].map((match) => match[1]);
  assert.ok(ids.length > 10);
  for (const id of new Set(ids)) assert.match(html, new RegExp(`id="${id}"`), id);
  assert.match(html, /<script type="module" src="panels\.mjs"><\/script>/);
  for (const id of ['draw-result', 'verify-result', 'floor-status', 'fmv-status']) {
    assert.match(html, new RegExp(`id="${id}"[^>]*role="status"`), id);
  }
});

test('manifest keeps inventory order and rejects malformed entries', () => {
  assert.equal(manifest.length, 12);
  assert.deepEqual(manifest[0], { id: 'sample-01', name: 'Amber Orbit', market_value_cents: 2800 });
  for (const bad of [[], null, [{ ...inventory[0], id: 'Bad ID' }], [{ ...inventory[0], market_value_cents: 1.5 }], [null]]) {
    assert.throws(() => manifestFromInventory(bad));
  }
});

test('floor readout shows the generated synthetic results', () => {
  const html = renderFloorReadout(validateFloorResults(economics));
  for (const text of ['$56.00', '$47.65 in credits', '$48.43 cash', '16.7%', '69.1%', '$10.32', '$6.33', '$2.35', '85%']) {
    assert.ok(html.includes(text), text);
  }
  assert.match(html, /50% breakage<\/th><td>\$15\.93/);
});

test('floor results are rejected when missing, non-finite or impossible', () => {
  const mutations = [
    (data) => { delete data.floor_buyback; },
    (data) => { data.data_status = 'live'; },
    (data) => { data.floor_buyback.neutral_buyback_rate = null; },
    (data) => { data.floor_buyback.customer_keep_value_cents = '5600'; },
    (data) => { data.floor_buyback.floor_hit_probability = 1.2; },
    (data) => { data.floor_buyback.inputs.price_cents = 0; },
    (data) => { data.floor_buyback.breakage_sensitivity = [null]; },
  ];
  for (const mutate of mutations) {
    const data = structuredClone(economics);
    mutate(data);
    assert.throws(() => validateFloorResults(data), /floor and buyback/);
  }
});

test('FMV readout shows status, bands and signed listing differences', () => {
  const html = renderFmvReadout(validateFmvResults(fmv));
  for (const text of ['Solar Trace', '$106.66', '$105.02–$120.89', '22 of 28', '−7.18%', '+20.95%', 'no estimate', 'data-status="thin"', 'data-status="insufficient"']) {
    assert.ok(html.includes(text), text);
  }
  const hostile = structuredClone(fmv);
  hostile.items[0].name = '<img src=x onerror=alert(1)>';
  const escaped = renderFmvReadout(validateFmvResults(hostile));
  assert.ok(!escaped.includes('<img'));
  assert.ok(escaped.includes(escapeHtml('<img src=x onerror=alert(1)>')));
});

test('FMV results are rejected when statuses, positions or numbers are inconsistent', () => {
  const mutations = [
    (data) => { data.items = []; },
    (data) => { data.items[0].status = 'great'; },
    (data) => { data.items[2].fmv_cents = null; },
    (data) => { data.items[0].fmv_cents = 100; },
    (data) => { data.listings[0].position = 'bargain'; },
    (data) => { data.listings[0].ask_cents = 1.5; },
    (data) => { data.listings[0].percent_vs_fmv = Infinity; },
    (data) => { delete data.listings[0].estimate_status; },
    (data) => { data.currency = 'USD'; },
  ];
  for (const mutate of mutations) {
    const data = structuredClone(fmv);
    mutate(data);
    assert.throws(() => validateFmvResults(data), /FMV/);
  }
});

test('verification panel logic passes an honest reveal and names the failing check', async () => {
  const honest = await runVerification(await honestFields(), manifest);
  assert.equal(honest.valid, true);
  assert.match(honest.html, /Verified\./);
  assert.equal((honest.html.match(/check-pass/g) ?? []).length, 2);

  const tamperedNonce = await runVerification(await honestFields({ nonce: '5' }), manifest);
  // For this public fixture, nonce 4 gives index 7 and nonce 5 gives index 1.
  assert.deepEqual([tamperedNonce.commitmentMatches, tamperedNonce.indexMatches, tamperedNonce.index], [true, false, 1]);
  const wrongClaim = await runVerification(await honestFields({ expectedIndex: '8' }), manifest);
  assert.equal(wrongClaim.valid, false);
  assert.match(wrongClaim.html, /differs from/);
  const wrongSeed = await runVerification(await honestFields({ revealedSeed: 'ab'.repeat(32) }), manifest);
  assert.equal(wrongSeed.commitmentMatches, false);
  assert.match(wrongSeed.html, /check-fail/);

  for (const nonce of ['1e3', '-1', '', '0x2', '1.5']) {
    const result = await runVerification(await honestFields({ nonce }), manifest);
    assert.equal(result.valid, false, nonce);
    assert.match(result.html, /Not verified\./);
  }
  const malformed = await runVerification(await honestFields({ revealedSeed: '<b>' }), manifest);
  assert.ok(!malformed.html.includes('<b>'));
});
