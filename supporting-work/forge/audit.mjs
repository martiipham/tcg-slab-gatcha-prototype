import { createHash } from 'node:crypto';

export const GENESIS = 'genesis';
const HASH = /^[0-9a-f]{64}$/;
const ID = /^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/;
const STATUSES = new Set(['succeeded', 'failed', 'deferred', 'stopped']);
const CATEGORIES = new Set(['transient', 'resource', 'input', 'permission', 'unknown']);
const RECORD_KEYS = ['schemaVersion', 'sequence', 'runId', 'taskId', 'attempt', 'status', 'durationMs', 'errorCategory', 'prevHash', 'hash'];

function assertInteger(value, field, minimum = 0) {
  if (!Number.isSafeInteger(value) || value < minimum) {
    throw new TypeError(`${field} must be a safe integer at least ${minimum}`);
  }
}

function recordBody(input, prevHash) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw new TypeError('record input must be an object');
  if (prevHash !== GENESIS && (typeof prevHash !== 'string' || !HASH.test(prevHash))) throw new TypeError('prevHash must be genesis or a SHA-256 digest');
  assertInteger(input.sequence, 'sequence');
  assertInteger(input.attempt, 'attempt', 1);
  assertInteger(input.durationMs, 'durationMs');
  for (const field of ['runId', 'taskId']) {
    if (typeof input[field] !== 'string' || !ID.test(input[field])) throw new TypeError(`${field} must be a short synthetic identifier`);
  }
  if (!STATUSES.has(input.status)) throw new TypeError('Unsupported status');
  const errorCategory = input.errorCategory ?? null;
  if (errorCategory !== null && !CATEGORIES.has(errorCategory)) throw new TypeError('Unsupported error category');
  if (input.status === 'succeeded' && errorCategory !== null) throw new TypeError('Successful records cannot have an error category');
  if (input.status !== 'succeeded' && errorCategory === null) throw new TypeError('Unsuccessful records require an error category');
  // Construct explicitly. Arbitrary input fields, prompts and error messages are omitted.
  return {
    schemaVersion: 1,
    sequence: input.sequence,
    runId: input.runId,
    taskId: input.taskId,
    attempt: input.attempt,
    status: input.status,
    durationMs: input.durationMs,
    errorCategory,
    prevHash,
  };
}

function hashBody(body) {
  return createHash('sha256').update(JSON.stringify(body)).digest('hex');
}

export function createExecutionRecord(input, prevHash = GENESIS) {
  const body = recordBody(input, prevHash);
  return Object.freeze({ ...body, hash: hashBody(body) });
}

/**
 * Checks internal consistency. Optional externally retained head/length detect
 * suffix deletion. A local hash chain does not prevent rewriting the whole log,
 * prove the events happened, or authenticate its author.
 */
export function verifyAuditChain(records, { expectedHeadHash, expectedLength } = {}) {
  if (!Array.isArray(records)) throw new TypeError('records must be an array');
  if (expectedLength !== undefined) assertInteger(expectedLength, 'expectedLength');
  if (expectedHeadHash !== undefined && expectedHeadHash !== GENESIS &&
      (typeof expectedHeadHash !== 'string' || !HASH.test(expectedHeadHash))) {
    throw new TypeError('expectedHeadHash must be genesis or a SHA-256 digest');
  }
  const errors = [];
  let previousHash = GENESIS;
  for (let index = 0; index < records.length; index += 1) {
    const record = records[index];
    try {
      if (!record || typeof record !== 'object' || Array.isArray(record)) throw new TypeError();
      const keys = Object.keys(record);
      if (keys.length !== RECORD_KEYS.length || keys.some((key) => !RECORD_KEYS.includes(key))) throw new TypeError();
      if (record.schemaVersion !== 1 || record.sequence !== index) throw new TypeError();
      if (record.prevHash !== previousHash || typeof record.hash !== 'string' || !HASH.test(record.hash)) throw new TypeError();
      const body = recordBody(record, record.prevHash);
      if (record.hash !== hashBody(body)) throw new TypeError();
      previousHash = record.hash;
    } catch {
      errors.push({ index, reason: 'Record schema, sequence, link or digest is invalid' });
      break;
    }
  }
  if (expectedLength !== undefined && records.length !== expectedLength) errors.push({ reason: 'Record count differs from retained checkpoint' });
  if (expectedHeadHash !== undefined && previousHash !== expectedHeadHash) errors.push({ reason: 'Head differs from retained checkpoint' });
  return { valid: errors.length === 0, count: records.length, headHash: previousHash, errors };
}
