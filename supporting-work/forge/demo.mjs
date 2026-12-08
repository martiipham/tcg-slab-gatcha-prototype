import { recoveryFor } from './recovery.mjs';
import { createExecutionRecord, verifyAuditChain } from './audit.mjs';

// All inputs and timing values are synthetic. This executes no external work.
const recovery = recoveryFor({ code: 'ETIMEDOUT' }, 1);
const failed = createExecutionRecord({
  sequence: 0, runId: 'demo-run', taskId: 'demo-import', attempt: 1,
  status: 'failed', durationMs: 1000, errorCategory: recovery.category,
});
const succeeded = createExecutionRecord({
  sequence: 1, runId: 'demo-run', taskId: 'demo-import', attempt: 2,
  status: 'succeeded', durationMs: 120,
}, failed.hash);

console.log(JSON.stringify({
  source: 'Synthetic reconstructed portfolio example; timings are illustrative',
  recovery,
  records: [failed, succeeded],
  verification: verifyAuditChain([failed, succeeded], {
    expectedLength: 2,
    expectedHeadHash: succeeded.hash,
  }),
}, null, 2));
