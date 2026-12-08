/** Reconstructed portfolio example. No provider integrations or live tasks. */
const POLICIES = Object.freeze({
  transient: { action: 'retry', maxAttempts: 3, baseDelayMs: 250 },
  resource: { action: 'defer', maxAttempts: 2, baseDelayMs: 1000 },
  input: { action: 'fix-input', maxAttempts: 1, baseDelayMs: 0 },
  permission: { action: 'review-access', maxAttempts: 1, baseDelayMs: 0 },
  unknown: { action: 'review', maxAttempts: 1, baseDelayMs: 0 },
});

export function classifyFailure({ code, status } = {}) {
  // Structured fields only: free-form errors may contain credentials or user data.
  if ([401, 403].includes(status) || ['AUTH_FAILED', 'PERMISSION_DENIED'].includes(code)) return 'permission';
  if (['CAPACITY_LIMIT', 'OUT_OF_MEMORY'].includes(code)) return 'resource';
  if ([400, 422].includes(status) || ['INVALID_INPUT', 'INVALID_JSON'].includes(code)) return 'input';
  if ([408, 429, 502, 503, 504].includes(status) || ['ECONNRESET', 'ETIMEDOUT'].includes(code)) return 'transient';
  return 'unknown';
}

/** attempt is the just-failed attempt, starting at one. No action is executed. */
export function recoveryFor(failure, attempt) {
  if (!Number.isSafeInteger(attempt) || attempt < 1) {
    throw new RangeError('attempt must be a positive safe integer');
  }
  const category = classifyFailure(failure);
  const policy = POLICIES[category];
  const retry = attempt < policy.maxAttempts;
  return {
    category,
    action: retry ? policy.action : (policy.maxAttempts > 1 ? 'stop' : policy.action),
    retry,
    nextAttempt: retry ? attempt + 1 : null,
    delayMs: retry ? Math.min(5000, policy.baseDelayMs * 2 ** (attempt - 1)) : 0,
    maxAttempts: policy.maxAttempts,
  };
}
