import test from 'node:test';
import assert from 'node:assert/strict';
import { classifyFailure, recoveryFor } from '../supporting-work/forge/recovery.mjs';
import { createExecutionRecord, verifyAuditChain, GENESIS } from '../supporting-work/forge/audit.mjs';

const input = (overrides = {}) => ({
  sequence: 0, runId: 'synthetic-run', taskId: 'synthetic-import', attempt: 1,
  status: 'failed', durationMs: 1000, errorCategory: 'transient', ...overrides,
});
function sampleChain() {
  const first = createExecutionRecord(input());
  const second = createExecutionRecord(input({ sequence: 1, attempt: 2 }), first.hash);
  const third = createExecutionRecord(input({
    sequence: 2, attempt: 3, status: 'succeeded', errorCategory: null, durationMs: 120,
  }), second.hash);
  return [first, second, third];
}

test('classifies structured failure types, prioritising access failures', () => {
  assert.equal(classifyFailure({ code: 'ECONNRESET' }), 'transient');
  assert.equal(classifyFailure({ status: 429 }), 'transient');
  assert.equal(classifyFailure({ code: 'OUT_OF_MEMORY' }), 'resource');
  assert.equal(classifyFailure({ code: 'INVALID_JSON' }), 'input');
  assert.equal(classifyFailure({ code: 'ECONNRESET', status: 401 }), 'permission');
  assert.equal(classifyFailure({ message: 'ETIMEDOUT in arbitrary private text' }), 'unknown');
});

test('transient recovery has bounded attempts and explicit backoff', () => {
  const failure = { status: 503 };
  assert.deepEqual(recoveryFor(failure, 1), {
    category: 'transient', action: 'retry', retry: true, nextAttempt: 2,
    delayMs: 250, maxAttempts: 3,
  });
  assert.equal(recoveryFor(failure, 2).delayMs, 500);
  for (const attempt of [3, 4, Number.MAX_SAFE_INTEGER]) {
    const result = recoveryFor(failure, attempt);
    assert.equal(result.retry, false);
    assert.equal(result.action, 'stop');
    assert.equal(result.nextAttempt, null);
    assert.equal(result.delayMs, 0);
  }
});

test('resource failures defer once; invalid input and access failures never retry', () => {
  assert.equal(recoveryFor({ code: 'CAPACITY_LIMIT' }, 1).action, 'defer');
  assert.equal(recoveryFor({ code: 'CAPACITY_LIMIT' }, 1).nextAttempt, 2);
  assert.equal(recoveryFor({ code: 'CAPACITY_LIMIT' }, 2).retry, false);
  for (const failure of [{ code: 'INVALID_INPUT' }, { status: 403 }, {}]) {
    for (const attempt of [1, 2, 10]) assert.equal(recoveryFor(failure, attempt).retry, false);
  }
});

test('rejects invalid attempts instead of silently changing retry budgets', () => {
  for (const attempt of [0, -1, 0.5, NaN, Infinity, '1', Number.MAX_SAFE_INTEGER + 1]) {
    assert.throws(() => recoveryFor({}, attempt), /attempt/);
  }
});

test('execution records use explicit fields and omit arbitrary private payloads', () => {
  const record = createExecutionRecord(input({
    prompt: 'synthetic private prompt marker', errorMessage: 'synthetic private error marker',
    credentials: { example: 'synthetic credential marker' }, nested: { arbitrary: true },
  }));
  const serialized = JSON.stringify(record);
  assert.equal(serialized.includes('marker'), false);
  assert.equal(Object.hasOwn(record, 'prompt'), false);
  assert.equal(Object.hasOwn(record, 'credentials'), false);
  assert.equal(record.prevHash, GENESIS);
  assert.equal(record.hash.length, 64);
  assert.equal(Object.isFrozen(record), true);
});

test('valid records verify against a retained checkpoint', () => {
  const records = sampleChain();
  const result = verifyAuditChain(records, { expectedLength: 3, expectedHeadHash: records[2].hash });
  assert.equal(result.valid, true);
  assert.equal(result.count, 3);
  assert.equal(result.headHash, records[2].hash);
  assert.deepEqual(result.errors, []);
});

test('detects a modified event even if links are untouched', () => {
  const records = sampleChain();
  records[1] = { ...records[1], durationMs: 7 };
  const result = verifyAuditChain(records);
  assert.equal(result.valid, false);
  assert.equal(result.errors[0].index, 1);
});

test('detects missing, reordered, duplicated and extra-field records', () => {
  const [a, b, c] = sampleChain();
  for (const changed of [[a, c], [b, a, c], [a, b, b, c], [a, { ...b, prompt: 'extra' }, c]]) {
    assert.equal(verifyAuditChain(changed).valid, false);
  }
});

test('suffix removal requires an external checkpoint to detect', () => {
  const records = sampleChain();
  const shortened = records.slice(0, 2);
  assert.equal(verifyAuditChain(shortened).valid, true, 'A self-consistent prefix cannot reveal its missing suffix');
  assert.equal(verifyAuditChain(shortened, { expectedLength: 3 }).valid, false);
  assert.equal(verifyAuditChain(shortened, { expectedHeadHash: records[2].hash }).valid, false);
});

test('a rewritten chain can pass local verification but differs from retained head', () => {
  const original = sampleChain();
  const changed = [];
  for (const record of original) {
    changed.push(createExecutionRecord({ ...record, durationMs: record.durationMs + 1 },
      changed.at(-1)?.hash ?? GENESIS));
  }
  assert.equal(verifyAuditChain(changed).valid, true);
  assert.equal(verifyAuditChain(changed, { expectedHeadHash: original.at(-1).hash }).valid, false);
});

test('rejects invalid record fields and malformed verification inputs', () => {
  for (const invalid of [
    { sequence: -1 }, { attempt: 0 }, { durationMs: Infinity }, { durationMs: -1 },
    { runId: '../invalid' }, { taskId: 'a'.repeat(65) }, { status: 'unknown' },
    { status: 'succeeded', errorCategory: 'transient' }, { errorCategory: null },
    { errorCategory: 'arbitrary-message' },
  ]) assert.throws(() => createExecutionRecord(input(invalid)), TypeError);
  assert.throws(() => createExecutionRecord(input(), 'not-a-hash'), /prevHash/);
  assert.equal(verifyAuditChain([null]).valid, false);
  assert.equal(verifyAuditChain([{ ...sampleChain()[0], schemaVersion: 2 }]).valid, false);
  assert.throws(() => verifyAuditChain(null), /array/);
  assert.throws(() => verifyAuditChain([], { expectedLength: -1 }), /expectedLength/);
  assert.throws(() => verifyAuditChain([], { expectedHeadHash: 'bad' }), /expectedHeadHash/);
  assert.equal(verifyAuditChain([], { expectedLength: 0, expectedHeadHash: GENESIS }).valid, true);
});
