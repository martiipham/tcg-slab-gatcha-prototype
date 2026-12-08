import test from 'node:test';
import assert from 'node:assert/strict';
import {
  commit, deriveIndex, deriveIndices, verify, mapWord, drawMessage, manifestHash, canonicalJson, randomServerSeed,
} from '../src/fairness.mjs';
import { uniformIndexFromBytes } from '../src/draw.mjs';

// Deliberately public, synthetic seeds. Never use these fixtures for real draws.
const SEED = '00'.repeat(32);
const OTHER_SEED = 'ab'.repeat(32);
const CLIENT = 'public-client';
const draw = (overrides = {}) => deriveIndex({
  serverSeedHex: SEED, clientSeed: CLIENT, nonce: 0, itemCount: 12, ...overrides,
});

async function revealed(overrides = {}) {
  const base = { revealedSeed: SEED, commitment: await commit(SEED), clientSeed: CLIENT, nonce: 0, itemCount: 12 };
  const { index } = await deriveIndex({
    serverSeedHex: base.revealedSeed, clientSeed: base.clientSeed, nonce: base.nonce, itemCount: base.itemCount,
  });
  return { ...base, expectedIndex: index, ...overrides };
}

test('matches fixed vectors independently calculated with Python hashlib/hmac', async () => {
  assert.equal(await commit(SEED), '66687aadf862bd776c8fc18b8e9f8e20089714856ee233b3902a591d0d5f2925');
  assert.equal(await commit(OTHER_SEED), '9a2db2e23f1504cd056606553ac049c5e718e8f9ce9233876df1a7a1821af885');
  assert.deepEqual(await draw(), { index: 11, attempts: 1 });
  assert.deepEqual(await draw({ nonce: 1 }), { index: 0, attempts: 1 });
  assert.deepEqual(await draw({ serverSeedHex: OTHER_SEED }), { index: 9, attempts: 1 });
  assert.deepEqual(await draw({ itemCount: Number.MAX_SAFE_INTEGER }), { index: 4528236061384575, attempts: 1 });
  assert.equal(await manifestHash([{ id: 'a', value_cents: 100 }, { id: 'b', value_cents: 300 }]),
    '2513bd5d3593bf59e9f8ac96c26b40c565327f464ecda8cb970b305ff91fd9b6');
});

test('derivation is deterministic, in bounds and uses the documented message', async () => {
  assert.equal(drawMessage(CLIENT, 7), 'public-client:7');
  assert.equal(drawMessage(CLIENT, 7, 2), 'public-client:7:2');
  for (const itemCount of [1, 2, 3, 12, 1000, Number.MAX_SAFE_INTEGER]) {
    for (let nonce = 0; nonce < 10; nonce += 1) {
      const a = await draw({ itemCount, nonce });
      assert.deepEqual(a, await draw({ itemCount, nonce }));
      assert.equal(a.index >= 0 && a.index < itemCount, true);
    }
  }
  const batch = await deriveIndices({ serverSeedHex: SEED, clientSeed: CLIENT, firstNonce: 3, count: 5, itemCount: 12 });
  for (let i = 0; i < 5; i += 1) assert.equal(batch[i], (await draw({ nonce: 3 + i })).index);
  assert.notEqual(await commit(randomServerSeed()), await commit(randomServerSeed()));
});

test('verification accepts the honest reveal and isolates each tampered field', async () => {
  const honest = await verify(await revealed());
  assert.equal(honest.valid, true);
  assert.equal(honest.commitmentMatches && honest.indexMatches, true);
  assert.equal((await verify(await revealed({ commitment: (await commit(SEED)).toUpperCase() }))).valid, true);

  // A different revealed seed fails the commitment even if it happens to give the same index.
  const swapped = await verify(await revealed({ revealedSeed: OTHER_SEED }));
  assert.equal(swapped.valid, false);
  assert.equal(swapped.commitmentMatches, false);

  // Changing nonce or client seed changes the recomputed index for these fixtures.
  for (const change of [{ nonce: 1 }, { clientSeed: 'public-client-2' }, { expectedIndex: 3 }]) {
    const result = await verify(await revealed(change));
    assert.equal(result.valid, false, JSON.stringify(change));
    assert.equal(result.commitmentMatches, true);
    assert.equal(result.indexMatches, false);
  }
  const otherCommitment = await verify(await revealed({ commitment: await commit(OTHER_SEED) }));
  assert.deepEqual([otherCommitment.valid, otherCommitment.commitmentMatches], [false, false]);
});

test('verification reports malformed reveals instead of throwing', async () => {
  for (const change of [
    { revealedSeed: 'zz' }, { commitment: 'bad' }, { clientSeed: 'has:colon' }, { clientSeed: '' },
    { nonce: -1 }, { nonce: 0.5 }, { itemCount: 0 }, { expectedIndex: -1 }, { expectedIndex: '0' },
  ]) {
    const result = await verify(await revealed(change));
    assert.equal(result.valid, false, JSON.stringify(change));
    assert.equal(typeof result.error, 'string');
  }
});

