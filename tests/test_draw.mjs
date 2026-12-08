import test from 'node:test';
import assert from 'node:assert/strict';
import {
  commitmentForSeed, verifyCommitment, drawUniformIndex, uniformIndexFromBytes,
} from '../src/draw.mjs';

// Deliberately public, synthetic seed. Never use these fixtures for real draws.
const PUBLIC_SEED = '00'.repeat(32);
const SCOPE = 'public-demo:inventory-v1';
const draw = (overrides = {}) => drawUniformIndex({
  seedHex: PUBLIC_SEED, scope: SCOPE, nonce: 7, itemCount: 11, ...overrides,
});
const word = (value) => {
  const buffer = Buffer.alloc(8);
  buffer.writeBigUInt64BE(value);
  return buffer;
};

test('matches fixed vectors independently calculated with Python hashlib/hmac', () => {
  assert.equal(commitmentForSeed(PUBLIC_SEED, SCOPE),
    'e660a9b37f9f3af6352c357d70d0972195e57421c7b5bd67c7667832df410ee6');
  assert.deepEqual(draw(), { index: 9, attempts: 1 });
  assert.deepEqual(draw({ itemCount: Number.MAX_SAFE_INTEGER }), {
    index: 4138076468043594, attempts: 1,
  });
  assert.deepEqual(draw({ scope: 'public-demo:inventory-v2' }), { index: 1, attempts: 1 });
});

test('commitment binds seed and scope, with canonical hex case', () => {
  const seed = 'ab'.repeat(32);
  const commitment = commitmentForSeed(seed, SCOPE);
  assert.equal(verifyCommitment({ seedHex: seed.toUpperCase(), scope: SCOPE, commitment }), true);
  assert.equal(verifyCommitment({ seedHex: PUBLIC_SEED, scope: SCOPE, commitment }), false);
  assert.equal(verifyCommitment({ seedHex: seed, scope: `${SCOPE}:changed`, commitment }), false);
});

test('rejects the biased tail before mapping accepted values', () => {
  const requested = [];
  const values = [word((1n << 64n) - 1n), word(5n)];
  const result = uniformIndexFromBytes(3, (attempt) => {
    requested.push(attempt);
    return values[attempt];
  });
  assert.deepEqual(requested, [0, 1]);
  assert.deepEqual(result, { index: 2, attempts: 2 });
});

test('power-of-two and singleton ranges accept the largest 64-bit word', () => {
  const maximum = () => word((1n << 64n) - 1n);
  assert.deepEqual(uniformIndexFromBytes(1, maximum), { index: 0, attempts: 1 });
  assert.deepEqual(uniformIndexFromBytes(2, maximum), { index: 1, attempts: 1 });
});

test('a broken test byte source cannot cause an unbounded loop', () => {
  let calls = 0;
  assert.throws(() => uniformIndexFromBytes(3, () => {
    calls += 1;
    return word((1n << 64n) - 1n);
  }, { maxAttempts: 3 }), /attempt limit/);
  assert.equal(calls, 3);
});

test('replay is deterministic and outputs remain in bounds', () => {
  for (const itemCount of [1, 2, 3, 19, 1000, Number.MAX_SAFE_INTEGER]) {
    for (let nonce = 0; nonce < 25; nonce += 1) {
      const result = draw({ itemCount, nonce });
      assert.deepEqual(result, draw({ itemCount, nonce }));
      assert.equal(Number.isSafeInteger(result.index), true);
      assert.equal(result.index >= 0 && result.index < itemCount, true);
    }
  }
});

test('rejects invalid seeds, counts, nonces, scope and commitments', () => {
  for (const seedHex of ['', '00', 'x'.repeat(64), 42, null]) {
    assert.throws(() => draw({ seedHex }), /seedHex/);
  }
  for (const itemCount of [0, -1, 1.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '3']) {
    assert.throws(() => draw({ itemCount }), /itemCount/);
  }
  for (const nonce of [-1, 0.5, NaN, Infinity, Number.MAX_SAFE_INTEGER + 1, '0']) {
    assert.throws(() => draw({ nonce }), /nonce/);
  }
  for (const scope of ['', null, 'a'.repeat(513)]) assert.throws(() => draw({ scope }), /scope/);
  assert.throws(() => verifyCommitment({ seedHex: PUBLIC_SEED, scope: SCOPE, commitment: 'bad' }), /commitment/);
});

test('rejects invalid injected sources and attempt limits', () => {
  assert.throws(() => uniformIndexFromBytes(3, null), /readWord/);
  for (const bytes of [Buffer.alloc(7), Buffer.alloc(9), [], '12345678']) {
    assert.throws(() => uniformIndexFromBytes(3, () => bytes), /eight bytes/);
  }
  for (const maxAttempts of [0, -1, 0.5, Infinity, 1_000_001]) {
    assert.throws(() => uniformIndexFromBytes(3, () => word(0n), { maxAttempts }), /maxAttempts/);
  }
});
