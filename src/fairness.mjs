// Commit-reveal draw reference using only WebCrypto, so the same file runs in
// Node 24 and in a browser. Educational: not a production randomness service.
//
// commitment = SHA-256(serverSeed bytes)
// digest     = HMAC-SHA256(key = serverSeed bytes, message = "clientSeed:nonce")
// index      = rejection-sampled 64-bit words from the digest (see draw.mjs).

export const FAIRNESS_PROTOCOL = 'portfolio-commit-reveal-v1';
const WORD_RANGE = 1n << 64n;
const WORDS_PER_DIGEST = 4;
const MAX_BLOCKS = 256;
const encoder = new TextEncoder();

function subtle() {
  const api = globalThis.crypto?.subtle;
  if (!api) throw new Error('WebCrypto (crypto.subtle) is unavailable in this runtime');
  return api;
}

function seedBytes(serverSeedHex) {
  if (typeof serverSeedHex !== 'string' || !/^[0-9a-fA-F]{64}$/.test(serverSeedHex)) {
    throw new TypeError('serverSeedHex must encode exactly 32 bytes as hex');
  }
  const bytes = new Uint8Array(32);
  for (let i = 0; i < 32; i += 1) bytes[i] = Number.parseInt(serverSeedHex.slice(i * 2, i * 2 + 2), 16);
  return bytes;
}

// Colons separate message fields, so the client seed may not contain one.
function validateClientSeed(clientSeed) {
  if (typeof clientSeed !== 'string' || !/^[A-Za-z0-9_-]{1,64}$/.test(clientSeed)) {
    throw new TypeError('clientSeed must be 1-64 characters from A-Z, a-z, 0-9, underscore or hyphen');
  }
}

function validateNonce(nonce) {
  if (!Number.isSafeInteger(nonce) || nonce < 0) throw new RangeError('nonce must be a nonnegative safe integer');
}

function validateItemCount(itemCount) {
  if (!Number.isSafeInteger(itemCount) || itemCount < 1) {
    throw new RangeError('itemCount must be a positive safe integer');
  }
}

const toHex = (buffer) => Array.from(new Uint8Array(buffer), (b) => b.toString(16).padStart(2, '0')).join('');

/** Fresh 32-byte server seed from the platform CSPRNG. */
export function randomServerSeed() {
  if (!globalThis.crypto?.getRandomValues) throw new Error('crypto.getRandomValues is unavailable');
  return toHex(globalThis.crypto.getRandomValues(new Uint8Array(32)));
}

/** Publish this before accepting the client seed. Lowercase SHA-256 hex. */
export async function commit(serverSeedHex) {
  return toHex(await subtle().digest('SHA-256', seedBytes(serverSeedHex)));
}

/** The exact HMAC message. Block 0 is "clientSeed:nonce"; extra blocks append ":block". */
export function drawMessage(clientSeed, nonce, block = 0) {
  validateClientSeed(clientSeed);
  validateNonce(nonce);
  if (!Number.isSafeInteger(block) || block < 0) throw new RangeError('block must be a nonnegative integer');
  return block === 0 ? `${clientSeed}:${nonce}` : `${clientSeed}:${nonce}:${block}`;
}

/**
 * Map one uniform word in [0, range) to [0, itemCount), or null if the word
 * falls in the biased tail. Same rule as uniformIndexFromBytes in draw.mjs:
 * accept only words below floor(range / itemCount) * itemCount.
 */
export function mapWord(word, itemCount, range = WORD_RANGE) {
  validateItemCount(itemCount);
  if (typeof word !== 'bigint' || typeof range !== 'bigint' || range < 1n || word < 0n || word >= range) {
    throw new RangeError('word must be a bigint in [0, range)');
  }
  const count = BigInt(itemCount);
  if (count > range) throw new RangeError('itemCount cannot exceed the word range');
  const limit = range - (range % count);
  return word < limit ? Number(word % count) : null;
}

async function hmacKey(serverSeedHex) {
  return subtle().importKey('raw', seedBytes(serverSeedHex), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
}

async function indexWithKey(key, clientSeed, nonce, itemCount) {
  validateItemCount(itemCount);
  let attempts = 0;
  for (let block = 0; block < MAX_BLOCKS; block += 1) {
    const digest = new DataView(await subtle().sign('HMAC', key, encoder.encode(drawMessage(clientSeed, nonce, block))));
    for (let w = 0; w < WORDS_PER_DIGEST; w += 1) {
      attempts += 1;
      const index = mapWord(digest.getBigUint64(w * 8, false), itemCount);
      if (index !== null) return { index, attempts };
    }
  }
  throw new Error('Rejection-sampling attempt limit reached');
}

/** Deterministic outcome for one (serverSeed, clientSeed, nonce) over itemCount entries. */
export async function deriveIndex({ serverSeedHex, clientSeed, nonce, itemCount }) {
  validateClientSeed(clientSeed);
  validateNonce(nonce);
  validateItemCount(itemCount);
  return indexWithKey(await hmacKey(serverSeedHex), clientSeed, nonce, itemCount);
}

/** Many consecutive nonces with one imported key; used for audits and tests. */
export async function deriveIndices({ serverSeedHex, clientSeed, firstNonce = 0, count, itemCount }) {
  validateClientSeed(clientSeed);
  validateNonce(firstNonce);
  validateItemCount(itemCount);
  if (!Number.isSafeInteger(count) || count < 0 || count > 1_000_000) {
    throw new RangeError('count must be an integer between 0 and 1000000');
  }
  if (!Number.isSafeInteger(firstNonce + count)) throw new RangeError('nonce range overflows');
  const key = await hmacKey(serverSeedHex);
  const results = [];
  for (let i = 0; i < count; i += 1) results.push((await indexWithKey(key, clientSeed, firstNonce + i, itemCount)).index);
  return results;
}

/**
 * Check a revealed draw. Returns each check separately so an interface can say
 * which part failed. Malformed inputs produce valid: false with a reason.
 */
export async function verify({ revealedSeed, commitment, clientSeed, nonce, itemCount, expectedIndex }) {
  try {
    if (typeof commitment !== 'string' || !/^[0-9a-fA-F]{64}$/.test(commitment)) {
      throw new TypeError('commitment must be a SHA-256 hex digest');
    }
    if (!Number.isSafeInteger(expectedIndex) || expectedIndex < 0) {
      throw new RangeError('expectedIndex must be a nonnegative integer');
    }
    const recomputedCommitment = await commit(revealedSeed);
    const { index } = await deriveIndex({ serverSeedHex: revealedSeed, clientSeed, nonce, itemCount });
    const commitmentMatches = recomputedCommitment === commitment.toLowerCase();
    const indexMatches = index === expectedIndex;
    return { valid: commitmentMatches && indexMatches, commitmentMatches, indexMatches, recomputedCommitment, index };
  } catch (error) {
    return { valid: false, commitmentMatches: false, indexMatches: false, error: error.message };
  }
}

/** Canonical JSON: object keys sorted, no whitespace. Arrays keep their order. */
export function canonicalJson(value) {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') return JSON.stringify(value);
  if (typeof value === 'number') {
    if (!Number.isSafeInteger(value)) throw new TypeError('manifest numbers must be safe integers');
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (typeof value === 'object') {
    return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson(value[k])}`).join(',')}}`;
  }
  throw new TypeError('manifest values must be JSON data');
}

/** SHA-256 of a pool manifest's canonical JSON. Index i in a draw means manifest entry i. */
export async function manifestHash(manifest) {
  return toHex(await subtle().digest('SHA-256', encoder.encode(canonicalJson(manifest))));
}