test('rejection mapping is exactly uniform over a small word space; plain modulo is not', () => {
  // Exhaustive: every 8-bit word, 12 outcomes. 256 = 21 x 12 + 4.
  const plain = Array(12).fill(0);
  const rejected = Array(12).fill(0);
  let tail = 0;
  for (let w = 0n; w < 256n; w += 1n) {
    plain[Number(w % 12n)] += 1;
    const index = mapWord(w, 12, 256n);
    if (index === null) tail += 1;
    else rejected[index] += 1;
  }
  assert.deepEqual(rejected, Array(12).fill(21));
  assert.equal(tail, 4);
  assert.deepEqual(plain.slice(0, 4), [22, 22, 22, 22]);
  assert.deepEqual(plain.slice(4), Array(8).fill(21));
  // Boundaries of the 64-bit tail, and power-of-two sizes that never reject.
  const max = (1n << 64n) - 1n;
  assert.equal(mapWord(max, 3), null);
  assert.equal(mapWord(max - 1n, 3), 2);
  assert.equal(mapWord(max, 2), 1);
  assert.equal(mapWord(max, 1), 0);
});

test('mapping agrees with the draw.mjs rejection reference', () => {
  const words = [0n, 1n, 5n, (1n << 63n) + 12345n, (1n << 64n) - 2n, 0x0123456789abcdefn];
  for (const itemCount of [1, 3, 7, 12, 1000, Number.MAX_SAFE_INTEGER]) {
    for (const value of words) {
      const bytes = new Uint8Array(8);
      new DataView(bytes.buffer).setBigUint64(0, value, false);
      const index = mapWord(value, itemCount);
      if (index === null) continue;
      assert.equal(uniformIndexFromBytes(itemCount, () => bytes).index, index);
    }
  }
});

test('100,000 fixed-seed draws pass a chi-square uniformity check', async () => {
  const itemCount = 12;
  const draws = 100_000;
  const results = await deriveIndices({ serverSeedHex: SEED, clientSeed: 'uniformity-check', count: draws, itemCount });
  const counts = Array(itemCount).fill(0);
  for (const index of results) counts[index] += 1;
  const expected = draws / itemCount;
  const chiSquare = counts.reduce((sum, observed) => sum + (observed - expected) ** 2 / expected, 0);
  // 11 degrees of freedom: the 0.001 upper critical value is 31.264. The seed is
  // fixed, so this is a deterministic regression check, not a fresh statistical test.
  assert.ok(chiSquare < 31.264, `chi-square ${chiSquare.toFixed(3)} with counts ${counts}`);
  assert.equal(counts.reduce((a, b) => a + b, 0), draws);
});

test('manifest hash is canonical and changes with any entry', async () => {
  const manifest = [{ id: 'a', value_cents: 100 }, { id: 'b', value_cents: 300 }];
  assert.equal(canonicalJson({ b: 1, a: [2, 'x'] }), '{"a":[2,"x"],"b":1}');
  assert.equal(await manifestHash(manifest), await manifestHash([{ value_cents: 100, id: 'a' }, { id: 'b', value_cents: 300 }]));
  assert.notEqual(await manifestHash(manifest), await manifestHash([{ id: 'a', value_cents: 101 }, manifest[1]]));
  assert.notEqual(await manifestHash(manifest), await manifestHash([...manifest].reverse()));
  assert.throws(() => canonicalJson({ value: 1.5 }), /safe integers/);
  assert.throws(() => canonicalJson({ value: undefined }), /JSON data/);
});

test('rejects invalid seeds, client seeds, nonces, counts and words', async () => {
  for (const serverSeedHex of ['', '00', 'x'.repeat(64), 42, null]) {
    await assert.rejects(draw({ serverSeedHex }), /serverSeedHex/);
    await assert.rejects(commit(serverSeedHex), /serverSeedHex/);
  }
  for (const clientSeed of ['', 'a:b', 'a b', 'x'.repeat(65), 7, null]) await assert.rejects(draw({ clientSeed }), /clientSeed/);
  for (const nonce of [-1, 0.5, NaN, Infinity, '0']) await assert.rejects(draw({ nonce }), /nonce/);
  for (const itemCount of [0, -1, 1.5, NaN, Number.MAX_SAFE_INTEGER + 1, '3']) await assert.rejects(draw({ itemCount }), /itemCount/);
  await assert.rejects(deriveIndices({ serverSeedHex: SEED, clientSeed: CLIENT, count: -1, itemCount: 3 }), /count/);
  assert.throws(() => mapWord(-1n, 3), /word/);
  assert.throws(() => mapWord(1n << 64n, 3), /word/);
  assert.throws(() => mapWord(1, 3), /word/);
  assert.throws(() => mapWord(0n, 300, 256n), /exceed/);
});
