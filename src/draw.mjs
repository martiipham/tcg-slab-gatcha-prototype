import { createHash, createHmac } from 'node:crypto';

const WORD_RANGE = 1n << 64n;
export const DRAW_PROTOCOL = 'portfolio-uniform-draw-v1';

function validateScope(scope) {
  if (typeof scope !== 'string' || scope.length < 1 || scope.length > 512) {
    throw new TypeError('scope must be a nonempty string of at most 512 characters');
  }
}

function validateSeed(seedHex) {
  if (typeof seedHex !== 'string' || !/^[0-9a-fA-F]{64}$/.test(seedHex)) {
    throw new TypeError('seedHex must encode exactly 32 bytes');
  }
  return seedHex.toLowerCase();
}

function validateItemCount(itemCount) {
  if (!Number.isSafeInteger(itemCount) || itemCount < 1) {
    throw new RangeError('itemCount must be a positive safe integer');
  }
}

/** A commitment to a seed AND explicit scope. This alone does not prove a fair sale. */
export function commitmentForSeed(seedHex, scope) {
  const normalizedSeed = validateSeed(seedHex);
  validateScope(scope);
  return createHash('sha256')
    .update(JSON.stringify([DRAW_PROTOCOL, 'seed-commitment', scope, normalizedSeed]))
    .digest('hex');
}

export function verifyCommitment({ seedHex, scope, commitment }) {
  if (typeof commitment !== 'string' || !/^[0-9a-f]{64}$/.test(commitment)) {
    throw new TypeError('commitment must be a lowercase SHA-256 hex digest');
  }
  return commitmentForSeed(seedHex, scope) === commitment;
}

/**
 * Pure rejection-sampling reference. readWord(attempt) must supply eight uniform
 * bytes. An injected source is for testing; this function does not generate RNG.
 */
export function uniformIndexFromBytes(itemCount, readWord, { maxAttempts = 1024 } = {}) {
  validateItemCount(itemCount);
  if (typeof readWord !== 'function') throw new TypeError('readWord must be a function');
  if (!Number.isSafeInteger(maxAttempts) || maxAttempts < 1 || maxAttempts > 1_000_000) {
    throw new RangeError('maxAttempts must be between 1 and 1000000');
  }
  const count = BigInt(itemCount);
  const limit = WORD_RANGE - (WORD_RANGE % count);
  for (let attempt = 0; attempt < maxAttempts; attempt += 1) {
    const bytes = readWord(attempt);
    if (!(bytes instanceof Uint8Array) || bytes.byteLength !== 8) {
      throw new TypeError('readWord must return exactly eight bytes');
    }
    const candidate = Buffer.from(bytes).readBigUInt64BE();
    if (candidate < limit) {
      return { index: Number(candidate % count), attempts: attempt + 1 };
    }
  }
  throw new Error('Rejection-sampling attempt limit reached');
}

/**
 * Deterministic public reference, not a commercial randomness service.
 * Caller supplies seed, scope and nonce. HMAC input binds protocol, scope,
 * nonce, inventory count and rejection counter; JSON avoids delimiter ambiguity.
 * Scope should identify the canonical inventory/odds commitment and draw session.
 */
export function drawUniformIndex({ seedHex, scope, nonce, itemCount }) {
  const normalizedSeed = validateSeed(seedHex);
  validateScope(scope);
  validateItemCount(itemCount);
  if (!Number.isSafeInteger(nonce) || nonce < 0) {
    throw new RangeError('nonce must be a nonnegative safe integer');
  }
  const seed = Buffer.from(normalizedSeed, 'hex');
  return uniformIndexFromBytes(itemCount, (counter) => createHmac('sha256', seed)
    .update(JSON.stringify([DRAW_PROTOCOL, 'draw', scope, nonce, itemCount, counter]))
    .digest()
    .subarray(0, 8));
}
